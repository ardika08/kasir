<?php

namespace App\Support;

use App\Models\Store;
use App\Models\User;

/**
 * Toko aktif untuk request terautentikasi. Diisi satu kali oleh middleware
 * EnsureStoreAccess dari akun yang login, jadi controller/request/service
 * tidak perlu (dan tidak boleh) menentukan toko dari payload klien.
 */
class StoreContext
{
    private ?User $user = null;

    private ?Store $store = null;

    public function setUser(?User $user): void
    {
        $this->user = $user;
        $this->store = null;
    }

    public function user(): ?User
    {
        return $this->user;
    }

    public function id(): ?string
    {
        $storeId = $this->user?->store_id;

        return is_string($storeId) && $storeId !== '' ? $storeId : null;
    }

    public function store(): ?Store
    {
        $id = $this->id();

        if ($id === null) {
            return null;
        }

        if ($this->store === null || $this->store->id !== $id) {
            $this->store = Store::query()->find($id);
        }

        return $this->store;
    }
}
