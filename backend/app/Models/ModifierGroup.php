<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Grup pilihan produk per toko (mis. "Level Pedas" wajib 1, "Topping" maks 3).
 * Dibuat sekali lalu ditempel ke banyak produk lewat product_modifier_groups.
 */
class ModifierGroup extends Model
{
    use HasFactory;
    use HasUuids;
    use SoftDeletes;

    public const MAX_NAME_LENGTH = 80;

    /** Batas grup yang boleh ditempel ke satu produk. */
    public const MAX_GROUPS_PER_PRODUCT = 20;

    /** Batas opsi dalam satu grup (juga batas pilihan per item). */
    public const MAX_OPTIONS_PER_GROUP = 30;

    protected $fillable = [
        'id',
        'store_id',
        'name',
        'min_select',
        'max_select',
        'sort_order',
        'is_sample',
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
     * Route binding {group} hanya mencakup grup milik toko pengguna,
     * sehingga grup toko lain selalu 404.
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
            'min_select' => 'integer',
            'max_select' => 'integer',
            'sort_order' => 'integer',
            'is_sample' => 'boolean',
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

    public function options(): HasMany
    {
        return $this->hasMany(ModifierOption::class)
            ->orderBy('sort_order')
            ->orderBy('name');
    }

    public function products(): BelongsToMany
    {
        return $this->belongsToMany(Product::class, 'product_modifier_groups')
            ->withPivot('sort_order')
            ->withTimestamps();
    }
}
