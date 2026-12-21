<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Store extends Model
{
    use HasFactory;
    use HasUuids;

    protected static function booted(): void
    {
        static::created(function (Store $store) {
            Unit::provisionDefaultsForStore($store->id);
        });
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
