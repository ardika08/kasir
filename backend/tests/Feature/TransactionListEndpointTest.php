<?php

namespace Tests\Feature;

use App\Models\Payment;
use App\Models\Store;
use App\Models\Transaction;
use App\Models\TransactionItem;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Str;
use Tests\TestCase;

class TransactionListEndpointTest extends TestCase
{
    use RefreshDatabase;

    private string $storeId;

    protected function setUp(): void
    {
        parent::setUp();

        $this->storeId = (string) Str::uuid();
        $this->authenticate($this->storeId);
    }

    public function test_it_lists_transactions_paginated_newest_first(): void
    {
        $older = $this->createTransaction('2026-10-18 09:00:00', [
            'transaction_number' => 'TRX-OLD-001',
            'customer_name' => 'Bu Sari',
            'cashier_name' => 'Andi',
            'status' => 'completed',
            'total' => 100_000,
        ], [2], ['cash']);

        $newer = $this->createTransaction('2026-10-18 12:00:00', [
            'transaction_number' => 'TRX-NEW-002',
            'customer_name' => 'Pak Budi',
            'cashier_name' => 'Dewi',
            'status' => 'voided',
            'total' => 50_000,
        ], [1], ['qris']);

        // Tidak boleh muncul di daftar.
        $this->createTransaction('2026-10-18 13:00:00', [
            'transaction_number' => 'TRX-SAMPLE-003',
            'is_sample' => true,
        ], [5], ['cash']);
        $this->createTransaction('2026-10-18 14:00:00', [
            'transaction_number' => 'TRX-OTHER-004',
            'store_id' => (string) Str::uuid(),
        ], [3], ['cash']);
        $deleted = $this->createTransaction('2026-10-18 15:00:00', [
            'transaction_number' => 'TRX-DELETED-005',
        ], [1], ['cash']);
        $deleted->delete();

        $firstPage = $this->getJson($this->url(['page' => 1, 'per_page' => 1]));

        $firstPage->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $newer->id)
            ->assertJsonPath('data.0.transaction_number', 'TRX-NEW-002')
            ->assertJsonPath('data.0.customer_name', 'Pak Budi')
            ->assertJsonPath('data.0.cashier_name', 'Dewi')
            ->assertJsonPath('data.0.status', 'voided')
            ->assertJsonPath('data.0.item_count', 1)
            ->assertJsonPath('data.0.payment_methods.0', 'qris')
            ->assertJsonPath('meta.current_page', 1)
            ->assertJsonPath('meta.per_page', 1)
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('meta.last_page', 2)
            ->assertJsonPath('meta.from', 1)
            ->assertJsonPath('meta.to', 1);

        $secondPage = $this->getJson($this->url(['page' => 2, 'per_page' => 1]));

        $secondPage->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $older->id)
            ->assertJsonPath('data.0.item_count', 2)
            ->assertJsonPath('data.0.payment_methods.0', 'cash')
            ->assertJsonPath('meta.current_page', 2)
            ->assertJsonPath('meta.from', 2)
            ->assertJsonPath('meta.to', 2);
    }

    public function test_it_returns_all_transactions_within_per_page_limit(): void
    {
        $this->createTransaction('2026-10-18 09:00:00', ['total' => 10_000], [1], ['cash']);
        $this->createTransaction('2026-10-18 10:00:00', ['total' => 20_000], [2], ['transfer', 'card']);

        $response = $this->getJson($this->url(['per_page' => 10]));

        $response->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('meta.last_page', 1)
            ->assertJsonPath('data.0.item_count', 2);
    }

    public function test_it_excludes_transactions_from_other_stores_and_samples(): void
    {
        $this->createTransaction('2026-10-18 09:00:00', ['transaction_number' => 'REAL'], [1], ['cash']);
        $this->createTransaction('2026-10-18 10:00:00', ['transaction_number' => 'SAMPLE', 'is_sample' => true], [1], ['cash']);
        $this->createTransaction('2026-10-18 11:00:00', [
            'transaction_number' => 'OTHER',
            'store_id' => (string) Str::uuid(),
        ], [1], ['cash']);

        $response = $this->getJson($this->url());

        $response->assertOk()->assertJsonCount(1, 'data');
        $this->assertSame('REAL', $response->json('data.0.transaction_number'));
    }

    public function test_it_validates_list_parameters(): void
    {
        $this->getJson('/api/transactions')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['store_id']);

        $this->getJson('/api/transactions?store_id=bukan-uuid')
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['store_id']);

        $this->getJson($this->url(['per_page' => 101]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['per_page']);

        $this->getJson($this->url(['page' => 0]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['page']);
    }

    public function test_it_searches_by_number_or_customer_and_ignores_cashier(): void
    {
        $this->createTransaction('2026-10-17 09:00:00', [
            'transaction_number' => 'TRX-SARI-001',
            'customer_name' => 'Bu Sari',
            'cashier_name' => 'Dewi',
        ], [1], ['cash']);
        $this->createTransaction('2026-10-18 09:00:00', [
            'transaction_number' => 'TRX-BUDI-002',
            'customer_name' => 'Pak Budi',
            'cashier_name' => 'Andi',
        ], [1], ['qris']);

        $this->getJson($this->url(['q' => 'sari']))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.customer_name', 'Bu Sari');

        $this->getJson($this->url(['q' => 'budi']))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.customer_name', 'Pak Budi');

        $this->getJson($this->url(['q' => 'TRX-BUDI']))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.transaction_number', 'TRX-BUDI-002');

        // Nama kasir tidak lagi menjadi kata kunci pencarian riwayat.
        $this->getJson($this->url(['q' => 'andi']))
            ->assertOk()
            ->assertJsonCount(0, 'data');
    }

    public function test_it_searches_umum_for_transactions_without_customer_name(): void
    {
        $this->createTransaction('2026-10-17 09:00:00', [
            'transaction_number' => 'TRX-NULL-001',
            'customer_name' => null,
        ], [1], ['cash']);
        $this->createTransaction('2026-10-18 09:00:00', [
            'transaction_number' => 'TRX-EMPTY-002',
            'customer_name' => '   ',
        ], [1], ['cash']);
        $this->createTransaction('2026-10-19 09:00:00', [
            'transaction_number' => 'TRX-NAMED-003',
            'customer_name' => 'Bu Sari',
        ], [1], ['cash']);

        foreach (['umum', 'Umum', 'UMUM'] as $keyword) {
            $response = $this->getJson($this->url(['q' => $keyword]));

            $response->assertOk()
                ->assertJsonCount(2, 'data')
                ->assertJsonPath('data.0.transaction_number', 'TRX-EMPTY-002')
                ->assertJsonPath('data.1.transaction_number', 'TRX-NULL-001');
        }
    }

    public function test_it_filters_by_inclusive_date_range(): void
    {
        $this->createTransaction('2026-10-17 09:00:00', ['transaction_number' => 'DAY-17'], [1], ['cash']);
        $this->createTransaction('2026-10-18 09:00:00', ['transaction_number' => 'DAY-18'], [1], ['cash']);
        $this->createTransaction('2026-10-19 23:30:00', ['transaction_number' => 'DAY-19'], [1], ['cash']);

        $this->getJson($this->url([
            'from' => '2026-10-18',
            'to' => '2026-10-19',
        ]))
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.transaction_number', 'DAY-19')
            ->assertJsonPath('data.1.transaction_number', 'DAY-18');
    }

    public function test_it_combines_search_and_period_filter(): void
    {
        $this->createTransaction('2026-10-17 09:00:00', [
            'transaction_number' => 'TRX-001',
            'customer_name' => 'Bu Sari',
        ], [1], ['cash']);
        $this->createTransaction('2026-10-18 09:00:00', [
            'transaction_number' => 'TRX-002',
            'customer_name' => 'Bu Sari',
        ], [1], ['cash']);
        $this->createTransaction('2026-10-18 10:00:00', [
            'transaction_number' => 'TRX-003',
            'customer_name' => 'Pak Budi',
        ], [1], ['cash']);

        $this->getJson($this->url([
            'q' => 'sari',
            'from' => '2026-10-18',
            'to' => '2026-10-18',
        ]))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.transaction_number', 'TRX-002');
    }

    public function test_it_returns_only_real_transactions_by_default_and_can_show_samples_separately(): void
    {
        $this->createTransaction('2026-10-18 09:00:00', [
            'transaction_number' => 'REAL-001',
            'is_sample' => false,
        ], [1], ['cash']);
        $this->createTransaction('2026-10-18 10:00:00', [
            'transaction_number' => 'SAMPLE-001',
            'is_sample' => true,
        ], [2], ['cash']);

        $this->getJson($this->url())
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.transaction_number', 'REAL-001')
            ->assertJsonPath('meta.data_mode', 'real');

        $this->getJson($this->url(['data_mode' => 'sample']))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.transaction_number', 'SAMPLE-001')
            ->assertJsonPath('data.0.is_sample', true)
            ->assertJsonPath('meta.data_mode', 'sample');

        $this->getJson($this->url(['data_mode' => 'all']))
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.data_mode', 'all');
    }

    public function test_it_filters_by_status_and_returns_status_counts_and_summary(): void
    {
        $this->createTransaction('2026-10-18 09:00:00', [
            'transaction_number' => 'DONE-1',
            'status' => 'completed',
            'total' => 100_000,
        ], [1], ['cash']);
        $this->createTransaction('2026-10-18 10:00:00', [
            'transaction_number' => 'OPEN-1',
            'status' => 'open',
            'total' => 40_000,
        ], [1], []);
        $this->createTransaction('2026-10-18 11:00:00', [
            'transaction_number' => 'VOID-1',
            'status' => 'voided',
            'total' => 25_000,
        ], [1], ['cash']);

        $all = $this->getJson($this->url());

        $all->assertOk()
            ->assertJsonCount(3, 'data')
            ->assertJsonPath('meta.total', 3)
            ->assertJsonPath('meta.status_counts.all', 3)
            ->assertJsonPath('meta.status_counts.completed', 1)
            ->assertJsonPath('meta.status_counts.open', 1)
            ->assertJsonPath('meta.status_counts.voided', 1)
            ->assertJsonPath('meta.summary.total', 3)
            ->assertJsonPath('meta.summary.completed_revenue', 100_000)
            ->assertJsonPath('meta.summary.open_count', 1)
            ->assertJsonPath('meta.summary.voided_total', 25_000);

        $this->getJson($this->url(['status' => 'completed']))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.transaction_number', 'DONE-1')
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('meta.status_counts.all', 3);

        $this->getJson($this->url(['status' => 'voided']))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.transaction_number', 'VOID-1');

        $this->getJson($this->url(['status' => 'batal']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['status']);
    }

    public function test_summary_follows_status_filter_while_status_counts_stay_scoped_to_search_and_period(): void
    {
        $this->createTransaction('2026-10-18 09:00:00', [
            'transaction_number' => 'DONE-1',
            'status' => 'completed',
            'total' => 100_000,
        ], [1], ['cash']);
        $this->createTransaction('2026-10-18 10:00:00', [
            'transaction_number' => 'DONE-2',
            'status' => 'completed',
            'total' => 40_000,
        ], [1], ['qris']);
        $this->createTransaction('2026-10-18 11:00:00', [
            'transaction_number' => 'VOID-1',
            'status' => 'voided',
            'total' => 25_000,
        ], [1], ['cash']);

        $this->getJson($this->url(['status' => 'voided']))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.transaction_number', 'VOID-1')
            ->assertJsonPath('meta.total', 1)
            ->assertJsonPath('meta.status_counts.all', 3)
            ->assertJsonPath('meta.status_counts.completed', 2)
            ->assertJsonPath('meta.status_counts.voided', 1)
            ->assertJsonPath('meta.summary.total', 1)
            ->assertJsonPath('meta.summary.completed_count', 0)
            ->assertJsonPath('meta.summary.completed_revenue', 0)
            ->assertJsonPath('meta.summary.voided_count', 1)
            ->assertJsonPath('meta.summary.voided_total', 25_000);

        $this->getJson($this->url(['status' => 'completed']))
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('meta.summary.total', 2)
            ->assertJsonPath('meta.summary.completed_count', 2)
            ->assertJsonPath('meta.summary.completed_revenue', 140_000)
            ->assertJsonPath('meta.summary.voided_count', 0)
            ->assertJsonPath('meta.summary.voided_total', 0);

        $this->getJson($this->url(['status' => 'voided', 'q' => 'DONE']))
            ->assertOk()
            ->assertJsonCount(0, 'data')
            ->assertJsonPath('meta.status_counts.all', 2)
            ->assertJsonPath('meta.summary.total', 0)
            ->assertJsonPath('meta.summary.voided_total', 0);
    }

    public function test_it_returns_product_count_and_quantities_per_unit_separately_from_qty_sum(): void
    {
        $transaction = $this->createTransaction('2026-10-18 09:00:00', [
            'transaction_number' => 'KG-1',
        ], [], ['cash']);

        TransactionItem::factory()->create([
            'transaction_id' => $transaction->id,
            'product_name' => 'Gula Pasir',
            'unit_name' => 'kg',
            'qty' => 0.5,
        ]);
        TransactionItem::factory()->create([
            'transaction_id' => $transaction->id,
            'product_name' => 'Teh Botol',
            'unit_name' => 'pcs',
            'qty' => 2,
        ]);
        TransactionItem::factory()->create([
            'transaction_id' => $transaction->id,
            'product_name' => 'Beras',
            'unit_name' => 'kg',
            'qty' => 1.25,
        ]);

        $this->getJson($this->url())
            ->assertOk()
            ->assertJsonPath('data.0.item_count', 3.75)
            ->assertJsonPath('data.0.product_count', 3)
            ->assertJsonPath('data.0.quantities', [
                ['unit' => 'kg', 'qty' => 1.75],
                ['unit' => 'pcs', 'qty' => 2],
            ]);
    }

    public function test_status_counts_and_summary_follow_search_and_period_filters(): void
    {
        $this->createTransaction('2026-10-17 09:00:00', [
            'transaction_number' => 'OLD-1',
            'customer_name' => 'Bu Sari',
            'status' => 'completed',
            'total' => 70_000,
        ], [1], ['cash']);
        $this->createTransaction('2026-10-18 09:00:00', [
            'transaction_number' => 'NEW-1',
            'customer_name' => 'Bu Sari',
            'status' => 'completed',
            'total' => 30_000,
        ], [1], ['cash']);
        $this->createTransaction('2026-10-18 10:00:00', [
            'transaction_number' => 'NEW-2',
            'customer_name' => 'Pak Budi',
            'status' => 'completed',
            'total' => 55_000,
        ], [1], ['cash']);

        $this->getJson($this->url([
            'q' => 'sari',
            'from' => '2026-10-18',
            'to' => '2026-10-18',
        ]))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('meta.status_counts.all', 1)
            ->assertJsonPath('meta.summary.completed_revenue', 30_000);
    }

    public function test_date_only_filter_uses_store_timezone_boundaries(): void
    {
        Store::factory()->create([
            'id' => $this->storeId,
            'timezone' => 'Asia/Jakarta',
        ]);

        // 18:30 UTC = 19 Oktober 01:30 WIB.
        $this->createTransaction('2026-10-18 18:30:00', [
            'transaction_number' => 'WIB-LATE',
        ], [1], ['cash']);
        // 16:30 UTC = 18 Oktober 23:30 WIB.
        $this->createTransaction('2026-10-18 16:30:00', [
            'transaction_number' => 'WIB-EVENING',
        ], [1], ['cash']);

        $this->getJson($this->url(['from' => '2026-10-18', 'to' => '2026-10-18']))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.transaction_number', 'WIB-EVENING');

        $this->getJson($this->url(['from' => '2026-10-19', 'to' => '2026-10-19']))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.transaction_number', 'WIB-LATE');
    }

    public function test_datetime_range_filter_uses_exact_instants(): void
    {
        $this->createTransaction('2026-10-18 17:30:00', ['transaction_number' => 'INSTANT-IN'], [1], ['cash']);
        $this->createTransaction('2026-10-18 19:30:00', ['transaction_number' => 'INSTANT-OUT'], [1], ['cash']);

        $this->getJson($this->url([
            'from' => '2026-10-18T17:00:00.000Z',
            'to' => '2026-10-18T18:00:00.000Z',
        ]))
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.transaction_number', 'INSTANT-IN');
    }

    public function test_it_validates_search_and_period_parameters(): void
    {
        $this->getJson($this->url(['q' => str_repeat('a', 101)]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['q']);

        $this->getJson($this->url(['data_mode' => 'campur']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['data_mode']);

        $this->getJson($this->url(['from' => 'bukan-tanggal']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['from']);

        $this->getJson($this->url(['from' => '2026-10-19', 'to' => '2026-10-18']))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['to']);
    }

    /**
     * @param  array<string, mixed>  $overrides
     * @param  array<int, int>  $itemQuantities
     * @param  array<int, string>  $paymentMethods
     */
    private function createTransaction(
        string $occurredAt,
        array $overrides = [],
        array $itemQuantities = [],
        array $paymentMethods = [],
    ): Transaction {
        $transaction = Transaction::factory()->create([
            'store_id' => $this->storeId,
            'occurred_at' => Carbon::parse($occurredAt),
            ...$overrides,
        ]);

        foreach ($itemQuantities as $quantity) {
            TransactionItem::factory()->create([
                'transaction_id' => $transaction->id,
                'qty' => $quantity,
            ]);
        }

        foreach ($paymentMethods as $method) {
            Payment::factory()->create([
                'transaction_id' => $transaction->id,
                'method' => $method,
            ]);
        }

        return $transaction;
    }

    /**
     * @param  array<string, string|int>  $params
     */
    private function url(array $params = []): string
    {
        return '/api/transactions?'.http_build_query([
            'store_id' => $this->storeId,
            ...$params,
        ]);
    }
}
