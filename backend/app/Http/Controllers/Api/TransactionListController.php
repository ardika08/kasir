<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\ListTransactionsRequest;
use App\Http\Resources\TransactionListResource;
use App\Models\Store;
use App\Models\Transaction;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Carbon;

class TransactionListController extends Controller
{
    public function __invoke(ListTransactionsRequest $request): JsonResponse
    {
        $data = $request->validated();
        $storeId = $request->user()->store_id;
        $perPage = (int) ($data['per_page'] ?? 20);
        $keyword = trim((string) ($data['q'] ?? ''));
        $dataMode = $data['data_mode'] ?? 'real';
        $status = $data['status'] ?? null;

        $timezone = Store::query()
            ->whereKey($storeId)
            ->value('timezone') ?: config('app.timezone');

        $base = Transaction::query()
            ->where('store_id', $storeId);

        if ($dataMode === 'real') {
            $base->real();
        } elseif ($dataMode === 'sample') {
            $base->sample();
        }

        if ($keyword !== '') {
            $isUmum = mb_strtolower($keyword) === 'umum';

            $base->where(function ($query) use ($keyword, $isUmum) {
                $query->whereLike('transaction_number', "%{$keyword}%")
                    ->orWhereLike('customer_name', "%{$keyword}%");

                if ($isUmum) {
                    $query->orWhere(function ($inner) {
                        $inner->whereNull('customer_name')
                            ->orWhereRaw("TRIM(COALESCE(customer_name, '')) = ''");
                    });
                }
            });
        }

        if (! empty($data['from'])) {
            $base->where('occurred_at', '>=', $this->parseBoundary($data['from'], $timezone, false));
        }

        if (! empty($data['to'])) {
            $base->where('occurred_at', '<=', $this->parseBoundary($data['to'], $timezone, true));
        }

        $statusCounts = (clone $base)
            ->selectRaw('status, COUNT(*) as aggregate')
            ->groupBy('status')
            ->pluck('aggregate', 'status');

        $statusCountMap = [
            'all' => (int) $statusCounts->sum(),
            'completed' => (int) ($statusCounts['completed'] ?? 0),
            'open' => (int) ($statusCounts['open'] ?? 0),
            'voided' => (int) ($statusCounts['voided'] ?? 0),
        ];

        $completedRevenue = (float) (clone $base)->where('status', 'completed')->sum('total');
        $voidedTotal = (float) (clone $base)->where('status', 'voided')->sum('total');

        $query = (clone $base)
            ->withSum('items', 'qty')
            ->with('payments:id,transaction_id,method');

        if ($status !== null && $status !== '') {
            $query->where('status', $status);
        }

        $paginator = $query
            ->orderByDesc('occurred_at')
            ->orderByDesc('created_at')
            ->paginate($perPage);

        return response()->json([
            'data' => TransactionListResource::collection($paginator->items()),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
                'last_page' => $paginator->lastPage(),
                'from' => $paginator->firstItem(),
                'to' => $paginator->lastItem(),
                'data_mode' => $dataMode,
                'status_counts' => $statusCountMap,
                'summary' => [
                    'total' => $statusCountMap['all'],
                    'completed_revenue' => $completedRevenue,
                    'open_count' => $statusCountMap['open'],
                    'voided_total' => $voidedTotal,
                ],
            ],
        ]);
    }

    /**
     * Tanggal tanpa jam ditafsirkan sebagai hari penuh di zona waktu toko;
     * nilai dengan jam (mis. ISO 8601 dari perangkat) dipakai apa adanya.
     */
    private function parseBoundary(string $value, string $timezone, bool $endOfDay): Carbon
    {
        $trimmed = trim($value);

        if (preg_match('/^\d{4}-\d{2}-\d{2}$/', $trimmed) === 1) {
            $date = Carbon::parse($trimmed, $timezone);
            $date = $endOfDay ? $date->endOfDay() : $date->startOfDay();

            return $date->utc();
        }

        return Carbon::parse($trimmed)->utc();
    }
}
