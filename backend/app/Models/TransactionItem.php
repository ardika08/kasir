<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use App\Casts\NumericQuantity;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TransactionItem extends Model
{
    use HasFactory;
    use HasUuids;

    protected $fillable = [
        'transaction_id',
        'product_id',
        'product_name',
        'sku',
        'unit_name',
        'qty',
        'unit_price',
        'gross_amount',
        'discount_type',
        'discount_value',
        'discount_amount',
        'subtotal',
        'base_unit_price',
        'modifiers',
        'modifiers_total',
    ];

    protected function casts(): array
    {
        return [
            'qty' => NumericQuantity::class,
            'unit_price' => 'decimal:2',
            'gross_amount' => 'decimal:2',
            'discount_value' => 'decimal:2',
            'discount_amount' => 'decimal:2',
            'subtotal' => 'decimal:2',
            'base_unit_price' => 'decimal:2',
            // Snapshot pilihan produk: [{group_id, group_name, option_id, option_name, price}].
            'modifiers' => 'array',
            'modifiers_total' => 'decimal:2',
        ];
    }

    public function transaction(): BelongsTo
    {
        return $this->belongsTo(Transaction::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }
}
