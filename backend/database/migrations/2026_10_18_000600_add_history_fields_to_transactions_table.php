<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('transactions', function (Blueprint $table) {
            $table->string('customer_name', 120)->nullable();
            $table->string('cashier_name', 120)->nullable();

            $table->index(['store_id', 'customer_name']);
            $table->index(['store_id', 'cashier_name']);
        });
    }

    public function down(): void
    {
        Schema::table('transactions', function (Blueprint $table) {
            $table->dropIndex(['store_id', 'customer_name']);
            $table->dropIndex(['store_id', 'cashier_name']);
            $table->dropColumn(['customer_name', 'cashier_name']);
        });
    }
};
