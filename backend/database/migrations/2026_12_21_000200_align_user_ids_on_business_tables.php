<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // user_id lama bertipe UUID dan tidak terhubung ke tabel users (bigint).
        // Data lama tidak bisa dipetakan, jadi kolom dibuat ulang sebagai bigint FK.
        Schema::table('transactions', function (Blueprint $table) {
            $table->dropIndex(['user_id']);
            $table->dropColumn('user_id');
        });

        Schema::table('transactions', function (Blueprint $table) {
            $table->foreignId('user_id')->nullable()->index()->constrained('users')->nullOnDelete();
        });

        Schema::table('open_bills', function (Blueprint $table) {
            $table->dropColumn('user_id');
        });

        Schema::table('open_bills', function (Blueprint $table) {
            $table->foreignId('user_id')->nullable()->index()->constrained('users')->nullOnDelete();
        });

        Schema::table('stock_movements', function (Blueprint $table) {
            $table->dropColumn('user_id');
        });

        Schema::table('stock_movements', function (Blueprint $table) {
            $table->foreignId('user_id')->nullable()->index()->constrained('users')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('transactions', function (Blueprint $table) {
            $table->dropConstrainedForeignId('user_id');
        });
        Schema::table('transactions', function (Blueprint $table) {
            $table->uuid('user_id')->nullable()->index();
        });

        Schema::table('open_bills', function (Blueprint $table) {
            $table->dropConstrainedForeignId('user_id');
        });
        Schema::table('open_bills', function (Blueprint $table) {
            $table->uuid('user_id')->nullable();
        });

        Schema::table('stock_movements', function (Blueprint $table) {
            $table->dropConstrainedForeignId('user_id');
        });
        Schema::table('stock_movements', function (Blueprint $table) {
            $table->uuid('user_id')->nullable();
        });
    }
};
