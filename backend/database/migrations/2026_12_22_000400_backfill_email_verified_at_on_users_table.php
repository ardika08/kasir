<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    /**
     * Akun yang sudah ada sebelum fitur verifikasi dianggap terverifikasi agar
     * tidak tiba-tiba diminta verifikasi. Hanya mengisi data, bukan mengubah skema.
     */
    public function up(): void
    {
        DB::table('users')
            ->whereNull('email_verified_at')
            ->update(['email_verified_at' => now()]);
    }

    public function down(): void
    {
        // Backfill data tidak dibalik.
    }
};
