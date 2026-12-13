<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class OpenBill extends Model
{
    use HasFactory;
    use HasUuids;
    use SoftDeletes;

    protected $fillable = [
        'id',
        'store_id',
        'user_id',
        'customer_name',
        'subtotal',
        'item_discount_total',
        'order_discount_type',
        'order_discount_value',
        'discount_total',
        'total',
        'status',
        'completed_transaction_id',
        'is_sample',
    ];

    protected function casts(): array
    {
        return [
            'subtotal' => 'decimal:2',
            'item_discount_total' => 'decimal:2',
            'order_discount_value' => 'decimal:2',
            'discount_total' => 'decimal:2',
            'total' => 'decimal:2',
            'is_sample' => 'boolean',
        ];
    }

    public function items(): HasMany
    {
        return $this->hasMany(OpenBillItem::class);
    }

    public function completedTransaction(): BelongsTo
    {
        return $this->belongsTo(Transaction::class, 'completed_transaction_id');
    }
}
