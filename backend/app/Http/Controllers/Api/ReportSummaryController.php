<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\ReportPeriodRequest;
use App\Services\Reports\ReportAggregationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Carbon;

class ReportSummaryController extends Controller
{
    public function __invoke(
        ReportPeriodRequest $request,
        ReportAggregationService $reports,
    ): JsonResponse {
        $data = $request->validated();
        $storeId = $request->user()->store_id;
        $from = Carbon::parse($data['from']);
        $to = Carbon::parse($data['to']);

        $reports->rebuild($storeId, $from, $to);

        return response()->json([
            'data' => [
                'summary' => $reports->periodSummary($storeId, $from, $to),
                'daily_trend' => $reports->dailyTrend($storeId, $from, $to),
                'monthly_trend' => $reports->monthlyTrend($storeId, $from, $to),
            ],
            'meta' => [
                'store_id' => $storeId,
                'from' => $from->toDateString(),
                'to' => $to->toDateString(),
            ],
        ]);
    }
}
