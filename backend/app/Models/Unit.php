<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class Unit extends Model
{
    use HasFactory;
    use HasUuids;

    public const DEFAULT_UNITS = [
        ['name' => 'Pieces', 'abbreviation' => 'pcs'],
        ['name' => 'Porsi', 'abbreviation' => 'porsi'],
        ['name' => 'Botol', 'abbreviation' => 'botol'],
        ['name' => 'Bungkus', 'abbreviation' => 'bungkus'],
        ['name' => 'Kotak', 'abbreviation' => 'kotak'],
        ['name' => 'Kilogram', 'abbreviation' => 'kg'],
        ['name' => 'Liter', 'abbreviation' => 'liter'],
        ['name' => 'Karung', 'abbreviation' => 'karung'],
    ];

    protected $fillable = [
        'id',
        'store_id',
        'name',
        'abbreviation',
        'is_default',
    ];

    /**
     * Route binding {unit} hanya mencakup satuan milik toko pengguna.
     */
    public function resolveRouteBinding($value, $field = null): ?self
    {
        $query = $this->newQuery()->where($field ?? $this->getRouteKeyName(), $value);
        $storeId = request()->user()?->store_id;

        if ($storeId !== null) {
            $query->where('store_id', $storeId);
        }

        return $query->firstOrFail();
    }

    protected function casts(): array
    {
        return [
            'is_default' => 'boolean',
        ];
    }

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class);
    }

    public function products(): HasMany
    {
        return $this->hasMany(Product::class);
    }

    /**
     * Pastikan setiap toko memiliki 8 satuan default tanpa menduplikasi yang sudah ada.
     *
     * @return \Illuminate\Database\Eloquent\Collection<int, Unit>
     */
    public static function provisionDefaultsForStore(string $storeId): \Illuminate\Database\Eloquent\Collection
    {
        $units = new \Illuminate\Database\Eloquent\Collection;

        foreach (self::DEFAULT_UNITS as $default) {
            $unit = self::query()->firstOrCreate(
                [
                    'store_id' => $storeId,
                    'abbreviation' => $default['abbreviation'],
                ],
                [
                    'id' => (string) Str::uuid(),
                    'name' => $default['name'],
                    'is_default' => true,
                ],
            );

            $units->push($unit);
        }

        return $units;
    }
}
