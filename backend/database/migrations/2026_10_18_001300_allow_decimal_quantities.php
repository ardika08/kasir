<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->decimal('stock', 12, 3)->default(0)->change();
        });

        Schema::table('transaction_items', function (Blueprint $table) {
            $table->decimal('qty', 12, 3)->change();
        });

        Schema::table('open_bill_items', function (Blueprint $table) {
            $table->decimal('qty', 12, 3)->change();
        });

        Schema::table('stock_movements', function (Blueprint $table) {
            $table->decimal('quantity', 12, 3)->change();
            $table->decimal('stock_before', 12, 3)->change();
            $table->decimal('stock_after', 12, 3)->change();
        });

        Schema::table('report_daily_summaries', function (Blueprint $table) {
            $table->decimal('items_sold', 12, 3)->default(0)->change();
        });

        Schema::table('report_product_summaries', function (Blueprint $table) {
            $table->decimal('qty_sold', 12, 3)->default(0)->change();
        });

        Schema::table('orders', function (Blueprint $table) {
            $table->decimal('item_count', 12, 3)->default(0)->change();
        });

        Schema::table('order_items', function (Blueprint $table) {
            $table->decimal('quantity', 12, 3)->change();
        });
    }

    public function down(): void
    {
        Schema::table('order_items', function (Blueprint $table) {
            $table->integer('quantity')->change();
        });

        Schema::table('orders', function (Blueprint $table) {
            $table->integer('item_count')->default(0)->change();
        });

        Schema::table('report_product_summaries', function (Blueprint $table) {
            $table->unsignedInteger('qty_sold')->default(0)->change();
        });

        Schema::table('report_daily_summaries', function (Blueprint $table) {
            $table->unsignedInteger('items_sold')->default(0)->change();
        });

        Schema::table('stock_movements', function (Blueprint $table) {
            $table->integer('quantity')->change();
            $table->integer('stock_before')->change();
            $table->integer('stock_after')->change();
        });

        Schema::table('open_bill_items', function (Blueprint $table) {
            $table->integer('qty')->change();
        });

        Schema::table('transaction_items', function (Blueprint $table) {
            $table->integer('qty')->change();
        });

        Schema::table('products', function (Blueprint $table) {
            $table->integer('stock')->default(0)->change();
        });
    }
};
