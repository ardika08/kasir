<?php

namespace App\Services\Catalog;

use App\Models\Product;
use GdImage;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use RuntimeException;

class ProductPhotoService
{
    public const MAX_EDGE = 1000;

    public const MAX_BYTES = 2 * 1024 * 1024;

    private const ALLOWED_TYPES = [
        IMAGETYPE_JPEG => 'jpg',
        IMAGETYPE_PNG => 'png',
        IMAGETYPE_WEBP => 'webp',
    ];

    public function diskName(): string
    {
        $disk = trim((string) config('filesystems.product_photo_disk', 'public'));

        return $disk !== '' ? $disk : 'public';
    }

    /**
     * Simpan foto yang sudah divalidasi, diperkecil, dan dibersihkan metadata-nya.
     * Mengembalikan path relatif di disk foto.
     */
    public function store(UploadedFile $photo, string $storeId): string
    {
        if (! $photo->isValid()) {
            throw ValidationException::withMessages([
                'photo' => 'Foto gagal diunggah. Coba lagi.',
            ]);
        }

        $size = $photo->getSize();
        if ($size !== false && $size > self::MAX_BYTES) {
            throw ValidationException::withMessages([
                'photo' => 'Ukuran foto maksimal 2 MB.',
            ]);
        }

        $realPath = $photo->getRealPath();
        if ($realPath === false || ! is_file($realPath)) {
            throw ValidationException::withMessages([
                'photo' => 'Foto tidak dapat dibaca.',
            ]);
        }

        // Validasi isi file dari header gambar asli, bukan ekstensi atau MIME klien.
        $info = @getimagesize($realPath);
        if ($info === false || ! isset(self::ALLOWED_TYPES[$info[2]])) {
            throw ValidationException::withMessages([
                'photo' => 'Format foto harus PNG, JPG, atau WEBP.',
            ]);
        }

        [$width, $height, $type] = $info;

        if ($width < 1 || $height < 1 || $width > 8000 || $height > 8000) {
            throw ValidationException::withMessages([
                'photo' => 'Dimensi foto tidak valid (maksimal 8000 × 8000 px).',
            ]);
        }

        if (! function_exists('imagecreatefromstring') || ! extension_loaded('gd')) {
            throw new RuntimeException('Ekstensi GD diperlukan untuk mengolah foto produk.');
        }

        $source = match ($type) {
            IMAGETYPE_JPEG => @imagecreatefromjpeg($realPath),
            IMAGETYPE_PNG => @imagecreatefrompng($realPath),
            IMAGETYPE_WEBP => function_exists('imagecreatefromwebp') ? @imagecreatefromwebp($realPath) : false,
            default => false,
        };

        if (! $source instanceof GdImage) {
            throw ValidationException::withMessages([
                'photo' => 'Isi file bukan gambar PNG, JPG, atau WEBP yang valid.',
            ]);
        }

        $extension = self::ALLOWED_TYPES[$type];
        $resized = $this->resize($source, $width, $height);
        imagedestroy($source);

        // Encode ulang membuang seluruh metadata EXIF/GPS karena hanya piksel yang ditulis.
        $binary = $this->encode($resized, $type);
        imagedestroy($resized);

        if ($binary === null || $binary === '') {
            throw new RuntimeException('Foto produk gagal diolah.');
        }

        $path = sprintf(
            'stores/%s/products/%s.%s',
            $storeId,
            Str::lower(Str::random(32)),
            $extension,
        );

        if (! Storage::disk($this->diskName())->put($path, $binary)) {
            throw new RuntimeException('Foto produk gagal disimpan.');
        }

        return $path;
    }

    public function url(string $path): string
    {
        $disk = $this->diskName();
        $driver = config("filesystems.disks.{$disk}.driver");

        // Disk lokal (dev) memakai URL relatif agar tetap jalan di origin frontend
        // lewat proxy Vite, tanpa bergantung pada APP_URL/port backend.
        if ($driver === 'local') {
            return '/storage/'.ltrim($path, '/');
        }

        return Storage::disk($disk)->url($path);
    }

    public function replaceForProduct(Product $product, UploadedFile $photo): void
    {
        $storeId = (string) $product->store_id;
        $oldUrl = $product->image_url;
        $path = $this->store($photo, $storeId);

        $product->image_url = $this->url($path);
        $product->save();

        $this->deleteByUrl($oldUrl, $storeId);
    }

    public function removeForProduct(Product $product): void
    {
        $storeId = (string) $product->store_id;
        $oldUrl = $product->image_url;

        $product->image_url = null;
        $product->save();

        $this->deleteByUrl($oldUrl, $storeId);
    }

    public function deleteByUrl(?string $url, string $storeId): void
    {
        $path = $this->pathFromUrl($url, $storeId);

        if ($path !== null) {
            Storage::disk($this->diskName())->delete($path);
        }
    }

    private function resize(GdImage $source, int $width, int $height): GdImage
    {
        $ratio = min(1, self::MAX_EDGE / max($width, $height));
        $newWidth = max(1, (int) round($width * $ratio));
        $newHeight = max(1, (int) round($height * $ratio));

        $target = imagecreatetruecolor($newWidth, $newHeight);
        imagealphablending($target, false);
        imagesavealpha($target, true);
        $transparent = imagecolorallocatealpha($target, 0, 0, 0, 127);
        imagefilledrectangle($target, 0, 0, $newWidth, $newHeight, $transparent);
        imagecopyresampled($target, $source, 0, 0, 0, 0, $newWidth, $newHeight, $width, $height);

        return $target;
    }

    private function encode(GdImage $image, int $type): ?string
    {
        ob_start();

        $ok = match ($type) {
            IMAGETYPE_JPEG => imagejpeg($image, null, 85),
            IMAGETYPE_PNG => imagepng($image, null, 6),
            IMAGETYPE_WEBP => function_exists('imagewebp') ? imagewebp($image, null, 85) : false,
            default => false,
        };

        $binary = ob_get_clean();

        return $ok && is_string($binary) ? $binary : null;
    }

    private function pathFromUrl(?string $url, string $storeId): ?string
    {
        if ($url === null || trim($url) === '') {
            return null;
        }

        $path = parse_url($url, PHP_URL_PATH);
        if (! is_string($path)) {
            return null;
        }

        if (preg_match('#(stores/[^/]+/products/[A-Za-z0-9._-]+)$#', $path, $matches) !== 1) {
            return null;
        }

        $candidate = $matches[1];
        $prefix = "stores/{$storeId}/products/";

        if (! str_starts_with($candidate, $prefix)) {
            return null;
        }

        return $candidate;
    }
}
