<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('stores', function (Blueprint $table) {
            $table->uuid('id')->primary();

            $table->string('name', 60);
            $table->text('address')->nullable();
            $table->string('phone', 30)->nullable();
            $table->string('logo_url', 2048)->nullable();

            // free | premium
            $table->string('plan', 20)->default('free');
            $table->string('receipt_width', 10)->default('80mm');
            $table->string('timezone', 64)->nullable();

            $table->timestamps();

            $table->index('plan');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('stores');
    }
};
