<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use App\Casts\NumericQuantity;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OrderItem extends Model
{
    use HasFactory;
    use HasUuids;

    protected $fillable = [
        'id',
        'order_id',
        'product_id',
        'name',
        'sku',
        'unit',
        'image_url',
        'price',
        'quantity',
        'subtotal',
        'base_unit_price',
        'modifiers',
        'modifiers_total',
    ];

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    protected function casts(): array
    {
        return [
            'price' => 'decimal:2',
            'quantity' => NumericQuantity::class,
            'subtotal' => 'decimal:2',
            'base_unit_price' => 'decimal:2',
            // Snapshot pilihan produk: [{group_id, group_name, option_id, option_name, price}].
            'modifiers' => 'array',
            'modifiers_total' => 'decimal:2',
        ];
    }
}
