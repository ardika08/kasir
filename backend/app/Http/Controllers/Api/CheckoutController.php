<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\CheckoutRequest;
use App\Http\Resources\TransactionResource;
use App\Services\Checkout\CheckoutService;
use Illuminate\Http\JsonResponse;

class CheckoutController extends Controller
{
    public function __invoke(CheckoutRequest $request, CheckoutService $checkout): JsonResponse
    {
        $user = $request->user();
        $data = $request->validated();

        // Identitas kasir selalu dari token, bukan dari payload klien.
        $data['store_id'] = $user->store_id;
        $data['user_id'] = $user->id;
        $data['cashier_name'] = $user->name;

        $transaction = $checkout->checkout($data);

        return (new TransactionResource($transaction))
            ->response()
            ->setStatusCode($transaction->wasRecentlyCreated ? 201 : 200);
    }
}
