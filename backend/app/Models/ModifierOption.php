<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Satu opsi dalam grup pilihan (mis. "Extra Shot" +Rp5.000). Stok opsi tidak
 * dilacak; hanya status tersedia/habis.
 */
class ModifierOption extends Model
{
    use HasFactory;
    use HasUuids;
    use SoftDeletes;

    /**
     * Perubahan opsi (termasuk tandai habis) ikut memperbarui updated_at grup,
     * sehingga /sync/pull mengirim ulang grup beserta opsinya.
     *
     * @var list<string>
     */
    protected $touches = ['group'];

    protected $fillable = [
        'id',
        'store_id',
        'modifier_group_id',
        'name',
        'price',
        'is_available',
        'sort_order',
    ];

    /**
     * Route binding {option} hanya mencakup opsi milik toko pengguna.
     */
    public function resolveRouteBinding($value, $field = null): ?self
    {
        $query = $this->newQuery()->where($field ?? $this->getRouteKeyName(), $value);
        $storeId = request()->user()?->store_id;

        if ($storeId !== null) {
            $query->where('store_id', $storeId);
        }

        return $query->firstOrFail();
    }

    protected function casts(): array
    {
        return [
            'price' => 'decimal:2',
            'is_available' => 'boolean',
            'sort_order' => 'integer',
        ];
    }

    public function group(): BelongsTo
    {
        return $this->belongsTo(ModifierGroup::class, 'modifier_group_id');
    }
}
