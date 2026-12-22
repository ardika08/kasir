<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('devices', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('store_id')->index();
            $table->string('client_id', 100);
            $table->string('name', 100);
            $table->string('type', 20)->default('desktop');
            $table->string('os', 100)->nullable();
            $table->string('browser', 100)->nullable();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete()->index();
            $table->string('status', 20)->default('active')->index();
            $table->timestamp('last_active_at')->nullable();
            $table->timestamps();

            $table->unique(['store_id', 'client_id']);
        });

        Schema::table('personal_access_tokens', function (Blueprint $table) {
            $table->uuid('device_id')->nullable()->index();
        });
    }

    public function down(): void
    {
        Schema::table('personal_access_tokens', function (Blueprint $table) {
            $table->dropColumn('device_id');
        });

        Schema::dropIfExists('devices');
    }
};
