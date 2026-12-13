<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('catalog_products', function (Blueprint $table) {
            $table->uuid('id')->primary();

            $table->uuid('store_id');
            $table->uuid('product_id');

            // Kontrol tampilan produk di halaman katalog publik.
            $table->boolean('is_visible')->default(true);
            $table->boolean('is_featured')->default(false);
            $table->text('description')->nullable();
            $table->integer('sort_order')->default(0);

            $table->timestamps();

            $table->unique(['store_id', 'product_id']);
            $table->index(['store_id', 'is_visible', 'sort_order']);
            $table->index(['store_id', 'is_featured']);
            $table->index(['store_id', 'updated_at']);
        });

        Schema::create('orders', function (Blueprint $table) {
            $table->uuid('id')->primary();

            $table->uuid('store_id');
            $table->string('order_number', 32);

            // new | processing | completed | cancelled
            $table->string('status', 20)->default('new');
            // catalog | whatsapp
            $table->string('source', 20)->default('catalog');

            $table->string('buyer_name', 100);
            $table->string('buyer_phone', 30);
            $table->text('notes')->nullable();

            $table->decimal('subtotal', 15, 2)->default(0);
            $table->decimal('total', 15, 2)->default(0);
            $table->integer('item_count')->default(0);

            // Transaksi kasir yang dibuat saat pesanan diproses.
            $table->uuid('transaction_id')->nullable();

            $table->timestamp('placed_at')->useCurrent();
            $table->timestamp('processed_at')->nullable();

            $table->timestamps();

            $table->unique(['store_id', 'order_number']);
            $table->index(['store_id', 'status', 'placed_at']);
            $table->index(['store_id', 'placed_at']);
            $table->index(['store_id', 'buyer_phone']);
            $table->index(['transaction_id']);
        });

        Schema::create('order_items', function (Blueprint $table) {
            $table->uuid('id')->primary();

            $table->uuid('order_id');
            $table->uuid('product_id')->nullable();

            // Snapshot produk agar riwayat pesanan tidak berubah saat produk diedit.
            $table->string('name', 160);
            $table->string('sku', 64)->nullable();
            $table->string('unit', 20)->nullable();
            $table->string('image_url', 2048)->nullable();

            $table->decimal('price', 15, 2)->default(0);
            $table->integer('quantity');
            $table->decimal('subtotal', 15, 2)->default(0);

            $table->timestamps();

            $table->foreign('order_id')
                ->references('id')
                ->on('orders')
                ->cascadeOnDelete();

            $table->index(['order_id']);
            $table->index(['product_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('order_items');
        Schema::dropIfExists('orders');
        Schema::dropIfExists('catalog_products');
    }
};
