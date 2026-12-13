<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('payments', function (Blueprint $table) {
            $table->uuid('id')->primary();

            $table->uuid('transaction_id');

            // cash | qris | transfer | card
            $table->string('method', 20);

            $table->decimal('amount', 15, 2);
            $table->decimal('tendered_amount', 15, 2)->nullable();
            $table->decimal('change_amount', 15, 2)->default(0);

            $table->string('reference_number', 120)->nullable();
            $table->text('notes')->nullable();
            $table->timestamp('paid_at')->useCurrent();

            $table->timestamps();

            $table->foreign('transaction_id')
                ->references('id')
                ->on('transactions')
                ->cascadeOnDelete();

            $table->index('transaction_id');
            $table->index(['transaction_id', 'method']);
            $table->index('paid_at');
            $table->index('method');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payments');
    }
};
