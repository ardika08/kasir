<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('stores', function (Blueprint $table) {
            // Slug publik katalog, contoh: warung-sinar-jaya.
            $table->string('catalog_slug', 80)->nullable();
            // Nomor WhatsApp tujuan pesanan; fallback ke phone bila kosong.
            $table->string('catalog_whatsapp_number', 30)->nullable();

            $table->unique('catalog_slug');
        });
    }

    public function down(): void
    {
        Schema::table('stores', function (Blueprint $table) {
            $table->dropUnique(['catalog_slug']);
            $table->dropColumn(['catalog_slug', 'catalog_whatsapp_number']);
        });
    }
};
