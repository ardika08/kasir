<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Category extends Model
{
    use HasUuids;

    public const MAX_NAME_LENGTH = 40;

    /**
     * Id kategori contoh dari frontend lama -> nama tampilan.
     * Dipakai saat klien lama masih mengirim teks kategori.
     */
    public const LEGACY_NAMES = [
        'minuman' => 'Minuman',
        'makanan' => 'Makanan',
        'snack' => 'Snack',
        'sembako' => 'Sembako',
    ];

    protected $fillable = [
        'id',
        'store_id',
        'name',
        'sort_order',
    ];

    /**
     * Mutator (bukan event model) agar normalized_name tetap terisi walau event
     * dimatikan, mis. di seeder dengan WithoutModelEvents.
     */
    protected function name(): Attribute
    {
        return Attribute::make(
            set: fn (mixed $value) => [
                'name' => trim((string) $value),
                'normalized_name' => self::normalize((string) $value),
            ],
        );
    }

    /**
     * Route binding {category} hanya mencakup kategori milik toko pengguna,
     * sehingga kategori toko lain selalu 404.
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
            'sort_order' => 'integer',
        ];
    }

    public static function normalize(string $name): string
    {
        return mb_strtolower(trim($name));
    }

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class);
    }

    public function products(): HasMany
    {
        return $this->hasMany(Product::class);
    }
}
