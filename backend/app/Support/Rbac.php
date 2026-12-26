<?php

namespace App\Support;

use App\Models\User;

class Rbac
{
    public const ALL = [
        User::ROLE_OWNER,
        User::ROLE_ADMIN,
        User::ROLE_CASHIER,
        User::ROLE_WAREHOUSE,
    ];

    public const CATALOG_MANAGERS = [
        User::ROLE_OWNER,
        User::ROLE_ADMIN,
        User::ROLE_WAREHOUSE,
    ];

    public const TRANSACTION_ROLES = [
        User::ROLE_OWNER,
        User::ROLE_ADMIN,
        User::ROLE_CASHIER,
    ];

    public const ORDER_ROLES = [
        User::ROLE_OWNER,
        User::ROLE_ADMIN,
        User::ROLE_CASHIER,
    ];

    public const REPORT_ROLES = [
        User::ROLE_OWNER,
        User::ROLE_ADMIN,
    ];

    public const SYNC_CATALOG_TYPES = [
        'categories',
        'deleted_categories',
        'units',
        'deleted_units',
        'suppliers',
        'products',
        'stock_movements',
        'deleted_products',
        'deleted_suppliers',
        'modifier_groups',
        'deleted_modifier_groups',
    ];

    public const SYNC_TRANSACTION_TYPES = [
        'transactions',
        'open_bills',
        'deleted_open_bills',
    ];

    public static function canManageCatalog(User $user): bool
    {
        return in_array($user->role, self::CATALOG_MANAGERS, true);
    }

    public static function canManageTransactions(User $user): bool
    {
        return in_array($user->role, self::TRANSACTION_ROLES, true);
    }

    public static function canManageOrders(User $user): bool
    {
        return in_array($user->role, self::ORDER_ROLES, true);
    }

    public static function canViewReports(User $user): bool
    {
        return in_array($user->role, self::REPORT_ROLES, true);
    }

    public static function canSyncType(User $user, string $type): bool
    {
        if (in_array($type, self::SYNC_CATALOG_TYPES, true)) {
            return self::canManageCatalog($user);
        }

        if (in_array($type, self::SYNC_TRANSACTION_TYPES, true)) {
            return self::canManageTransactions($user);
        }

        return $user->isOwner();
    }

    /**
     * Data types that may be returned by /sync/pull for this role.
     *
     * @return list<string>
     */
    public static function pullDataTypes(User $user): array
    {
        $types = [];

        if (self::canManageCatalog($user)) {
            $types = [...$types, 'categories', 'units', 'suppliers', 'products', 'modifier_groups', 'stock_movements'];
        } else {
            // Kasir tetap perlu katalog produk (kategori dan grup pilihan) untuk transaksi.
            $types = [...$types, 'categories', 'units', 'products', 'modifier_groups'];
        }

        if (self::canManageTransactions($user)) {
            $types = [...$types, 'open_bills', 'transactions'];
        }

        return array_values(array_unique($types));
    }
}
