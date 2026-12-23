<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

/*
| Tugas terjadwal. Di server butuh satu cron (user web, mis. www-data):
|   * * * * * cd /path/ke/backend && php artisan schedule:run >> /dev/null 2>&1
*/

// Token API kedaluwarsa (expires_at lewat > 24 jam) dihapus agar tabel tidak membengkak.
Schedule::command('sanctum:prune-expired', ['--hours' => 24])
    ->dailyAt('03:10')
    ->withoutOverlapping()
    ->onOneServer();

// Token atur ulang kata sandi yang sudah kedaluwarsa.
Schedule::command('auth:clear-resets')
    ->dailyAt('03:20')
    ->withoutOverlapping()
    ->onOneServer();

// Catatan job gagal lebih dari 7 hari (antrean database).
Schedule::command('queue:prune-failed', ['--hours' => 168])
    ->dailyAt('03:30')
    ->withoutOverlapping()
    ->onOneServer();
