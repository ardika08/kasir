<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\ReportPeriodRequest;
use App\Services\Reports\ReportAggregationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Carbon;

class ReportTopProductsController extends Controller
{
    public function __invoke(
        ReportPeriodRequest $request,
        ReportAggregationService $reports,
    ): JsonResponse {
        $data = $request->validated();
        $storeId = $request->user()->store_id;
        $from = Carbon::parse($data['from']);
        $to = Carbon::parse($data['to']);
        $limit = (int) ($data['limit'] ?? 10);
        $sort = (string) ($data['sort'] ?? 'qty');

        $reports->rebuild($storeId, $from, $to);
        $products = $reports->topProducts($storeId, $from, $to, $limit, $sort);
        $totals = $reports->productTotals($storeId, $from, $to);

        return response()->json([
            'data' => $products,
            'meta' => [
                'store_id' => $storeId,
                'from' => $from->toDateString(),
                'to' => $to->toDateString(),
                'limit' => $limit,
                'sort' => $sort,
                'count' => $products->count(),
                'totals' => $totals,
            ],
        ]);
    }
}
