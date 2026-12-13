<?php

namespace App\Services\Catalog;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use RuntimeException;

class ProductPhotoService
{
    public function store(UploadedFile $photo, string $storeId, string $productId): string
    {
        $extension = $photo->extension() ?: 'jpg';
        $path = $photo->storeAs(
            "stores/{$storeId}/products",
            "{$productId}.{$extension}",
            'r2',
        );

        if ($path === false) {
            throw new RuntimeException('Foto produk gagal diunggah.');
        }

        return Storage::disk('r2')->url($path);
    }
}
