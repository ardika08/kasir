<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use App\Casts\NumericQuantity;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Order extends Model
{
    use HasFactory;
    use HasUuids;

    protected $fillable = [
        'id',
        'store_id',
        'order_number',
        'status',
        'source',
        'buyer_name',
        'buyer_phone',
        'notes',
        'subtotal',
        'total',
        'item_count',
        'transaction_id',
        'placed_at',
        'processed_at',
    ];

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class);
    }

    public function items(): HasMany
    {
        // Primary key UUID di MySQL/MariaDB tidak menjamin urutan baris; orderBy
        // eksplisit menjaga urutan item konsisten di API, struk, dan pesan WA.
        return $this->hasMany(OrderItem::class)
            ->orderBy('created_at')
            ->orderBy('id');
    }

    public function transaction(): BelongsTo
    {
        return $this->belongsTo(Transaction::class);
    }

    protected function casts(): array
    {
        return [
            'subtotal' => 'decimal:2',
            'total' => 'decimal:2',
            'item_count' => NumericQuantity::class,
            'placed_at' => 'datetime',
            'processed_at' => 'datetime',
        ];
    }
}
