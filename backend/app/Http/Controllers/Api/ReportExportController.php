<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\ReportPeriodRequest;
use App\Services\Reports\ReportAggregationService;
use App\Services\Reports\ReportCsvExporter;
use Illuminate\Http\Response;
use Illuminate\Support\Carbon;

class ReportExportController extends Controller
{
    public function __invoke(
        ReportPeriodRequest $request,
        ReportAggregationService $reports,
        ReportCsvExporter $exporter,
    ): Response {
        $data = $request->validated();
        $storeId = $request->user()->store_id;
        $from = Carbon::parse($data['from']);
        $to = Carbon::parse($data['to']);

        $reports->rebuild($storeId, $from, $to);

        $csv = $exporter->build(
            $reports->periodSummary($storeId, $from, $to),
            $reports->dailyTrend($storeId, $from, $to),
            $reports->monthlyTrend($storeId, $from, $to),
            $reports->topProducts($storeId, $from, $to, 10, 'net_sales'),
            now()->toIso8601String(),
            $reports->productTotals($storeId, $from, $to),
        );

        $suffix = $from->toDateString() === $to->toDateString()
            ? $from->toDateString()
            : $from->toDateString().'_'.$to->toDateString();
        $filename = "kasirflow-laporan-{$suffix}.csv";

        return response($csv, 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }
}
