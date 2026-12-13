<?php

namespace App\Services\Catalog;

use App\Models\Product;
use App\Models\Store;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Query\JoinClause;

class CatalogProductQuery
{
    public function forStore(Store $store): Builder
    {
        return Product::query()
            ->leftJoin('catalog_products as catalog', function (JoinClause $join) use ($store) {
                $join->on('catalog.product_id', '=', 'products.id')
                    ->where('catalog.store_id', '=', $store->id);
            })
            ->where('products.store_id', $store->id)
            ->where('products.is_active', true)
            ->where('products.stock', '>', 0)
            ->where(function (Builder $query) {
                $query->whereNull('catalog.id')
                    ->orWhere('catalog.is_visible', true);
            })
            ->select([
                'products.*',
                'catalog.description as catalog_description',
                'catalog.is_featured as catalog_is_featured',
                'catalog.sort_order as catalog_sort_order',
            ])
            ->with('unit:id,name,abbreviation');
    }
}
