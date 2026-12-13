<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('stock_movements', function (Blueprint $table) {
            $table->uuid('id')->primary();

            $table->uuid('store_id');
            $table->uuid('product_id');
            $table->uuid('user_id')->nullable();

            // sale | restock | adjustment | initial | void | return
            $table->string('type', 20);

            $table->integer('quantity');
            $table->integer('stock_before');
            $table->integer('stock_after');

            $table->string('reference_type', 40)->nullable();
            $table->uuid('reference_id')->nullable();

            $table->text('notes')->nullable();
            $table->timestamp('occurred_at')->useCurrent();

            $table->timestamps();

            $table->index(['store_id', 'product_id', 'occurred_at']);
            $table->index(['store_id', 'occurred_at']);
            $table->index(['reference_type', 'reference_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('stock_movements');
    }
};
