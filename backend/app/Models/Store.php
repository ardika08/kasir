<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class Store extends Model
{
    use HasFactory;
    use HasUuids;

    protected static function booted(): void
    {
        // Tanpa slug, tautan katalog publik tidak bisa dibuka.
        static::creating(function (Store $store) {
            if (blank($store->catalog_slug)) {
                $store->catalog_slug = static::uniqueCatalogSlug((string) $store->name);
            }
        });

        static::created(function (Store $store) {
            Unit::provisionDefaultsForStore($store->id);
        });
    }

    public static function uniqueCatalogSlug(string $name, ?string $ignoreId = null): string
    {
        $base = Str::limit(Str::slug($name), 70, '') ?: 'toko';
        $slug = $base;

        for ($i = 2; static::query()
            ->where('catalog_slug', $slug)
            ->when($ignoreId !== null, fn ($query) => $query->whereKeyNot($ignoreId))
            ->exists(); $i++) {
            $slug = "{$base}-{$i}";
        }

        return $slug;
    }

    public function products(): HasMany
    {
        return $this->hasMany(Product::class);
    }

    public function units(): HasMany
    {
        return $this->hasMany(Unit::class);
    }

    public function suppliers(): HasMany
    {
        return $this->hasMany(Supplier::class);
    }

    public function catalogProducts(): HasMany
    {
        return $this->hasMany(CatalogProduct::class);
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }

    protected $fillable = [
        'name',
        'address',
        'phone',
        'logo_url',
        'plan',
        'receipt_width',
        'timezone',
        'catalog_slug',
        'catalog_whatsapp_number',
        'catalog_active',
    ];

    protected function casts(): array
    {
        return [
            'catalog_active' => 'boolean',
        ];
    }
}
