<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Transaction extends Model
{
    use HasFactory;
    use HasUuids;
    use SoftDeletes;

    protected $fillable = [
        'id',
        'store_id',
        'user_id',
        'customer_name',
        'cashier_name',
        'transaction_number',
        'subtotal',
        'item_discount_total',
        'order_discount_type',
        'order_discount_value',
        'discount_total',
        'total',
        'paid_total',
        'change_total',
        'status',
        'voided_at',
        'voided_by',
        'void_reason',
        'source',
        'notes',
        'is_sample',
        'occurred_at',
    ];

    protected function casts(): array
    {
        return [
            'subtotal' => 'decimal:2',
            'item_discount_total' => 'decimal:2',
            'order_discount_value' => 'decimal:2',
            'discount_total' => 'decimal:2',
            'total' => 'decimal:2',
            'paid_total' => 'decimal:2',
            'change_total' => 'decimal:2',
            'is_sample' => 'boolean',
            'occurred_at' => 'datetime',
            'voided_at' => 'datetime',
        ];
    }

    public function items(): HasMany
    {
        return $this->hasMany(TransactionItem::class);
    }

    public function payments(): HasMany
    {
        // Urutan tetap untuk pembayaran split (Tunai, QRIS, Transfer, Kartu) supaya
        // riwayat, detail, dan struk selalu menulis "Tunai + QRIS" dengan urutan sama.
        return $this->hasMany(Payment::class)
            ->orderByRaw("case method when 'cash' then 0 when 'qris' then 1 when 'transfer' then 2 when 'card' then 3 else 4 end");
    }

    public function voidedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'voided_by');
    }

    public function scopeReal($query)
    {
        return $query->where('is_sample', false);
    }

    public function scopeSample($query)
    {
        return $query->where('is_sample', true);
    }
}
