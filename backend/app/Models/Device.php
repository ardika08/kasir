<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Schema;

class Device extends Model
{
    use HasUuids;

    public const TYPE_DESKTOP = 'desktop';

    public const TYPE_TABLET = 'tablet';

    public const TYPE_PHONE = 'phone';

    public const TYPE_PRINTER = 'printer';

    public const TYPES = [
        self::TYPE_DESKTOP,
        self::TYPE_TABLET,
        self::TYPE_PHONE,
        self::TYPE_PRINTER,
    ];

    public const STATUS_ACTIVE = 'active';

    public const STATUS_INACTIVE = 'inactive';

    protected $fillable = [
        'store_id',
        'client_id',
        'name',
        'type',
        'os',
        'browser',
        'user_id',
        'status',
        'last_active_at',
    ];

    protected function casts(): array
    {
        return [
            'last_active_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class);
    }

    /**
     * Skema perangkat baru mungkin belum dimigrasikan di database lama.
     * Selama tabel/kolom belum ada, fitur lama tetap berjalan tanpa device.
     */
    public static function schemaReady(): bool
    {
        return Schema::hasTable('devices')
            && Schema::hasColumn('personal_access_tokens', 'device_id');
    }

    public static function findByClientId(string $storeId, string $clientId): ?self
    {
        return self::query()
            ->where('store_id', $storeId)
            ->where('client_id', $clientId)
            ->first();
    }
}
