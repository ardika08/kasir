<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('open_bills', function (Blueprint $table) {
            $table->uuid('id')->primary();

            $table->uuid('store_id');
            $table->uuid('user_id')->nullable();
            $table->string('customer_name', 120)->nullable();

            $table->decimal('subtotal', 15, 2)->default(0);
            $table->decimal('item_discount_total', 15, 2)->default(0);
            $table->string('order_discount_type', 16)->nullable();
            $table->decimal('order_discount_value', 15, 2)->nullable();
            $table->decimal('discount_total', 15, 2)->default(0);
            $table->decimal('total', 15, 2)->default(0);

            // open | completed | cancelled
            $table->string('status', 20)->default('open');
            $table->uuid('completed_transaction_id')->nullable();

            $table->boolean('is_sample')->default(false);
            $table->timestamps();
            $table->softDeletes();

            $table->foreign('completed_transaction_id')
                ->references('id')
                ->on('transactions')
                ->nullOnDelete();

            $table->index(['store_id', 'status', 'created_at']);
            $table->index(['store_id', 'updated_at']);
            $table->index('customer_name');
            $table->index('completed_transaction_id');
        });

        Schema::create('open_bill_items', function (Blueprint $table) {
            $table->uuid('id')->primary();

            $table->uuid('open_bill_id');
            $table->uuid('product_id')->nullable();

            // Snapshot produk agar tagihan lama tetap bisa dibuka kembali.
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

            $table->foreign('open_bill_id')
                ->references('id')
                ->on('open_bills')
                ->cascadeOnDelete();

            $table->index('open_bill_id');
            $table->index('product_id');
            $table->index(['open_bill_id', 'product_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('open_bill_items');
        Schema::dropIfExists('open_bills');
    }
};
