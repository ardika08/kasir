<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('report_daily_summaries', function (Blueprint $table) {
            $table->uuid('id')->primary();

            $table->uuid('store_id');
            $table->date('summary_date');

            $table->unsignedInteger('transactions_count')->default(0);
            $table->unsignedInteger('items_sold')->default(0);

            $table->decimal('subtotal', 15, 2)->default(0);
            $table->decimal('discount_total', 15, 2)->default(0);
            $table->decimal('total', 15, 2)->default(0);
            $table->decimal('cash_in', 15, 2)->default(0);

            $table->decimal('cash_total', 15, 2)->default(0);
            $table->decimal('qris_total', 15, 2)->default(0);
            $table->decimal('transfer_total', 15, 2)->default(0);
            $table->decimal('card_total', 15, 2)->default(0);

            $table->timestamps();

            $table->unique(['store_id', 'summary_date']);
            $table->index(['store_id', 'summary_date']);
        });

        Schema::create('report_product_summaries', function (Blueprint $table) {
            $table->uuid('id')->primary();

            $table->uuid('store_id');
            $table->uuid('product_id')->nullable();
            $table->date('summary_date');

            // Snapshot produk agar laporan lama tetap terbaca setelah produk berubah.
            $table->string('product_name', 160);
            $table->string('sku', 64)->nullable();
            $table->string('unit_name', 32)->nullable();

            $table->unsignedInteger('qty_sold')->default(0);
            $table->decimal('gross_sales', 15, 2)->default(0);
            $table->decimal('discount_total', 15, 2)->default(0);
            $table->decimal('net_sales', 15, 2)->default(0);

            $table->timestamps();

            $table->unique(['store_id', 'product_id', 'summary_date']);
            $table->index(['store_id', 'summary_date', 'qty_sold']);
            $table->index(['store_id', 'product_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('report_product_summaries');
        Schema::dropIfExists('report_daily_summaries');
    }
};
