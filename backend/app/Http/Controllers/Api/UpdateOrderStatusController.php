<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\UpdateOrderStatusRequest;
use App\Http\Resources\OrderResource;
use App\Models\Order;
use Illuminate\Http\JsonResponse;
use Illuminate\Validation\ValidationException;

class UpdateOrderStatusController extends Controller
{
    public function __invoke(
        UpdateOrderStatusRequest $request,
        Order $order,
    ): JsonResponse {
        $data = $request->validated();

        if ($order->store_id !== $request->user()->store_id) {
            abort(404, 'Pesanan tidak ditemukan.');
        }

        $status = $data['status'];

        if ($order->status === 'completed') {
            if ($status !== 'completed') {
                throw ValidationException::withMessages([
                    'status' => 'Pesanan yang sudah selesai tidak dapat diubah.',
                ]);
            }

            $order->load('items');

            return response()->json([
                'data' => new OrderResource($order),
                'message' => 'Pesanan sudah selesai.',
            ]);
        }

        if ($order->status === 'cancelled') {
            throw ValidationException::withMessages([
                'status' => 'Pesanan yang dibatalkan tidak dapat diubah.',
            ]);
        }

        $order->status = $status;
        $order->processed_at = $status === 'completed' ? now() : null;
        $order->save();

        $order->load('items');

        return response()->json([
            'data' => new OrderResource($order),
            'message' => $status === 'completed'
                ? 'Pesanan ditandai selesai.'
                : 'Status pesanan diperbarui.',
        ]);
    }
}
