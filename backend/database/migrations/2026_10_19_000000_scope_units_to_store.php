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
        Schema::table('units', function (Blueprint $table) {
            $table->uuid('store_id')->nullable()->after('id');
        });

        Schema::table('units', function (Blueprint $table) {
            $table->dropUnique(['abbreviation']);
        });

        $now = now();
        $legacyUnits = DB::table('units')->whereNull('store_id')->get();
        $storeIds = DB::table('stores')->pluck('id')
            ->merge(DB::table('products')->whereNotNull('store_id')->distinct()->pluck('store_id'))
            ->unique()
            ->values();

        foreach ($storeIds as $storeId) {
            $usedUnitIds = DB::table('products')
                ->where('store_id', $storeId)
                ->whereNotNull('unit_id')
                ->pluck('unit_id')
                ->all();

            $needed = $legacyUnits->filter(
                fn ($unit) => (bool) $unit->is_default || in_array($unit->id, $usedUnitIds, true),
            );

            $map = [];

            foreach ($needed as $legacy) {
                $existing = DB::table('units')
                    ->where('store_id', $storeId)
                    ->where('abbreviation', $legacy->abbreviation)
                    ->first();

                if ($existing !== null) {
                    $map[$legacy->id] = $existing->id;

                    continue;
                }

                $newId = (string) Str::uuid();
                DB::table('units')->insert([
                    'id' => $newId,
                    'store_id' => $storeId,
                    'name' => $legacy->name,
                    'abbreviation' => $legacy->abbreviation,
                    'is_default' => $legacy->is_default,
                    'created_at' => $legacy->created_at ?? $now,
                    'updated_at' => $now,
                ]);
                $map[$legacy->id] = $newId;
            }

            foreach ($map as $oldId => $newId) {
                DB::table('products')
                    ->where('store_id', $storeId)
                    ->where('unit_id', $oldId)
                    ->update(['unit_id' => $newId]);
            }
        }

        DB::table('units')->whereNull('store_id')->delete();

        Schema::table('units', function (Blueprint $table) {
            $table->uuid('store_id')->nullable(false)->change();
        });

        Schema::table('units', function (Blueprint $table) {
            $table->unique(['store_id', 'name']);
            $table->unique(['store_id', 'abbreviation']);
            $table->index('store_id');
        });
    }

    public function down(): void
    {
        Schema::table('units', function (Blueprint $table) {
            $table->dropUnique(['store_id', 'name']);
            $table->dropUnique(['store_id', 'abbreviation']);
            $table->dropIndex(['store_id']);
            $table->dropColumn('store_id');
        });
    }
};
