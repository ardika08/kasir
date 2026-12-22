<?php

namespace Tests\Feature;

use App\Models\Product;
use App\Models\Store;
use App\Models\Unit;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

class ProductPhotoEndpointTest extends TestCase
{
    use RefreshDatabase;

    private Store $store;

    private Unit $unit;

    protected function setUp(): void
    {
        parent::setUp();

        config(['filesystems.product_photo_disk' => 'public']);
        Storage::fake('public');

        $this->store = Store::factory()->create([
            'catalog_slug' => 'toko-foto',
            'catalog_active' => true,
        ]);
        $this->unit = Unit::where('store_id', $this->store->id)
            ->where('abbreviation', 'pcs')
            ->firstOrFail();
        $this->authenticate($this->store->id);
    }

    public function test_it_uploads_valid_png_jpg_webp_photos_resizes_and_uses_random_names(): void
    {
        $cases = [
            ['png', 'foto-asli-png.png', 'png'],
            ['jpg', 'foto-asli-jpg.jpg', 'jpg'],
            ['webp', 'foto-asli-webp.webp', 'webp'],
        ];

        foreach ($cases as [$type, $filename, $expectedExtension]) {
            $product = $this->product();
            $bytes = $this->imageBytes($type, 1600, 1200);

            $response = $this->post(
                "/api/products/{$product->id}/photo",
                [
                    'store_id' => $this->store->id,
                    'photo' => UploadedFile::fake()->createWithContent($filename, $bytes),
                ],
                ['Accept' => 'application/json'],
            );

            $response->assertOk()
                ->assertJsonPath('data.id', $product->id);

            $url = (string) $response->json('data.image_url');
            $path = $this->pathFromUrl($url);

            $this->assertMatchesRegularExpression(
                '#^stores/'.preg_quote($this->store->id, '#').'/products/[a-z0-9]{32}\.'.$expectedExtension.'$#',
                $path,
            );
            $this->assertStringNotContainsString('foto-asli', $url);
            $this->assertStringNotContainsString($product->id, $url);
            Storage::disk('public')->assertExists($path);

            $stored = Storage::disk('public')->get($path);
            $info = getimagesize('data://image/'.$type.';base64,'.base64_encode((string) $stored));
            $this->assertIsArray($info);
            $this->assertLessThanOrEqual(1000, $info[0]);
            $this->assertLessThanOrEqual(1000, $info[1]);
            $this->assertSame([1000, 750], [$info[0], $info[1]]);
        }
    }

    public function test_it_rejects_fake_image_content_even_with_png_extension(): void
    {
        $product = $this->product();

        $response = $this->post(
            "/api/products/{$product->id}/photo",
            [
                'store_id' => $this->store->id,
                'photo' => UploadedFile::fake()->createWithContent('palsu.png', 'ini teks biasa, bukan gambar'),
            ],
            ['Accept' => 'application/json'],
        );

        $response->assertUnprocessable()->assertJsonValidationErrors(['photo']);
        $this->assertNull($product->fresh()->image_url);
        $this->assertSame([], Storage::disk('public')->allFiles("stores/{$this->store->id}/products"));
    }

    public function test_it_rejects_photos_over_two_megabytes(): void
    {
        $product = $this->product();
        $photo = UploadedFile::fake()->image('besar.png', 100, 100)->size(3000);

        $this->post(
            "/api/products/{$product->id}/photo",
            [
                'store_id' => $this->store->id,
                'photo' => $photo,
            ],
            ['Accept' => 'application/json'],
        )
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['photo']);

        $this->assertNull($product->fresh()->image_url);
        $this->assertSame([], Storage::disk('public')->allFiles("stores/{$this->store->id}/products"));
    }

    public function test_it_strips_exif_and_gps_metadata_from_uploaded_photo(): void
    {
        $product = $this->product();
        $jpeg = $this->imageBytes('jpg', 1200, 900);

        $payload = "Exif\0\0".'GPSLatitude=-6.200000;GPSLongitude=106.816666;RAHASIA-EXIF-GPS';
        $segment = "\xFF\xE1".pack('n', strlen($payload) + 2).$payload;
        $withExif = substr($jpeg, 0, 2).$segment.substr($jpeg, 2);

        $this->assertStringContainsString('RAHASIA-EXIF-GPS', $withExif);

        $response = $this->post(
            "/api/products/{$product->id}/photo",
            [
                'store_id' => $this->store->id,
                'photo' => UploadedFile::fake()->createWithContent('kamera.jpg', $withExif),
            ],
            ['Accept' => 'application/json'],
        );

        $response->assertOk();
        $path = $this->pathFromUrl((string) $response->json('data.image_url'));
        $stored = (string) Storage::disk('public')->get($path);

        $this->assertStringNotContainsString('RAHASIA-EXIF-GPS', $stored);
        $this->assertStringNotContainsString('GPSLatitude', $stored);
        $this->assertStringNotContainsString("Exif\0\0", $stored);
        $info = getimagesizefromstring($stored);
        $this->assertIsArray($info);
        $this->assertSame([1000, 750], [$info[0], $info[1]]);
    }

    public function test_replacing_photo_deletes_old_file(): void
    {
        $product = $this->product();

        $first = $this->post(
            "/api/products/{$product->id}/photo",
            [
                'store_id' => $this->store->id,
                'photo' => UploadedFile::fake()->createWithContent('pertama.png', $this->imageBytes('png', 800, 600)),
            ],
            ['Accept' => 'application/json'],
        )->assertOk();

        $oldPath = $this->pathFromUrl((string) $first->json('data.image_url'));
        Storage::disk('public')->assertExists($oldPath);

        $second = $this->post(
            "/api/products/{$product->id}/photo",
            [
                'store_id' => $this->store->id,
                'photo' => UploadedFile::fake()->createWithContent('kedua.jpg', $this->imageBytes('jpg', 800, 600)),
            ],
            ['Accept' => 'application/json'],
        )->assertOk();

        $newPath = $this->pathFromUrl((string) $second->json('data.image_url'));

        $this->assertNotSame($oldPath, $newPath);
        Storage::disk('public')->assertMissing($oldPath);
        Storage::disk('public')->assertExists($newPath);
        $this->assertSame(
            [$newPath],
            Storage::disk('public')->allFiles("stores/{$this->store->id}/products"),
        );
    }

    public function test_deleting_photo_removes_file_and_clears_resource_and_catalog(): void
    {
        $product = $this->product();

        $uploaded = $this->post(
            "/api/products/{$product->id}/photo",
            [
                'store_id' => $this->store->id,
                'photo' => UploadedFile::fake()->createWithContent('foto.png', $this->imageBytes('png', 600, 400)),
            ],
            ['Accept' => 'application/json'],
        )->assertOk();

        $path = $this->pathFromUrl((string) $uploaded->json('data.image_url'));
        Storage::disk('public')->assertExists($path);

        $this->getJson("/api/products/{$product->id}?store_id={$this->store->id}")
            ->assertOk()
            ->assertJsonPath('data.image_url', $uploaded->json('data.image_url'));

        $this->getJson('/api/catalog/toko-foto')
            ->assertOk()
            ->assertJsonPath('data.products.0.image_url', $uploaded->json('data.image_url'));

        $this->deleteJson("/api/products/{$product->id}/photo?store_id={$this->store->id}")
            ->assertOk()
            ->assertJsonPath('data.image_url', null);

        Storage::disk('public')->assertMissing($path);
        $this->assertNull($product->fresh()->image_url);

        $this->getJson("/api/products/{$product->id}?store_id={$this->store->id}")
            ->assertOk()
            ->assertJsonPath('data.image_url', null);

        $this->getJson('/api/catalog/toko-foto')
            ->assertOk()
            ->assertJsonPath('data.products.0.image_url', null);
    }

    public function test_public_catalog_photo_url_does_not_leak_original_filename_or_product_id(): void
    {
        $product = $this->product(['name' => 'Kopi Rahasia']);

        $uploaded = $this->post(
            "/api/products/{$product->id}/photo",
            [
                'store_id' => $this->store->id,
                'photo' => UploadedFile::fake()->createWithContent('nama-pelanggan-rahasia.png', $this->imageBytes('png', 500, 500)),
            ],
            ['Accept' => 'application/json'],
        )->assertOk();

        $url = (string) $uploaded->json('data.image_url');

        $this->getJson('/api/catalog/toko-foto')
            ->assertOk()
            ->assertJsonPath('data.products.0.image_url', $url);

        $this->assertStringNotContainsString('nama-pelanggan-rahasia', $url);
        $this->assertStringNotContainsString($product->id, $url);
        $this->assertStringNotContainsString('Kopi', $url);
    }

    public function test_sync_pull_includes_image_url_and_reflects_photo_deletion(): void
    {
        $product = $this->product();

        $uploaded = $this->post(
            "/api/products/{$product->id}/photo",
            [
                'store_id' => $this->store->id,
                'photo' => UploadedFile::fake()->createWithContent('foto.png', $this->imageBytes('png', 400, 400)),
            ],
            ['Accept' => 'application/json'],
        )->assertOk();

        $url = (string) $uploaded->json('data.image_url');

        $this->getJson("/api/sync/pull?store_id={$this->store->id}")
            ->assertOk()
            ->assertJsonPath('data.products.0.id', $product->id)
            ->assertJsonPath('data.products.0.image_url', $url);

        $this->deleteJson("/api/products/{$product->id}/photo?store_id={$this->store->id}")
            ->assertOk();

        $this->getJson("/api/sync/pull?store_id={$this->store->id}")
            ->assertOk()
            ->assertJsonPath('data.products.0.id', $product->id)
            ->assertJsonPath('data.products.0.image_url', null);
    }

    public function test_cashier_cannot_upload_or_delete_photo_but_warehouse_can(): void
    {
        $product = $this->product();
        $photoBytes = $this->imageBytes('png', 300, 300);

        $this->app['auth']->forgetGuards();
        $this->authenticate($this->store->id, User::ROLE_CASHIER);

        $this->post(
            "/api/products/{$product->id}/photo",
            [
                'store_id' => $this->store->id,
                'photo' => UploadedFile::fake()->createWithContent('kasir.png', $photoBytes),
            ],
            ['Accept' => 'application/json'],
        )->assertForbidden();

        $this->deleteJson("/api/products/{$product->id}/photo?store_id={$this->store->id}")
            ->assertForbidden();

        $this->app['auth']->forgetGuards();
        $this->authenticate($this->store->id, User::ROLE_WAREHOUSE);

        $this->post(
            "/api/products/{$product->id}/photo",
            [
                'store_id' => $this->store->id,
                'photo' => UploadedFile::fake()->createWithContent('gudang.png', $photoBytes),
            ],
            ['Accept' => 'application/json'],
        )->assertOk();

        $this->deleteJson("/api/products/{$product->id}/photo?store_id={$this->store->id}")
            ->assertOk();
    }

    public function test_photo_endpoints_return_404_for_another_store_product(): void
    {
        $otherStore = Store::factory()->create();
        $otherProduct = Product::factory()->create([
            'store_id' => $otherStore->id,
            'unit_id' => Unit::where('store_id', $otherStore->id)->where('abbreviation', 'pcs')->value('id'),
        ]);

        $this->post(
            "/api/products/{$otherProduct->id}/photo",
            [
                'store_id' => $this->store->id,
                'photo' => UploadedFile::fake()->createWithContent('lain.png', $this->imageBytes('png', 300, 300)),
            ],
            ['Accept' => 'application/json'],
        )->assertNotFound();

        $this->deleteJson("/api/products/{$otherProduct->id}/photo?store_id={$this->store->id}")
            ->assertNotFound();

        $this->assertNull($otherProduct->fresh()->image_url);
    }

    /**
     * @param  array<string, mixed>  $overrides
     */
    private function product(array $overrides = []): Product
    {
        return Product::factory()->create([
            'store_id' => $this->store->id,
            'unit_id' => $this->unit->id,
            'name' => 'Produk Foto',
            'price' => 10_000,
            'stock' => 5,
            ...$overrides,
        ]);
    }

    private function pathFromUrl(string $url): string
    {
        $path = parse_url($url, PHP_URL_PATH);
        $this->assertIsString($path);
        $this->assertStringContainsString('/storage/', $path);

        return Str::after($path, '/storage/');
    }

    private function imageBytes(string $type, int $width, int $height): string
    {
        $image = imagecreatetruecolor($width, $height);
        $color = imagecolorallocate($image, 31, 65, 187);
        imagefilledrectangle($image, 0, 0, $width, $height, $color);

        ob_start();
        match ($type) {
            'png' => imagepng($image),
            'jpg' => imagejpeg($image, null, 85),
            'webp' => imagewebp($image, null, 85),
        };
        $bytes = (string) ob_get_clean();
        imagedestroy($image);

        return $bytes;
    }
}
