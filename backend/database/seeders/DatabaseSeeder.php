<?php

namespace Database\Seeders;

use App\Models\Category;
use App\Models\ModifierGroup;
use App\Models\Product;
use App\Models\Store;
use App\Models\Supplier;
use App\Models\Unit;
use App\Models\User;
use App\Services\Catalog\ModifierGroupService;
use App\Services\Catalog\StockService;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /** ID toko tetap agar frontend dev bisa menunjuk store yang sama lewat VITE_STORE_ID. */
    public const STORE_ID = 'a0000000-0000-4000-8000-000000000000';

    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        // Akun contoh dengan kata sandi demo hanya boleh dibuat di local/testing.
        if (! app()->environment(['local', 'testing'])) {
            throw new \RuntimeException(
                'DatabaseSeeder berisi akun demo dan tidak boleh dijalankan di production.',
            );
        }

        $store = Store::query()->updateOrCreate(
            ['id' => self::STORE_ID],
            [
                'name' => 'Warung Sinar Jaya',
                'address' => 'Jl. Merdeka No. 21, Bandung',
                'phone' => '0812-3456-7890',
                'plan' => 'free',
                'receipt_width' => '80mm',
                'timezone' => 'Asia/Jakarta',
            ],
        );

        // WithoutModelEvents mematikan hook `creating` Store yang biasanya mengisi slug;
        // isi dengan pembuat slug yang sama. Idempoten: slug yang sudah ada dipertahankan.
        if (blank($store->catalog_slug)) {
            $store->forceFill([
                'catalog_slug' => Store::uniqueCatalogSlug((string) $store->name, $store->id),
            ])->save();
        }

        $demoPassword = (string) env('KASIRPRO_SEED_PASSWORD', 'password');

        foreach ([
            [User::ROLE_OWNER, 'Pemilik Warung Sinar Jaya', 'owner@warungsinarjaya.id', '0812-3456-7890'],
            [User::ROLE_ADMIN, 'Admin Warung Sinar Jaya', 'admin@warungsinarjaya.id', '0812-3456-7891'],
            [User::ROLE_CASHIER, 'Kasir Warung Sinar Jaya', 'kasir@warungsinarjaya.id', '0812-3456-7892'],
            [User::ROLE_WAREHOUSE, 'Gudang Warung Sinar Jaya', 'gudang@warungsinarjaya.id', '0812-3456-7893'],
        ] as [$role, $name, $email, $phone]) {
            User::query()->updateOrCreate(
                ['email' => $email],
                [
                    'store_id' => self::STORE_ID,
                    'name' => $name,
                    'phone' => $phone,
                    'email_verified_at' => now(),
                    'password' => $demoPassword,
                    'role' => $role,
                    'status' => User::STATUS_ACTIVE,
                ],
            );
        }

        Unit::provisionDefaultsForStore(self::STORE_ID);
        $units = Unit::query()
            ->where('store_id', self::STORE_ID)
            ->pluck('id', 'abbreviation');

        $supplierIds = [];
        foreach ([
            'sup-sumber-pangan' => ['CV Sumber Pangan', '0812-1111-2222', 'Sayur, telur, dan sembako harian.'],
            'sup-camilan-nusantara' => ['PT Camilan Nusantara', '0813-3333-4444', 'Snack dan camilan kering.'],
            'sup-kopi-nusantara' => ['PT Kopi Nusantara', '0821-5555-6666', 'Biji kopi, susu, dan sirup.'],
            'sup-kemasan-bandung' => ['Toko Kemasan Bandung', '0822-7777-8888', 'Cup, sedotan, dan kemasan take away.'],
        ] as $key => [$name, $contact, $notes]) {
            $id = sprintf('b0000000-0000-4000-8000-%012d', count($supplierIds) + 1);
            Supplier::query()->updateOrCreate(
                ['id' => $id],
                [
                    'store_id' => self::STORE_ID,
                    'name' => $name,
                    'contact' => $contact,
                    'notes' => $notes,
                    'is_default' => true,
                ],
            );
            $supplierIds[$key] = $id;
        }

        $products = [
            [1, 'Kopi Susu Gula Aren', 'KOP-001', '8991002100011', 18000, 42, 10, 'pcs', true, 'sup-sumber-pangan', 'minuman'],
            [2, 'Es Teh Manis', 'MIN-002', '8991002100028', 8000, 64, 10, 'pcs', true, 'sup-sumber-pangan', 'minuman'],
            [3, 'Nasi Goreng Spesial', 'MKN-003', '8991002100035', 25000, 18, 10, 'porsi', true, 'sup-sumber-pangan', 'makanan'],
            [4, 'Ayam Geprek Sambal Ijo', 'MKN-004', '8991002100042', 22000, 12, 15, 'porsi', true, 'sup-sumber-pangan', 'makanan'],
            [5, 'Roti Bakar Cokelat', 'MKN-005', '8991002100059', 15000, 9, 12, 'porsi', true, 'sup-sumber-pangan', 'makanan'],
            [6, 'Air Mineral 600ml', 'MIN-006', '8991002100066', 5000, 120, 10, 'botol', true, 'sup-sumber-pangan', 'minuman'],
            [7, 'Keripik Singkong Pedas', 'SNK-007', '8991002100073', 12000, 27, 30, 'bungkus', true, 'sup-camilan-nusantara', 'snack'],
            [8, 'Donat Gula Halus', 'SNK-008', '8991002100080', 10000, 15, 20, 'pcs', true, 'sup-camilan-nusantara', 'snack'],
            [9, 'Mie Instan Goreng', 'MKN-009', '8991002100097', 12000, 0, 10, 'porsi', false, null, 'makanan'],
            [10, 'Susu UHT 250ml', 'MIN-010', '8991002100103', 7000, 36, 10, 'kotak', true, 'sup-sumber-pangan', 'minuman'],
            [11, 'Telur Ayam', 'SMB-011', '8991002100110', 32000, 24, 12, 'kg', true, 'sup-sumber-pangan', 'sembako'],
            [12, 'Beras Premium 5kg', 'SMB-012', '8991002100127', 78000, 8, 10, 'karung', true, 'sup-sumber-pangan', 'sembako'],
        ];

        $categoryIds = [];
        foreach (['minuman' => 'Minuman', 'makanan' => 'Makanan', 'snack' => 'Snack', 'sembako' => 'Sembako'] as $key => $name) {
            $category = Category::query()
                ->where('store_id', self::STORE_ID)
                ->where('normalized_name', Category::normalize($name))
                ->first();

            $categoryIds[$key] = ($category ?? Category::query()->create([
                'store_id' => self::STORE_ID,
                'name' => $name,
                'sort_order' => count($categoryIds) + 1,
            ]))->id;
        }

        $stock = app(StockService::class);

        foreach ($products as [$seq, $name, $sku, $barcode, $price, $stockQty, $minStock, $unitAbbr, $isActive, $supplierKey, $category]) {
            $product = Product::query()->firstOrNew([
                'id' => sprintf('c0000000-0000-4000-8000-%012d', $seq),
            ]);

            $isNew = ! $product->exists;

            $product->fill([
                'store_id' => self::STORE_ID,
                'unit_id' => $units[$unitAbbr] ?? null,
                'supplier_id' => $supplierKey !== null ? $supplierIds[$supplierKey] : null,
                'name' => $name,
                'sku' => $sku,
                'barcode' => $barcode,
                'price' => $price,
                'category_id' => $categoryIds[$category] ?? null,
                'category' => null,
                'cost_price' => (int) round($price * 0.68),
                'stock' => $stockQty,
                'min_stock' => $minStock,
                'is_active' => $isActive,
                'is_sample' => false,
            ]);
            $product->save();

            if ($isNew) {
                $stock->recordInitial($product);
            }
        }

        $this->seedModifierGroups();
    }

    /**
     * Contoh grup pilihan (topping) untuk dev lokal. Id tetap agar idempoten.
     */
    private function seedModifierGroups(): void
    {
        $service = app(ModifierGroupService::class);
        $kopiSusu = sprintf('c0000000-0000-4000-8000-%012d', 1);
        $ayamGeprek = sprintf('c0000000-0000-4000-8000-%012d', 4);
        $optionSeq = 0;

        $groups = [
            [1, 'Level Gula', 1, 1, [['Normal', 0], ['Less Sugar', 0]], [$kopiSusu]],
            [2, 'Extra', 0, 2, [['Extra Shot', 5000], ['Boba', 4000]], [$kopiSusu]],
            [3, 'Level Pedas', 1, 1, [['Level 1', 0], ['Level 2', 0], ['Level 3', 0]], [$ayamGeprek]],
        ];

        foreach ($groups as [$seq, $name, $min, $max, $options, $productIds]) {
            $id = sprintf('d0000000-0000-4000-8000-%012d', $seq);
            $existing = ModifierGroup::withTrashed()->find($id);

            $service->save(self::STORE_ID, $existing, [
                'id' => $id,
                'name' => $name,
                'min_select' => $min,
                'max_select' => $max,
                'sort_order' => $seq,
                'options' => array_map(function (array $option, int $position) use (&$optionSeq) {
                    $optionSeq++;

                    return [
                        'id' => sprintf('e0000000-0000-4000-8000-%012d', $optionSeq),
                        'name' => $option[0],
                        'price' => $option[1],
                        'is_available' => true,
                        'sort_order' => $position + 1,
                    ];
                }, $options, array_keys($options)),
                'product_ids' => $productIds,
            ]);
        }
    }
}
