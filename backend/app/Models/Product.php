<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use App\Casts\NumericQuantity;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class Product extends Model
{
    use HasFactory;
    use HasUuids;
    use SoftDeletes;

    protected $fillable = [
        'id',
        'store_id',
        'unit_id',
        'category_id',
        'category',
        'supplier_id',
        'name',
        'sku',
        'barcode',
        'price',
        'cost_price',
        'stock',
        'min_stock',
        'image_url',
        'is_active',
        'is_sample',
    ];

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class);
    }

    public function unit(): BelongsTo
    {
        return $this->belongsTo(Unit::class);
    }

    /**
     * Kategori toko. Bukan "category" karena nama itu dipakai kolom teks lama.
     */
    public function productCategory(): BelongsTo
    {
        return $this->belongsTo(Category::class, 'category_id');
    }

    /**
     * Relasi yang dimuat bersama produk untuk respons API. Kategori hanya ikut
     * bila tabelnya sudah ada (sebelum migrasi kategori dijalankan, dilewati).
     *
     * @return list<string>
     */
    public static function apiRelations(): array
    {
        $relations = ['unit:id,name,abbreviation', 'supplier:id,name', 'modifierGroups:id'];

        if (\App\Support\CategorySchema::ready()) {
            $relations[] = 'productCategory:id,name';
        }

        return $relations;
    }

    /**
     * Grup pilihan (topping) yang ditempel ke produk, urut sesuai pivot.
     * Grup yang sudah dihapus otomatis tidak ikut (soft delete).
     */
    public function modifierGroups(): BelongsToMany
    {
        return $this->belongsToMany(ModifierGroup::class, 'product_modifier_groups')
            ->withPivot('sort_order')
            ->withTimestamps()
            ->orderByPivot('sort_order')
            ->orderBy('modifier_groups.name');
    }

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    public function stockMovements(): HasMany
    {
        return $this->hasMany(StockMovement::class);
    }

    public function catalogProduct(): HasOne
    {
        return $this->hasOne(CatalogProduct::class);
    }

    protected function casts(): array
    {
        return [
            'price' => 'decimal:2',
            'cost_price' => 'decimal:2',
            'stock' => NumericQuantity::class,
            'min_stock' => 'integer',
            'is_active' => 'boolean',
            'is_sample' => 'boolean',
        ];
    }
}
