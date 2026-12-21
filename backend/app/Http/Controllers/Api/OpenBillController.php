<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\CompleteOpenBillRequest;
use App\Http\Requests\Api\DeleteOpenBillRequest;
use App\Http\Requests\Api\ListOpenBillsRequest;
use App\Http\Requests\Api\ShowOpenBillRequest;
use App\Http\Requests\Api\StoreOpenBillRequest;
use App\Http\Requests\Api\UpdateOpenBillRequest;
use App\Http\Resources\OpenBillResource;
use App\Http\Resources\TransactionResource;
use App\Models\OpenBill;
use App\Services\OpenBill\OpenBillService;
use Illuminate\Http\JsonResponse;

class OpenBillController extends Controller
{
    public function __construct(private readonly OpenBillService $openBills)
    {
    }

    public function index(ListOpenBillsRequest $request): JsonResponse
    {
        $data = $request->validated();
        $storeId = $request->user()->store_id;
        $status = $data['status'] ?? 'open';
        $keyword = trim((string) ($data['q'] ?? ''));

        $query = OpenBill::query()
            ->where('store_id', $storeId)
            ->withSum('items', 'qty');

        if ($status !== 'all') {
            $query->where('status', $status);
        }

        if ($keyword !== '') {
            $query->whereLike('customer_name', "%{$keyword}%");
        }

        $bills = $query
            ->orderByDesc('created_at')
            ->limit((int) ($data['limit'] ?? 50))
            ->get();

        return response()->json([
            'data' => OpenBillResource::collection($bills),
            'meta' => [
                'count' => $bills->count(),
                'status' => $status,
                'total' => (float) $bills->sum('total'),
                'q' => $keyword !== '' ? $keyword : null,
            ],
        ]);
    }

    public function store(StoreOpenBillRequest $request): JsonResponse
    {
        $user = $request->user();
        $data = $request->validated();
        $data['store_id'] = $user->store_id;
        $data['user_id'] = $user->id;

        $bill = $this->openBills->create($data);

        return (new OpenBillResource($bill))
            ->response()
            ->setStatusCode($bill->wasRecentlyCreated ? 201 : 200);
    }

    public function update(UpdateOpenBillRequest $request, string $openBill): JsonResponse
    {
        $user = $request->user();
        $data = $request->validated();
        $data['store_id'] = $user->store_id;
        $data['user_id'] = $user->id;

        $bill = OpenBill::withTrashed()
            ->where('store_id', $user->store_id)
            ->whereKey($openBill)
            ->first();

        if ($bill === null) {
            abort(404, 'Open Bill tidak ditemukan.');
        }

        $updated = $this->openBills->update($bill, $data);

        return (new OpenBillResource($updated))->response()->setStatusCode(200);
    }

    public function destroy(DeleteOpenBillRequest $request, string $openBill): JsonResponse
    {
        $storeId = $request->user()->store_id;
        $bill = OpenBill::withTrashed()
            ->where('store_id', $storeId)
            ->whereKey($openBill)
            ->first();

        if ($bill === null) {
            abort(404, 'Open Bill tidak ditemukan.');
        }

        $this->openBills->delete($bill);

        return response()->json([
            'data' => [
                'id' => $bill->id,
                'status' => 'deleted',
            ],
        ]);
    }

    public function show(
        ShowOpenBillRequest $request,
        OpenBill $openBill,
    ): OpenBillResource {
        if ($openBill->store_id !== $request->user()->store_id) {
            abort(404, 'Open Bill tidak ditemukan.');
        }

        $openBill->load([
            'items',
            'completedTransaction.items',
            'completedTransaction.payments',
        ]);

        return new OpenBillResource($openBill);
    }

    public function complete(
        CompleteOpenBillRequest $request,
        OpenBill $openBill,
    ): JsonResponse {
        $user = $request->user();

        if ($openBill->store_id !== $user->store_id) {
            abort(404, 'Open Bill tidak ditemukan.');
        }

        $data = $request->validated();
        $data['store_id'] = $user->store_id;
        $data['user_id'] = $user->id;
        $data['cashier_name'] = $user->name;

        $transaction = $this->openBills->complete($openBill, $data);

        return (new TransactionResource($transaction))
            ->response()
            ->setStatusCode($transaction->wasRecentlyCreated ? 201 : 200);
    }
}
