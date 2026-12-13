<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('products', function (Blueprint $table) {
            $table->uuid('id')->primary();

            // Relasi ke toko/outlet. Foreign key ditambahkan setelah tabel stores tersedia.
            $table->uuid('store_id');
            $table->uuid('unit_id')->nullable();
            $table->uuid('category_id')->nullable();
            $table->uuid('supplier_id')->nullable();

            $table->string('name', 160);
            $table->string('sku', 64)->nullable();
            $table->string('barcode', 64)->nullable();

            $table->decimal('price', 15, 2)->default(0);
            $table->decimal('cost_price', 15, 2)->default(0);
            $table->integer('stock')->default(0);
            $table->integer('min_stock')->default(0);

            $table->string('image_url', 2048)->nullable();
            $table->boolean('is_active')->default(true);
            $table->boolean('is_sample')->default(false);

            $table->timestamps();
            $table->softDeletes();

            // Pencarian katalog offline: nama, SKU, dan barcode per toko.
            $table->unique(['store_id', 'sku']);
            $table->unique(['store_id', 'barcode']);
            $table->index(['store_id', 'name']);
            $table->index(['store_id', 'is_active']);
            $table->index(['store_id', 'category_id']);
            $table->index(['store_id', 'updated_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('products');
    }
};
