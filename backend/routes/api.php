<?php

use App\Http\Controllers\Api\CatalogSettingsController;
use App\Http\Controllers\Api\CheckoutController;
use App\Http\Controllers\Api\OpenBillController;
use App\Http\Controllers\Api\OrderDetailController;
use App\Http\Controllers\Api\OrderListController;
use App\Http\Controllers\Api\ProductController;
use App\Http\Controllers\Api\ProductSearchController;
use App\Http\Controllers\Api\PublicCatalogController;
use App\Http\Controllers\Api\PublicOrderController;
use App\Http\Controllers\Api\ReportExportController;
use App\Http\Controllers\Api\ReportSummaryController;
use App\Http\Controllers\Api\ReportTopProductsController;
use App\Http\Controllers\Api\SyncController;
use App\Http\Controllers\Api\StockMovementController;
use App\Http\Controllers\Api\SupplierController;
use App\Http\Controllers\Api\TransactionDetailController;
use App\Http\Controllers\Api\TransactionListController;
use App\Http\Controllers\Api\TransactionReceiptController;
use App\Http\Controllers\Api\UnitController;
use App\Http\Controllers\Api\UpdateOrderStatusController;
use Illuminate\Support\Facades\Route;

Route::get('/products/search', ProductSearchController::class)
    ->name('api.products.search');

Route::get('/catalog/{slug}', PublicCatalogController::class)
    ->name('api.catalog.show');
Route::post('/catalog/{slug}/orders', PublicOrderController::class)
    ->name('api.catalog.orders.store');
Route::patch('/catalog/settings', CatalogSettingsController::class)
    ->name('api.catalog.settings');

Route::get('/orders', OrderListController::class)
    ->name('api.orders.index');
Route::get('/orders/{order}', OrderDetailController::class)
    ->name('api.orders.show');
Route::patch('/orders/{order}/status', UpdateOrderStatusController::class)
    ->name('api.orders.status');

Route::get('/products', [ProductController::class, 'index'])
    ->name('api.products.index');
Route::post('/products', [ProductController::class, 'store'])
    ->name('api.products.store');
Route::get('/products/{product}', [ProductController::class, 'show'])
    ->name('api.products.show');
Route::match(['put', 'patch'], '/products/{product}', [ProductController::class, 'update'])
    ->name('api.products.update');
Route::post('/products/{product}', [ProductController::class, 'update'])
    ->name('api.products.update.post');
Route::delete('/products/{product}', [ProductController::class, 'destroy'])
    ->name('api.products.destroy');

Route::get('/products/{product}/stock-movements', [StockMovementController::class, 'index'])
    ->name('api.products.stock-movements.index');
Route::post('/products/{product}/stock-movements', [StockMovementController::class, 'store'])
    ->name('api.products.stock-movements.store');

Route::get('/units', [UnitController::class, 'index'])
    ->name('api.units.index');
Route::post('/units', [UnitController::class, 'store'])
    ->name('api.units.store');
Route::get('/units/{unit}', [UnitController::class, 'show'])
    ->name('api.units.show');
Route::match(['put', 'patch'], '/units/{unit}', [UnitController::class, 'update'])
    ->name('api.units.update');
Route::delete('/units/{unit}', [UnitController::class, 'destroy'])
    ->name('api.units.destroy');

Route::get('/suppliers', [SupplierController::class, 'index'])
    ->name('api.suppliers.index');
Route::post('/suppliers', [SupplierController::class, 'store'])
    ->name('api.suppliers.store');
Route::get('/suppliers/{supplier}', [SupplierController::class, 'show'])
    ->name('api.suppliers.show');
Route::match(['put', 'patch'], '/suppliers/{supplier}', [SupplierController::class, 'update'])
    ->name('api.suppliers.update');
Route::delete('/suppliers/{supplier}', [SupplierController::class, 'destroy'])
    ->name('api.suppliers.destroy');

Route::post('/transactions', CheckoutController::class)
    ->name('api.transactions.checkout');

Route::get('/transactions', TransactionListController::class)
    ->name('api.transactions.index');

Route::get('/transactions/{transaction}', TransactionDetailController::class)
    ->name('api.transactions.show');

Route::get('/transactions/{transaction}/receipt', TransactionReceiptController::class)
    ->name('api.transactions.receipt');

Route::get('/open-bills', [OpenBillController::class, 'index'])
    ->name('api.open-bills.index');
Route::post('/open-bills', [OpenBillController::class, 'store'])
    ->name('api.open-bills.store');
Route::match(['put', 'patch'], '/open-bills/{openBill}', [OpenBillController::class, 'update'])
    ->name('api.open-bills.update');
Route::delete('/open-bills/{openBill}', [OpenBillController::class, 'destroy'])
    ->name('api.open-bills.destroy');
Route::get('/open-bills/{openBill}', [OpenBillController::class, 'show'])
    ->name('api.open-bills.show');
Route::post('/open-bills/{openBill}/complete', [OpenBillController::class, 'complete'])
    ->name('api.open-bills.complete');

Route::post('/sync/push', [SyncController::class, 'push'])
    ->name('api.sync.push');
Route::get('/sync/pull', [SyncController::class, 'pull'])
    ->name('api.sync.pull');

Route::get('/reports/summary', ReportSummaryController::class)
    ->name('api.reports.summary');

Route::get('/reports/top-products', ReportTopProductsController::class)
    ->name('api.reports.top-products');

Route::get('/reports/export', ReportExportController::class)
    ->name('api.reports.export');
