<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CatalogSettingsController;
use App\Http\Controllers\Api\CategoryController;
use App\Http\Controllers\Api\CheckoutController;
use App\Http\Controllers\Api\DeviceController;
use App\Http\Controllers\Api\EmailVerificationController;
use App\Http\Controllers\Api\ModifierGroupController;
use App\Http\Controllers\Api\OpenBillController;
use App\Http\Controllers\Api\OrderDetailController;
use App\Http\Controllers\Api\PasswordResetController;
use App\Http\Controllers\Api\OrderListController;
use App\Http\Controllers\Api\ProductController;
use App\Http\Controllers\Api\ProductSearchController;
use App\Http\Controllers\Api\PublicCatalogController;
use App\Http\Controllers\Api\PublicOrderController;
use App\Http\Controllers\Api\ReportExportController;
use App\Http\Controllers\Api\ReportSummaryController;
use App\Http\Controllers\Api\ReportTopProductsController;
use App\Http\Controllers\Api\StockMovementController;
use App\Http\Controllers\Api\SupplierController;
use App\Http\Controllers\Api\SyncController;
use App\Http\Controllers\Api\TransactionDetailController;
use App\Http\Controllers\Api\TransactionListController;
use App\Http\Controllers\Api\TransactionReceiptController;
use App\Http\Controllers\Api\UnitController;
use App\Http\Controllers\Api\UpdateOrderStatusController;
use App\Http\Controllers\Api\UserController;
use App\Http\Controllers\Api\VoidTransactionController;
use Illuminate\Support\Facades\Route;

// Publik: katalog pelanggan dan pemesanan. Tidak ada endpoint staf yang publik.
Route::get('/catalog/{slug}', PublicCatalogController::class)
    ->middleware('throttle:public-catalog')
    ->name('api.catalog.show');
Route::post('/catalog/{slug}/orders', PublicOrderController::class)
    ->middleware('throttle:public-orders')
    ->name('api.catalog.orders.store');

Route::post('/auth/login', [AuthController::class, 'login'])
    ->middleware('throttle:login')
    ->name('api.auth.login');
Route::post('/auth/register', [AuthController::class, 'register'])
    ->middleware('throttle:register')
    ->name('api.auth.register');
Route::get('/auth/email/verify/{id}/{hash}', [EmailVerificationController::class, 'verify'])
    ->middleware('throttle:email-verify')
    ->name('api.auth.verify');
Route::post('/auth/forgot-password', [PasswordResetController::class, 'forgot'])
    ->middleware('throttle:forgot-password')
    ->name('api.auth.forgot-password');
Route::post('/auth/reset-password', [PasswordResetController::class, 'reset'])
    ->middleware('throttle:reset-password')
    ->name('api.auth.reset-password');

Route::middleware(['auth:sanctum', 'throttle:api', 'active', 'device', 'store.scope', 'token.renew'])->group(function () {
    Route::get('/auth/me', [AuthController::class, 'me'])->name('api.auth.me');
    Route::post('/auth/logout', [AuthController::class, 'logout'])->name('api.auth.logout');
    Route::post('/auth/password', [AuthController::class, 'changePassword'])
        ->middleware('throttle:password-change')
        ->name('api.auth.password');
    Route::post('/auth/email/resend', [EmailVerificationController::class, 'resend'])
        ->middleware('throttle:email-verify-resend')
        ->name('api.auth.email.resend');

    Route::get('/products/search', ProductSearchController::class)
        ->middleware('role:'.implode(',', ['owner', 'admin', 'cashier', 'warehouse']))
        ->name('api.products.search');

    Route::get('/products', [ProductController::class, 'index'])
        ->middleware('role:'.implode(',', ['owner', 'admin', 'cashier', 'warehouse']))
        ->name('api.products.index');
    Route::get('/products/{product}', [ProductController::class, 'show'])
        ->middleware('role:'.implode(',', ['owner', 'admin', 'cashier', 'warehouse']))
        ->name('api.products.show');

    Route::middleware('role:'.implode(',', ['owner', 'admin', 'warehouse']))->group(function () {
        Route::post('/products', [ProductController::class, 'store'])
            ->name('api.products.store');
        Route::match(['put', 'patch'], '/products/{product}', [ProductController::class, 'update'])
            ->name('api.products.update');
        Route::post('/products/{product}', [ProductController::class, 'update'])
            ->name('api.products.update.post');
        Route::delete('/products/{product}', [ProductController::class, 'destroy'])
            ->name('api.products.destroy');
        Route::post('/products/{product}/photo', [ProductController::class, 'uploadPhoto'])
            ->name('api.products.photo.store');
        Route::delete('/products/{product}/photo', [ProductController::class, 'destroyPhoto'])
            ->name('api.products.photo.destroy');

        Route::get('/products/{product}/stock-movements', [StockMovementController::class, 'index'])
            ->name('api.products.stock-movements.index');
        Route::post('/products/{product}/stock-movements', [StockMovementController::class, 'store'])
            ->name('api.products.stock-movements.store');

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

        Route::post('/categories', [CategoryController::class, 'store'])
            ->name('api.categories.store');
        Route::match(['put', 'patch'], '/categories/{category}', [CategoryController::class, 'update'])
            ->name('api.categories.update');
        Route::post('/categories/{category}/move', [CategoryController::class, 'move'])
            ->name('api.categories.move');
        Route::delete('/categories/{category}', [CategoryController::class, 'destroy'])
            ->name('api.categories.destroy');

        Route::post('/modifier-groups', [ModifierGroupController::class, 'store'])
            ->name('api.modifier-groups.store');
        Route::match(['put', 'patch'], '/modifier-groups/{group}', [ModifierGroupController::class, 'update'])
            ->name('api.modifier-groups.update');
        Route::delete('/modifier-groups/{group}', [ModifierGroupController::class, 'destroy'])
            ->name('api.modifier-groups.destroy');

        Route::post('/units', [UnitController::class, 'store'])->name('api.units.store');
        Route::match(['put', 'patch'], '/units/{unit}', [UnitController::class, 'update'])
            ->name('api.units.update');
        Route::delete('/units/{unit}', [UnitController::class, 'destroy'])
            ->name('api.units.destroy');
    });

    Route::get('/categories', [CategoryController::class, 'index'])
        ->middleware('role:'.implode(',', ['owner', 'admin', 'cashier', 'warehouse']))
        ->name('api.categories.index');
    Route::get('/categories/{category}', [CategoryController::class, 'show'])
        ->middleware('role:'.implode(',', ['owner', 'admin', 'cashier', 'warehouse']))
        ->name('api.categories.show');

    // Grup pilihan (topping) dibaca semua peran: kasir butuh untuk transaksi.
    Route::get('/modifier-groups', [ModifierGroupController::class, 'index'])
        ->middleware('role:'.implode(',', ['owner', 'admin', 'cashier', 'warehouse']))
        ->name('api.modifier-groups.index');
    // Kasir boleh menandai opsi "Habis" saat jualan.
    Route::patch('/modifier-options/{option}/availability', [ModifierGroupController::class, 'availability'])
        ->middleware('role:'.implode(',', ['owner', 'admin', 'cashier', 'warehouse']))
        ->name('api.modifier-options.availability');

    Route::get('/units', [UnitController::class, 'index'])
        ->middleware('role:'.implode(',', ['owner', 'admin', 'cashier', 'warehouse']))
        ->name('api.units.index');
    Route::get('/units/{unit}', [UnitController::class, 'show'])
        ->middleware('role:'.implode(',', ['owner', 'admin', 'cashier', 'warehouse']))
        ->name('api.units.show');

    Route::middleware('role:'.implode(',', ['owner', 'admin', 'cashier']))->group(function () {
        Route::get('/orders', OrderListController::class)->name('api.orders.index');
        Route::get('/orders/{order}', OrderDetailController::class)->name('api.orders.show');
        Route::patch('/orders/{order}/status', UpdateOrderStatusController::class)
            ->name('api.orders.status');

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
    });

    Route::middleware('role:'.implode(',', ['owner', 'admin']))->group(function () {
        Route::post('/transactions/{transaction}/void', VoidTransactionController::class)
            ->name('api.transactions.void');

        Route::get('/reports/summary', ReportSummaryController::class)
            ->name('api.reports.summary');
        Route::get('/reports/top-products', ReportTopProductsController::class)
            ->name('api.reports.top-products');
        Route::get('/reports/export', ReportExportController::class)
            ->name('api.reports.export');
    });

    // Push/pull memeriksa izin per jenis data di SyncService.
    Route::post('/sync/push', [SyncController::class, 'push'])->name('api.sync.push');
    Route::get('/sync/pull', [SyncController::class, 'pull'])->name('api.sync.pull');

    Route::patch('/catalog/settings', CatalogSettingsController::class)
        ->middleware('role:owner')
        ->name('api.catalog.settings');

    Route::middleware('role:owner')->prefix('users')->group(function () {
        Route::get('/', [UserController::class, 'index'])->name('api.users.index');
        Route::post('/', [UserController::class, 'store'])->name('api.users.store');
        Route::patch('/{user}', [UserController::class, 'update'])->name('api.users.update');
        Route::post('/{user}/deactivate', [UserController::class, 'deactivate'])
            ->name('api.users.deactivate');
        Route::post('/{user}/activate', [UserController::class, 'activate'])
            ->name('api.users.activate');
        Route::post('/{user}/reset-password', [UserController::class, 'resetPassword'])
            ->name('api.users.reset-password');
    });

    Route::middleware('role:owner')->prefix('devices')->group(function () {
        Route::get('/', [DeviceController::class, 'index'])->name('api.devices.index');
        Route::patch('/{device}', [DeviceController::class, 'update'])->name('api.devices.update');
        Route::post('/{device}/deactivate', [DeviceController::class, 'deactivate'])
            ->name('api.devices.deactivate');
        Route::post('/{device}/activate', [DeviceController::class, 'activate'])
            ->name('api.devices.activate');
        Route::delete('/{device}', [DeviceController::class, 'destroy'])->name('api.devices.destroy');
    });
});
