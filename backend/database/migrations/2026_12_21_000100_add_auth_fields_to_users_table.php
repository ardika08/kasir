<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->uuid('store_id')->nullable()->index();
            $table->string('role', 20)->default('cashier')->index();
            $table->string('status', 20)->default('active')->index();
            $table->string('phone', 30)->nullable();
            $table->timestamp('last_active_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['store_id', 'role', 'status', 'phone', 'last_active_at']);
        });
    }
};
