<?php

namespace Tests\Feature;

use App\Models\Device;
use App\Models\Product;
use App\Models\Store;
use App\Models\Unit;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;
use Tests\TestCase;

class StoreIsolationTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @return array<string, mixed>
     */
    private function seedDemoStore(): array
    {
        $store = Store::factory()->create([
            'name' => 'Warung Sinar Jaya',
            'catalog_slug' => 'warung-sinar-jaya',
        ]);
        $unit = Unit::query()->where('store_id', $store->id)->where('abbreviation', 'pcs')->firstOrFail();
        $owner = User::factory()->create([
            'store_id' => $store->id,
            'name' => 'Owner Demo',
            'email' => 'owner@demo.test',
            'role' => User::ROLE_OWNER,
            'status' => User::STATUS_ACTIVE,
        ]);
        $employee = User::factory()->create([
            'store_id' => $store->id,
            'name' => 'Kasir Demo',
            'email' => 'kasir@demo.test',
            'role' => User::ROLE_CASHIER,
            'status' => User::STATUS_ACTIVE,
        ]);
        $device = Device::query()->create([
            'store_id' => $store->id,
            'client_id' => 'demo-client',
            'name' => 'Komputer Demo',
            'type' => Device::TYPE_DESKTOP,
            'status' => Device::STATUS_ACTIVE,
            'user_id' => $owner->id,
        ]);
        $product = Product::factory()->create([
            'store_id' => $store->id,
            'name' => 'Kopi Demo',
            'price' => 18_000,
            'stock' => 20,
            'unit_id' => $unit->id,
            'is_active' => true,
        ]);
        $token = $owner->createToken('owner-demo')->plainTextToken;
        $this->app['auth']->forgetGuards();

        $trxId = $this->withToken($token)->postJson('/api/transactions', [
            'items' => [['product_id' => $product->id, 'qty' => 1]],
            'payments' => [['method' => 'cash', 'amount' => 18_000, 'tendered_amount' => 20_000]],
        ])->assertCreated()->json('data.id');

        $orderId = $this->postJson('/api/catalog/warung-sinar-jaya/orders', [
            'buyer_name' => 'Pembeli Demo',
            'buyer_phone' => '08123456789',
            'items' => [['product_id' => $product->id, 'qty' => 1]],
        ])->assertCreated()->json('data.id');

        $this->postJson('/api/catalog/warung-sinar-jaya/orders', [
            'buyer_name' => 'Pembeli Demo Dua',
            'buyer_phone' => '08123456780',
            'items' => [['product_id' => $product->id, 'qty' => 1]],
        ])->assertCreated();

        $this->app['auth']->forgetGuards();

        return compact('store', 'owner', 'employee', 'device', 'product', 'token', 'trxId', 'orderId', 'unit');
    }

    /**
     * @return array<string, mixed>
     */
    private function registerNewStore(): array
    {
        $response = $this->postJson('/api/auth/register', [
            'name' => 'Pemilik Baru',
            'store_name' => 'Toko Baru',
            'email' => 'baru@example.com',
            'password' => 'rahasia123',
            'password_confirmation' => 'rahasia123',
            'website' => '',
            'device_name' => 'HP Baru',
            'device_id' => 'new-client',
            'device_type' => 'phone',
        ])->assertCreated();

        $this->app['auth']->forgetGuards();

        $data = $response->json('data');

        return [
            'storeId' => $data['store']['id'],
            'slug' => $data['store']['catalog_slug'],
            'userId' => $data['user']['id'],
            'token' => $data['token'],
            'device' => Device::query()->where('store_id', $data['store']['id'])->sole(),
        ];
    }

    public function test_new_store_cannot_see_or_touch_demo_store_data_in_any_direction(): void
    {
        Notification::fake();
        $demo = $this->seedDemoStore();
        $new = $this->registerNewStore();
        $token = $new['token'];
        // Laporan memakai tanggal lokal toko (Asia/Jakarta), bukan tanggal UTC.
        $today = now('Asia/Jakarta')->toDateString();

        // Produk
        $this->withToken($token)->getJson('/api/products')
            ->assertOk()
            ->assertJsonPath('meta.total', 0)
            ->assertJsonCount(0, 'data');
        $this->withToken($token)->getJson('/api/products/'.$demo['product']->id)->assertNotFound();
        $this->withToken($token)->postJson('/api/products', [
            'store_id' => $demo['store']->id,
            'name' => 'Selundupan',
            'price' => 1_000,
            'unit_id' => $demo['unit']->id,
        ])->assertNotFound();
        $this->withToken($token)->postJson('/api/products', [
            'name' => 'Produk Baru',
            'price' => 10_000,
            'stock' => 10,
        ])->assertCreated();
        $newProduct = Product::query()->where('store_id', $new['storeId'])->sole();
        $this->assertSame('Produk Baru', $newProduct->name);
        $this->assertNotSame($demo['product']->id, $newProduct->id);
        $this->withToken($token)->putJson('/api/products/'.$demo['product']->id, [
            'name' => 'Diubah',
            'price' => 1,
        ])->assertNotFound();
        $this->withToken($token)->deleteJson('/api/products/'.$demo['product']->id)->assertNotFound();
        $this->assertSame('Kopi Demo', $demo['product']->fresh()->name);

        // Transaksi: daftar kosong, detail/void toko lain 404, transaksi sendiri tercatat terpisah.
        $this->withToken($token)->getJson('/api/transactions')
            ->assertOk()
            ->assertJsonPath('meta.total', 0)
            ->assertJsonCount(0, 'data');
        $this->withToken($token)->getJson('/api/transactions/'.$demo['trxId'])->assertNotFound();
        $this->withToken($token)->getJson('/api/transactions/'.$demo['trxId'].'/receipt')->assertNotFound();
        $this->withToken($token)->postJson('/api/transactions/'.$demo['trxId'].'/void', [
            'reason' => 'Coba void toko lain',
        ])->assertNotFound();
        $this->withToken($token)->postJson('/api/transactions', [
            'store_id' => $demo['store']->id,
            'items' => [['product_id' => $newProduct->id, 'qty' => 1]],
            'payments' => [['method' => 'cash', 'amount' => 10_000, 'tendered_amount' => 10_000]],
        ])->assertNotFound();
        $this->withToken($token)->postJson('/api/transactions', [
            'items' => [['product_id' => $newProduct->id, 'qty' => 1]],
            'payments' => [['method' => 'cash', 'amount' => 10_000, 'tendered_amount' => 10_000]],
        ])->assertCreated();
        $this->assertSame(1, \App\Models\Transaction::query()->where('store_id', $new['storeId'])->count());
        $this->assertSame(1, \App\Models\Transaction::query()->where('store_id', $demo['store']->id)->count());

        // Pengguna
        $this->withToken($token)->getJson('/api/users')
            ->assertOk()
            ->assertJsonPath('meta.count', 1)
            ->assertJsonPath('data.0.id', $new['userId']);
        $this->withToken($token)->patchJson('/api/users/'.$demo['employee']->id, ['name' => 'Diubah'])
            ->assertNotFound();
        $this->withToken($token)->postJson('/api/users/'.$demo['employee']->id.'/deactivate')->assertNotFound();
        $this->withToken($token)->postJson('/api/users', [
            'name' => 'Selundupan',
            'email' => 'selundupan@example.com',
            'role' => 'cashier',
            'password' => 'rahasia123',
        ])->assertCreated();
        $this->assertSame($new['storeId'], User::query()->where('email', 'selundupan@example.com')->sole()->store_id);
        $this->assertSame(User::STATUS_ACTIVE, $demo['employee']->fresh()->status);

        // Perangkat
        $devices = $this->withToken($token)->getJson('/api/devices')
            ->assertOk()
            ->assertJsonPath('meta.count', 1)
            ->assertJsonPath('data.0.id', $new['device']->id);
        $this->assertNotSame($demo['device']->id, $devices->json('data.0.id'));
        $this->withToken($token)->patchJson('/api/devices/'.$demo['device']->id, ['name' => 'Diubah'])
            ->assertNotFound();
        $this->withToken($token)->postJson('/api/devices/'.$demo['device']->id.'/deactivate')->assertNotFound();
        $this->withToken($token)->deleteJson('/api/devices/'.$demo['device']->id)->assertNotFound();
        $this->assertSame('Komputer Demo', $demo['device']->fresh()->name);
        $this->assertSame(Device::STATUS_ACTIVE, $demo['device']->fresh()->status);

        // Laporan
        $this->withToken($token)->getJson('/api/reports/summary?from='.$today.'&to='.$today)
            ->assertOk()
            ->assertJsonPath('data.summary.transactions_count', 1)
            ->assertJsonPath('meta.store_id', $new['storeId']);
        $this->withToken($token)->getJson('/api/reports/summary?from='.$today.'&to='.$today.'&store_id='.$demo['store']->id)
            ->assertNotFound();
        $this->withToken($token)->getJson('/api/reports/top-products?from='.$today.'&to='.$today.'&store_id='.$demo['store']->id)
            ->assertNotFound();
        $this->withToken($token)->getJson('/api/reports/summary?from='.$today.'&to='.$today)
            ->assertJsonPath('data.summary.total', 10_000);
        $this->assertSame(1, \App\Models\Transaction::query()->where('store_id', $new['storeId'])->count());

        // Pesanan
        $orders = $this->withToken($token)->getJson('/api/orders')
            ->assertOk()
            ->assertJsonPath('meta.total', 0)
            ->assertJsonCount(0, 'data');
        $this->assertNotNull($orders);
        $this->withToken($token)->getJson('/api/orders/'.$demo['orderId'])->assertNotFound();
        $this->withToken($token)->patchJson('/api/orders/'.$demo['orderId'].'/status', ['status' => 'processing'])
            ->assertNotFound();
        $this->assertSame('new', \App\Models\Order::query()->whereKey($demo['orderId'])->sole()->status);

        // Katalog publik: produk toko lain tidak dapat dipesan lewat slug toko baru.
        $this->postJson('/api/catalog/'.$new['slug'].'/orders', [
            'buyer_name' => 'Pembeli',
            'buyer_phone' => '08123456789',
            'items' => [['product_id' => $demo['product']->id, 'qty' => 1]],
        ])->assertUnprocessable();
        $newOrder = $this->postJson('/api/catalog/'.$new['slug'].'/orders', [
            'buyer_name' => 'Pembeli Baru',
            'buyer_phone' => '08123456789',
            'items' => [['product_id' => $newProduct->id, 'qty' => 1]],
        ])->assertCreated();
        $this->withToken($token)->getJson('/api/orders/'.$newOrder->json('data.id'))->assertOk();
        $this->withToken($token)->getJson('/api/orders')
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $newOrder->json('data.id'));
        $this->withToken($token)->getJson('/api/orders/'.$demo['orderId'])->assertNotFound();

        // Sync push/pull toko lain ditolak / kosong.
        $this->withToken($token)->getJson('/api/sync/pull?store_id='.$demo['store']->id)->assertNotFound();
        $this->withToken($token)->postJson('/api/sync/push', [
            'store_id' => $demo['store']->id,
            'transactions' => [],
        ])->assertNotFound();

        // Unit toko lain tidak bisa diubah/dihapus.
        $this->withToken($token)->patchJson('/api/units/'.$demo['unit']->id, [
            'name' => 'Diubah',
            'abbreviation' => 'xx',
        ])->assertNotFound();
        $this->withToken($token)->deleteJson('/api/units/'.$demo['unit']->id)->assertNotFound();

        // Data demo tetap utuh.
        $this->assertSame(1, \App\Models\Transaction::query()->where('store_id', $demo['store']->id)->count());
        $this->assertSame(2, \App\Models\Order::query()->where('store_id', $demo['store']->id)->count());
        $this->assertSame(2, User::query()->where('store_id', $demo['store']->id)->count());
        $this->assertSame(1, Product::query()->where('store_id', $demo['store']->id)->count());
    }

    public function test_demo_store_cannot_see_or_touch_new_store_data_in_any_direction(): void
    {
        Notification::fake();
        $demo = $this->seedDemoStore();
        $new = $this->registerNewStore();
        $tokenDemo = $demo['token'];
        // Laporan memakai tanggal lokal toko (Asia/Jakarta), bukan tanggal UTC.
        $today = now('Asia/Jakarta')->toDateString();

        // Siapkan data di toko baru.
        $created = $this->withToken($new['token'])->postJson('/api/products', [
            'name' => 'Produk Rahasia Baru',
            'price' => 25_000,
            'stock' => 5,
        ])->assertCreated();
        $newProductId = $created->json('data.id');
        $newTrxId = $this->withToken($new['token'])->postJson('/api/transactions', [
            'items' => [['product_id' => $newProductId, 'qty' => 2]],
            'payments' => [['method' => 'cash', 'amount' => 50_000, 'tendered_amount' => 50_000]],
        ])->assertCreated()->json('data.id');
        $newEmployeeId = $this->withToken($new['token'])->postJson('/api/users', [
            'name' => 'Karyawan Baru',
            'email' => 'karyawan.baru@example.com',
            'role' => 'cashier',
            'password' => 'rahasia123',
        ])->assertCreated()->json('data.id');
        $this->withToken($new['token'])->patchJson('/api/catalog/settings', [
            'is_active' => true,
        ])->assertOk();
        $newOrderId = $this->postJson('/api/catalog/'.$new['slug'].'/orders', [
            'buyer_name' => 'Pembeli Baru',
            'buyer_phone' => '08123456789',
            'items' => [['product_id' => $newProductId, 'qty' => 1]],
        ])->assertCreated()->json('data.id');
        $this->app['auth']->forgetGuards();

        // Produk demo tidak berubah, produk baru tidak terlihat.
        $this->withToken($tokenDemo)->getJson('/api/products')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $demo['product']->id);
        $this->withToken($tokenDemo)->getJson('/api/products/'.$newProductId)->assertNotFound();
        $this->withToken($tokenDemo)->putJson('/api/products/'.$newProductId, [
            'name' => 'Bajak',
            'price' => 1,
        ])->assertNotFound();
        $this->withToken($tokenDemo)->deleteJson('/api/products/'.$newProductId)->assertNotFound();
        $this->assertSame('Produk Rahasia Baru', Product::query()->whereKey($newProductId)->sole()->name);

        // Transaksi
        $this->withToken($tokenDemo)->getJson('/api/transactions')
            ->assertOk()
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('data.0.id', $demo['trxId']);
        $this->withToken($tokenDemo)->getJson('/api/transactions/'.$newTrxId)->assertNotFound();
        $this->withToken($tokenDemo)->postJson('/api/transactions/'.$newTrxId.'/void', ['reason' => 'Bajak'])
            ->assertNotFound();
        $this->assertSame('completed', \App\Models\Transaction::query()->whereKey($newTrxId)->sole()->status);

        // Pengguna
        $this->withToken($tokenDemo)->getJson('/api/users')
            ->assertOk()
            ->assertJsonPath('meta.count', 2);
        $this->assertNotContains(
            $newEmployeeId,
            collect($this->withToken($tokenDemo)->getJson('/api/users')->json('data'))->pluck('id')->all(),
        );
        $this->withToken($tokenDemo)->patchJson('/api/users/'.$new['userId'], ['name' => 'Bajak'])
            ->assertNotFound();
        $this->withToken($tokenDemo)->postJson('/api/users/'.$new['userId'].'/deactivate')->assertNotFound();
        $this->withToken($tokenDemo)->postJson('/api/users/'.$newEmployeeId.'/reset-password', [
            'password' => 'bajak12345',
        ])->assertNotFound();

        // Perangkat
        $devices = $this->withToken($tokenDemo)->getJson('/api/devices')->assertOk();
        $this->assertSame([$demo['device']->id], collect($devices->json('data'))->pluck('id')->all());
        $this->withToken($tokenDemo)->patchJson('/api/devices/'.$new['device']->id, ['name' => 'Bajak'])
            ->assertNotFound();
        $this->withToken($tokenDemo)->postJson('/api/devices/'.$new['device']->id.'/deactivate')->assertNotFound();
        $this->assertSame(Device::STATUS_ACTIVE, $new['device']->fresh()->status);

        // Laporan toko demo tetap hanya transaksi demo.
        $this->withToken($tokenDemo)->getJson('/api/reports/summary?from='.$today.'&to='.$today)
            ->assertOk()
            ->assertJsonPath('data.summary.transactions_count', 1)
            ->assertJsonPath('data.summary.total', 18_000)
            ->assertJsonPath('meta.store_id', $demo['store']->id);
        $this->withToken($tokenDemo)->getJson('/api/reports/summary?from='.$today.'&to='.$today.'&store_id='.$new['storeId'])
            ->assertNotFound();
        $this->withToken($tokenDemo)->getJson('/api/reports/top-products?from='.$today.'&to='.$today.'&store_id='.$new['storeId'])
            ->assertNotFound();
        $this->withToken($tokenDemo)->getJson('/api/reports/summary?from='.$today.'&to='.$today)
            ->assertJsonPath('data.summary.transactions_count', 1);

        // Pesanan
        $orders = $this->withToken($tokenDemo)->getJson('/api/orders')->assertOk();
        $this->assertSame(2, $orders->json('meta.total'));
        $this->assertNotContains($newOrderId, collect($orders->json('data'))->pluck('id')->all());
        $this->withToken($tokenDemo)->getJson('/api/orders/'.$newOrderId)->assertNotFound();
        $this->withToken($tokenDemo)->patchJson('/api/orders/'.$newOrderId.'/status', ['status' => 'cancelled'])
            ->assertNotFound();
        $this->assertSame('new', \App\Models\Order::query()->whereKey($newOrderId)->sole()->status);

        // Katalog publik toko demo tidak menampilkan produk toko baru.
        $catalog = $this->getJson('/api/catalog/warung-sinar-jaya')->assertOk();
        $this->assertSame([$demo['product']->id], collect($catalog->json('data.products'))->pluck('id')->all());
        $this->postJson('/api/catalog/warung-sinar-jaya/orders', [
            'buyer_name' => 'Pembeli',
            'buyer_phone' => '08123456789',
            'items' => [['product_id' => $newProductId, 'qty' => 1]],
        ])->assertUnprocessable();

        // Sync pull demo tidak memuat data toko baru dan menolak store_id toko baru.
        $pull = $this->withToken($tokenDemo)->getJson('/api/sync/pull?store_id='.$demo['store']->id)->assertOk();
        $this->assertSame($demo['store']->id, $pull->json('data.store_id') ?? $demo['store']->id);
        $this->withToken($tokenDemo)->getJson('/api/sync/pull?store_id='.$new['storeId'])->assertNotFound();
        $this->withToken($tokenDemo)->postJson('/api/sync/push', [
            'store_id' => $new['storeId'],
            'transactions' => [],
        ])->assertNotFound();

        // Data toko baru tetap utuh.
        $this->assertSame(3, Product::query()->whereKey($newProductId)->sole()->stock);
        $this->assertSame(1, \App\Models\Transaction::query()->where('store_id', $new['storeId'])->count());
        $this->assertSame(2, User::query()->where('store_id', $new['storeId'])->count());
        $this->assertSame(1, Device::query()->where('store_id', $new['storeId'])->count());
        $this->assertSame(1, \App\Models\Order::query()->where('store_id', $new['storeId'])->count());
    }
}
