<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use App\Casts\NumericQuantity;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ReportProductSummary extends Model
{
    use HasFactory;
    use HasUuids;

    protected $table = 'report_product_summaries';

    protected $fillable = [
        'store_id',
        'product_id',
        'summary_date',
        'product_name',
        'sku',
        'unit_name',
        'qty_sold',
        'gross_sales',
        'discount_total',
        'net_sales',
    ];

    protected function casts(): array
    {
        return [
            'summary_date' => 'date',
            'qty_sold' => NumericQuantity::class,
            'gross_sales' => 'decimal:2',
            'discount_total' => 'decimal:2',
            'net_sales' => 'decimal:2',
        ];
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }
}
