<?php

namespace Tests\Unit;

use App\Services\Pricing\OrderTotalCalculator;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

class OrderTotalCalculatorTest extends TestCase
{
    private OrderTotalCalculator $calculator;

    protected function setUp(): void
    {
        parent::setUp();
        $this->calculator = new OrderTotalCalculator;
    }

    public function test_it_calculates_totals_without_discounts(): void
    {
        $result = $this->calculator->calculate([
            ['qty' => 2, 'unit_price' => 18_000],
            ['qty' => 1, 'unit_price' => 25_000],
        ]);

        $this->assertSame(61_000.0, $result['subtotal']);
        $this->assertSame(0.0, $result['item_discount_total']);
        $this->assertSame(0.0, $result['discount_total']);
        $this->assertSame(61_000.0, $result['total']);
        $this->assertCount(2, $result['items']);
        $this->assertSame(36_000.0, $result['items'][0]['gross_amount']);
        $this->assertSame(36_000.0, $result['items'][0]['subtotal']);
    }

    public function test_it_applies_nominal_item_discount(): void
    {
        $result = $this->calculator->calculate([
            [
                'qty' => 2,
                'unit_price' => 20_000,
                'discount' => ['type' => 'nominal', 'value' => 5_000],
            ],
        ]);

        $this->assertSame(40_000.0, $result['subtotal']);
        $this->assertSame(5_000.0, $result['item_discount_total']);
        $this->assertSame(35_000.0, $result['total']);
        $this->assertSame(5_000.0, $result['items'][0]['discount_amount']);
        $this->assertSame(35_000.0, $result['items'][0]['subtotal']);
    }

    public function test_it_applies_percent_item_discount_with_rounding(): void
    {
        $result = $this->calculator->calculate([
            [
                'qty' => 3,
                'unit_price' => 3_333,
                'discount' => ['type' => 'percent', 'value' => 10],
            ],
        ]);

        $this->assertSame(9_999.0, $result['subtotal']);
        $this->assertSame(1_000.0, $result['item_discount_total']);
        $this->assertSame(8_999.0, $result['total']);
    }

    public function test_it_applies_order_discount_after_item_discounts(): void
    {
        $result = $this->calculator->calculate(
            [
                [
                    'qty' => 1,
                    'unit_price' => 100_000,
                    'discount' => ['type' => 'nominal', 'value' => 10_000],
                ],
            ],
            ['type' => 'percent', 'value' => 10],
        );

        $this->assertSame(100_000.0, $result['subtotal']);
        $this->assertSame(10_000.0, $result['item_discount_total']);
        $this->assertSame(9_000.0, $result['order_discount_amount']);
        $this->assertSame(19_000.0, $result['discount_total']);
        $this->assertSame(81_000.0, $result['total']);
        $this->assertSame('percent', $result['order_discount_type']);
    }

    public function test_it_rejects_nominal_discount_above_item_gross(): void
    {
        $this->assertValidationError(
            fn () => $this->calculator->calculate([
                [
                    'qty' => 1,
                    'unit_price' => 10_000,
                    'discount' => ['type' => 'nominal', 'value' => 10_001],
                ],
            ]),
            'items.0.discount.value',
        );
    }

    public function test_it_rejects_percent_discount_above_100(): void
    {
        $this->assertValidationError(
            fn () => $this->calculator->calculate([
                [
                    'qty' => 1,
                    'unit_price' => 10_000,
                    'discount' => ['type' => 'percent', 'value' => 100.01],
                ],
            ]),
            'items.0.discount.value',
        );
    }

    public function test_it_rejects_unknown_discount_type(): void
    {
        $this->assertValidationError(
            fn () => $this->calculator->calculate([
                [
                    'qty' => 1,
                    'unit_price' => 10_000,
                    'discount' => ['type' => 'bogus', 'value' => 1_000],
                ],
            ]),
            'items.0.discount.type',
        );
    }

    public function test_it_rejects_empty_cart(): void
    {
        $this->assertValidationError(
            fn () => $this->calculator->calculate([]),
            'items',
        );
    }

    public function test_it_rejects_invalid_quantity(): void
    {
        $this->assertValidationError(
            fn () => $this->calculator->calculate([
                ['qty' => 0, 'unit_price' => 10_000],
            ]),
            'items.0.qty',
        );

        $this->assertValidationError(
            fn () => $this->calculator->calculate([
                ['qty' => 1.5, 'unit_price' => 10_000],
            ]),
            'items.0.qty',
        );
    }

    public function test_it_rejects_negative_unit_price(): void
    {
        $this->assertValidationError(
            fn () => $this->calculator->calculate([
                ['qty' => 1, 'unit_price' => -1],
            ]),
            'items.0.unit_price',
        );
    }

    public function test_order_discount_nominal_is_limited_to_discountable_base(): void
    {
        $this->assertValidationError(
            fn () => $this->calculator->calculate(
                [['qty' => 1, 'unit_price' => 50_000]],
                ['type' => 'nominal', 'value' => 50_001],
            ),
            'order_discount.value',
        );
    }

    private function assertValidationError(callable $callback, string $field): void
    {
        try {
            $callback();
            $this->fail("Expected validation error for {$field}.");
        } catch (ValidationException $exception) {
            $this->assertArrayHasKey($field, $exception->errors());
        }
    }
}
