<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('transactions', function (Blueprint $table) {
            $table->uuid('id')->primary();

            $table->uuid('store_id');
            $table->uuid('user_id')->nullable();
            $table->string('transaction_number', 40);

            $table->decimal('subtotal', 15, 2)->default(0);
            $table->decimal('item_discount_total', 15, 2)->default(0);
            $table->string('order_discount_type', 16)->nullable();
            $table->decimal('order_discount_value', 15, 2)->nullable();
            $table->decimal('discount_total', 15, 2)->default(0);
            $table->decimal('total', 15, 2)->default(0);
            $table->decimal('paid_total', 15, 2)->default(0);
            $table->decimal('change_total', 15, 2)->default(0);

            // completed | voided | refunded
            $table->string('status', 20)->default('completed');
            // pos | wa_order | open_bill
            $table->string('source', 20)->default('pos');

            $table->text('notes')->nullable();
            $table->boolean('is_sample')->default(false);
            $table->timestamp('occurred_at')->useCurrent();

            $table->timestamps();
            $table->softDeletes();

            $table->unique(['store_id', 'transaction_number']);
            $table->index(['store_id', 'occurred_at']);
            $table->index(['store_id', 'status']);
            $table->index(['store_id', 'is_sample']);
            $table->index(['store_id', 'updated_at']);
            $table->index('user_id');
        });

        Schema::create('transaction_items', function (Blueprint $table) {
            $table->uuid('id')->primary();

            $table->uuid('transaction_id');
            $table->uuid('product_id')->nullable();

            // Snapshot produk agar struk & riwayat tetap utuh saat produk berubah/terhapus.
            $table->string('product_name', 160);
            $table->string('sku', 64)->nullable();
            $table->string('unit_name', 32)->nullable();

            $table->integer('qty');
            $table->decimal('unit_price', 15, 2);
            $table->decimal('gross_amount', 15, 2);
            $table->string('discount_type', 16)->nullable();
            $table->decimal('discount_value', 15, 2)->nullable();
            $table->decimal('discount_amount', 15, 2)->default(0);
            $table->decimal('subtotal', 15, 2);

            $table->timestamps();

            $table->foreign('transaction_id')
                ->references('id')
                ->on('transactions')
                ->cascadeOnDelete();

            $table->index('transaction_id');
            $table->index('product_id');
            $table->index(['transaction_id', 'product_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('transaction_items');
        Schema::dropIfExists('transactions');
    }
};
