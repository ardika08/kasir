<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Topping / pilihan produk: grup pilihan per toko (mis. "Level Pedas"), opsi di
 * dalamnya (mis. "Level 2", +Rp0), dan tabel penghubung grup <-> produk.
 *
 * Nama grup unik per toko lewat normalized_name. Grup yang dihapus (soft delete)
 * mengosongkan normalized_name sehingga namanya bisa dipakai lagi; NULL tidak
 * bentrok di indeks unik MySQL maupun SQLite.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('modifier_groups')) {
            Schema::create('modifier_groups', function (Blueprint $table) {
                $table->uuid('id')->primary();

                $table->uuid('store_id');
                $table->string('name', 80);
                $table->string('normalized_name', 80)->nullable();
                $table->unsignedTinyInteger('min_select')->default(0);
                $table->unsignedTinyInteger('max_select')->default(1);
                $table->integer('sort_order')->default(0);
                $table->boolean('is_sample')->default(false);

                $table->timestamps();
                $table->softDeletes();

                $table->unique(['store_id', 'normalized_name']);
                $table->index(['store_id', 'updated_at']);
                $table->index(['store_id', 'sort_order']);
            });
        }

        if (! Schema::hasTable('modifier_options')) {
            Schema::create('modifier_options', function (Blueprint $table) {
                $table->uuid('id')->primary();

                $table->uuid('store_id');
                $table->uuid('modifier_group_id');
                $table->string('name', 80);
                $table->decimal('price', 15, 2)->default(0);
                $table->boolean('is_available')->default(true);
                $table->integer('sort_order')->default(0);

                $table->timestamps();
                $table->softDeletes();

                $table->foreign('modifier_group_id')
                    ->references('id')
                    ->on('modifier_groups')
                    ->cascadeOnDelete();

                $table->index(['modifier_group_id', 'sort_order']);
                $table->index(['store_id', 'updated_at']);
            });
        }

        if (! Schema::hasTable('product_modifier_groups')) {
            Schema::create('product_modifier_groups', function (Blueprint $table) {
                $table->uuid('product_id');
                $table->uuid('modifier_group_id');
                $table->integer('sort_order')->default(0);

                $table->timestamps();

                $table->primary(['product_id', 'modifier_group_id']);
                $table->index('modifier_group_id');

                $table->foreign('product_id')
                    ->references('id')
                    ->on('products')
                    ->cascadeOnDelete();
                $table->foreign('modifier_group_id')
                    ->references('id')
                    ->on('modifier_groups')
                    ->cascadeOnDelete();
            });
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('product_modifier_groups');
        Schema::dropIfExists('modifier_options');
        Schema::dropIfExists('modifier_groups');
    }
};
