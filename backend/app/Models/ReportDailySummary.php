<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use App\Casts\NumericQuantity;
use Illuminate\Database\Eloquent\Model;

class ReportDailySummary extends Model
{
    use HasFactory;
    use HasUuids;

    protected $table = 'report_daily_summaries';

    protected $fillable = [
        'store_id',
        'summary_date',
        'transactions_count',
        'items_sold',
        'subtotal',
        'discount_total',
        'total',
        'cash_in',
        'cash_total',
        'qris_total',
        'transfer_total',
        'card_total',
    ];

    protected function casts(): array
    {
        return [
            'summary_date' => 'date',
            'transactions_count' => 'integer',
            'items_sold' => NumericQuantity::class,
            'subtotal' => 'decimal:2',
            'discount_total' => 'decimal:2',
            'total' => 'decimal:2',
            'cash_in' => 'decimal:2',
            'cash_total' => 'decimal:2',
            'qris_total' => 'decimal:2',
            'transfer_total' => 'decimal:2',
            'card_total' => 'decimal:2',
        ];
    }
}
