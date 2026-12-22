<?php

namespace Tests\Feature;

use App\Models\Store;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Tests\TestCase;

class BackfillEmailVerifiedMigrationTest extends TestCase
{
    use RefreshDatabase;

    public function test_backfill_marks_only_unverified_existing_users_and_keeps_other_columns(): void
    {
        $store = Store::factory()->create();
        $earlier = Carbon::parse('2026-01-02 03:04:05');

        $legacy = User::factory()->create([
            'store_id' => $store->id,
            'email' => 'lama@example.com',
            'email_verified_at' => null,
        ]);
        $alreadyVerified = User::factory()->create([
            'store_id' => $store->id,
            'email' => 'sudah@example.com',
            'email_verified_at' => $earlier,
        ]);
        $passwordBefore = $legacy->password;

        $migration = require database_path('migrations/2026_12_22_000400_backfill_email_verified_at_on_users_table.php');
        $migration->up();

        $legacy->refresh();
        $this->assertNotNull($legacy->email_verified_at);
        $this->assertSame($passwordBefore, $legacy->password);
        $this->assertSame('lama@example.com', $legacy->email);
        $this->assertEquals($earlier, $alreadyVerified->fresh()->email_verified_at);

        // Dijalankan ulang tidak mengubah apa pun (idempoten).
        $verifiedAt = $legacy->email_verified_at;
        Carbon::setTestNow(now()->addDay());
        $migration->up();
        Carbon::setTestNow();
        $this->assertEquals($verifiedAt, $legacy->fresh()->email_verified_at);
    }
}
