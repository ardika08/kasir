<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('units', function (Blueprint $table) {
            $table->uuid('id')->primary();

            $table->string('name', 40);
            $table->string('abbreviation', 10)->unique();
            $table->boolean('is_default')->default(false);

            $table->timestamps();
        });

        $now = now();

        DB::table('units')->insert([
            ['id' => (string) Str::uuid(), 'name' => 'Pieces', 'abbreviation' => 'pcs', 'is_default' => true, 'created_at' => $now, 'updated_at' => $now],
            ['id' => (string) Str::uuid(), 'name' => 'Porsi', 'abbreviation' => 'porsi', 'is_default' => true, 'created_at' => $now, 'updated_at' => $now],
            ['id' => (string) Str::uuid(), 'name' => 'Botol', 'abbreviation' => 'botol', 'is_default' => true, 'created_at' => $now, 'updated_at' => $now],
            ['id' => (string) Str::uuid(), 'name' => 'Bungkus', 'abbreviation' => 'bungkus', 'is_default' => true, 'created_at' => $now, 'updated_at' => $now],
            ['id' => (string) Str::uuid(), 'name' => 'Kotak', 'abbreviation' => 'kotak', 'is_default' => true, 'created_at' => $now, 'updated_at' => $now],
            ['id' => (string) Str::uuid(), 'name' => 'Kilogram', 'abbreviation' => 'kg', 'is_default' => true, 'created_at' => $now, 'updated_at' => $now],
            ['id' => (string) Str::uuid(), 'name' => 'Liter', 'abbreviation' => 'liter', 'is_default' => true, 'created_at' => $now, 'updated_at' => $now],
            ['id' => (string) Str::uuid(), 'name' => 'Karung', 'abbreviation' => 'karung', 'is_default' => true, 'created_at' => $now, 'updated_at' => $now],
        ]);

        Schema::create('suppliers', function (Blueprint $table) {
            $table->uuid('id')->primary();

            $table->uuid('store_id');
            $table->string('name', 100);
            $table->string('contact', 40)->nullable();
            $table->text('notes')->nullable();
            $table->boolean('is_default')->default(false);

            $table->timestamps();
            $table->softDeletes();

            $table->unique(['store_id', 'name']);
            $table->index(['store_id', 'name']);
            $table->index(['store_id', 'updated_at']);
        });

        Schema::table('products', function (Blueprint $table) {
            $table->index(['store_id', 'supplier_id']);
            $table->index(['store_id', 'unit_id']);
        });
    }

    public function down(): void
    {
        Schema::table('products', function (Blueprint $table) {
            $table->dropIndex(['store_id', 'supplier_id']);
            $table->dropIndex(['store_id', 'unit_id']);
        });

        Schema::dropIfExists('suppliers');
        Schema::dropIfExists('units');
    }
};
