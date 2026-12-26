<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Snapshot pilihan produk per item transaksi, open bill, dan pesanan WA.
 *
 * - modifiers: JSON [{group_id, group_name, option_id, option_name, price}]
 * - modifiers_total: jumlah harga opsi per unit
 * - base_unit_price: harga dasar per unit (sebelum opsi)
 *
 * unit_price (atau price di order_items) tetap harga efektif per unit
 * = base_unit_price + modifiers_total, sehingga laporan dan diskon tidak berubah.
 */
return new class extends Migration
{
    private const TABLES = ['transaction_items', 'open_bill_items', 'order_items'];

    public function up(): void
    {
        foreach (self::TABLES as $tableName) {
            if (! Schema::hasTable($tableName)) {
                continue;
            }

            if (! Schema::hasColumn($tableName, 'modifiers')) {
                Schema::table($tableName, function (Blueprint $table) {
                    $table->json('modifiers')->nullable();
                });
            }

            if (! Schema::hasColumn($tableName, 'modifiers_total')) {
                Schema::table($tableName, function (Blueprint $table) {
                    $table->decimal('modifiers_total', 15, 2)->default(0);
                });
            }

            if (! Schema::hasColumn($tableName, 'base_unit_price')) {
                Schema::table($tableName, function (Blueprint $table) {
                    $table->decimal('base_unit_price', 15, 2)->nullable();
                });
            }
        }
    }

    public function down(): void
    {
        foreach (self::TABLES as $tableName) {
            if (! Schema::hasTable($tableName)) {
                continue;
            }

            foreach (['modifiers', 'modifiers_total', 'base_unit_price'] as $column) {
                if (Schema::hasColumn($tableName, $column)) {
                    Schema::table($tableName, function (Blueprint $table) use ($column) {
                        $table->dropColumn($column);
                    });
                }
            }
        }
    }
};
