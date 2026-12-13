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
        $from = Carbon::parse($data['from']);
        $to = Carbon::parse($data['to']);
        $limit = (int) ($data['limit'] ?? 10);

        $reports->rebuild($data['store_id'], $from, $to);
        $products = $reports->topProducts($data['store_id'], $from, $to, $limit);

        return response()->json([
            'data' => $products,
            'meta' => [
                'store_id' => $data['store_id'],
                'from' => $from->toDateString(),
                'to' => $to->toDateString(),
                'limit' => $limit,
                'count' => $products->count(),
            ],
        ]);
    }
}
