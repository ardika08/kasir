<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\ShowOrderRequest;
use App\Http\Resources\OrderResource;
use App\Models\Order;

class OrderDetailController extends Controller
{
    public function __invoke(ShowOrderRequest $request, Order $order): OrderResource
    {
        if ($order->store_id !== $request->user()->store_id) {
            abort(404, 'Pesanan tidak ditemukan.');
        }

        $order->load([
            'items' => fn ($query) => $query->orderBy('created_at')->orderBy('id'),
            'transaction:id,transaction_number',
        ]);

        return new OrderResource($order);
    }
}
