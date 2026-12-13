import { useCallback, useEffect, useMemo, useState } from "react";
import { ReceiptText, ScanBarcode } from "lucide-react";
import CartPanel from "../components/pos/CartPanel";
import ProductGrid from "../components/pos/ProductGrid";
import BarcodeScanner from "../components/pos/BarcodeScanner";
import DiscountModal from "../components/pos/DiscountModal";
import OrderDiscountModal from "../components/pos/OrderDiscountModal";
import PaymentModal, { type PaymentResult } from "../components/pos/PaymentModal";
import SaveOpenBillModal from "../components/pos/SaveOpenBillModal";
import Toast from "../components/ui/Toast";
import { categories, mockProducts } from "../data/mock";
import { useCart } from "../hooks/useCart";
import { addOpenBill, createOpenBillId, getActiveOpenBillId, loadOpenBills, removeOpenBill, setActiveOpenBill, type StoredOpenBill } from "../lib/open-bills";
import { enqueueSyncItem } from "../lib/sync-queue";
import { matchesKeyword, normalizeKeyword } from "../lib/search";

export default function KasirPage() {
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("all");
  const [scannerOpen, setScannerOpen] = useState(false);
  const [discountTargetId, setDiscountTargetId] = useState<string | null>(null);
  const [orderDiscountOpen, setOrderDiscountOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [saveBillOpen, setSaveBillOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [activeBillId, setActiveBillId] = useState<string | null>(() => getActiveOpenBillId());

  const {
    lines,
    getQuantity,
    addProduct,
    increaseQuantity,
    decreaseQuantity,
    removeLine,
    setLineDiscount,
    clearCart,
    subtotal,
    discountTotal,
    orderDiscount,
    setOrderDiscount,
    orderDiscountAmount,
    baseTotal,
    total,
    itemCount,
  } = useCart(mockProducts);

  const closeScanner = useCallback(() => setScannerOpen(false), []);
  const closeOrderDiscount = useCallback(() => setOrderDiscountOpen(false), []);

  const activeBill = useMemo(() => {
    if (!activeBillId) return null;
    return loadOpenBills().find((bill) => bill.id === activeBillId) ?? null;
  }, [activeBillId]);

  const detachActiveBill = useCallback(() => {
    setActiveBillId(null);
    setActiveOpenBill(null);
  }, []);

  useEffect(() => {
    if (!toast) return;

    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const discountLine = discountTargetId
    ? lines.find((line) => line.product.id === discountTargetId)
    : undefined;

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (event.key === "F3") {
        event.preventDefault();
        setScannerOpen((current) => !current);
      }
    };

    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  const categoryProducts = useMemo(
    () =>
      mockProducts.filter(
        (product) => activeCategory === "all" || product.categoryId === activeCategory,
      ),
    [activeCategory],
  );

  const visibleProducts = useMemo(() => {
    const keyword = normalizeKeyword(query);
    return categoryProducts.filter((product) => matchesKeyword(product, keyword));
  }, [categoryProducts, query]);

  const handleSaveOpenBill = (customerName: string) => {
    const bill: StoredOpenBill = {
      id: createOpenBillId(),
      customerName,
      createdAt: new Date().toISOString(),
      items: lines.map((line) => ({
        productId: line.product.id,
        qty: line.qty,
        ...(line.discount ? { discount: line.discount } : {}),
      })),
      ...(orderDiscount ? { orderDiscount } : {}),
      total,
      itemCount,
    };

    addOpenBill(bill);
    detachActiveBill();
    clearCart();
    setSaveBillOpen(false);
    setToast(
      customerName ? `Open Bill untuk ${customerName} disimpan.` : "Open Bill disimpan.",
    );
  };

  const handleClearCart = () => {
    detachActiveBill();
    clearCart();
  };

  const handlePaymentComplete = (result: PaymentResult) => {
    enqueueSyncItem("transaction", {
      method: result.method,
      methodLabel: result.methodLabel,
      total: result.total,
      cashReceived: result.cashReceived,
      change: result.change,
      itemCount,
      paidAt: result.paidAt,
      items: lines.map((line) => ({
        productId: line.product.id,
        qty: line.qty,
        price: line.product.price,
        discount: line.discount ?? null,
      })),
      orderDiscount: orderDiscount ?? null,
    });

    if (activeBillId) {
      removeOpenBill(activeBillId);
      detachActiveBill();
      setToast("Open Bill selesai dibayar.");
    }
    clearCart();
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight md:text-[28px]">Kasir</h1>
          <p className="mt-0.5 text-[13px] text-muted md:text-[14px]">
            Pilih produk, atur pesanan, lalu selesaikan pembayaran dalam hitungan detik.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setScannerOpen(true)}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-surface px-3.5 text-[13px] font-medium text-foreground card-shadow transition-colors hover:border-brand/30 hover:text-brand"
        >
          <ScanBarcode className="size-4 text-brand" />
          Scan Barcode
          <kbd className="ml-0.5 hidden rounded border border-line bg-surface-muted px-1 py-0.5 text-[12px] font-medium text-muted sm:inline">
            F3
          </kbd>
        </button>
      </div>

      {activeBill && lines.length > 0 && (
        <div className="flex items-start gap-2.5 rounded-xl border border-warning/30 bg-warning-soft px-3.5 py-2.5">
          <ReceiptText className="mt-0.5 size-4 shrink-0 text-warning" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold text-warning">
              Melanjutkan Open Bill
              {activeBill.customerName.trim() ? ` — ${activeBill.customerName}` : ""}
            </p>
            <p className="mt-0.5 text-[12px] leading-relaxed text-warning/90">
              Selesaikan pembayaran untuk menutup tagihan ini.
            </p>
          </div>
          <button
            type="button"
            onClick={detachActiveBill}
            className="shrink-0 rounded-lg px-2 py-1 text-[12px] font-semibold text-warning underline underline-offset-2 hover:bg-warning/10"
          >
            Lepas
          </button>
        </div>
      )}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_400px]">
        <ProductGrid
          products={visibleProducts}
          searchSuggestions={categoryProducts}
          query={query}
          onQueryChange={setQuery}
          activeCategory={activeCategory}
          onCategoryChange={setActiveCategory}
          getQuantity={getQuantity}
          onAdd={addProduct}
        />
        <CartPanel
          lines={lines}
          subtotal={subtotal}
          discountTotal={discountTotal}
          orderDiscountAmount={orderDiscountAmount}
          onClear={handleClearCart}
          onIncrease={increaseQuantity}
          onDecrease={decreaseQuantity}
          onRemove={removeLine}
          onEditDiscount={setDiscountTargetId}
          onEditOrderDiscount={() => setOrderDiscountOpen(true)}
          onSaveBill={() => setSaveBillOpen(true)}
          onPay={() => setPaymentOpen(true)}
        />
      </div>

      <p className="text-center text-[12px] text-muted">
        {categories.length - 1} kategori · {mockProducts.length} produk contoh · data disimpan di
        perangkat
      </p>

      {scannerOpen && (
        <BarcodeScanner
          products={mockProducts}
          getQuantity={getQuantity}
          onAdd={addProduct}
          onClose={closeScanner}
        />
      )}

      {discountLine && (
        <DiscountModal
          line={discountLine}
          onClose={() => setDiscountTargetId(null)}
          onSave={(discount) => {
            setLineDiscount(discountLine.product.id, discount);
            setDiscountTargetId(null);
          }}
        />
      )}

      {orderDiscountOpen && (
        <OrderDiscountModal
          base={baseTotal}
          itemCount={itemCount}
          initialDiscount={orderDiscount}
          onClose={closeOrderDiscount}
          onSave={(discount) => {
            setOrderDiscount(discount);
            setOrderDiscountOpen(false);
          }}
        />
      )}

      {paymentOpen && (
        <PaymentModal
          total={total}
          itemCount={itemCount}
          onComplete={handlePaymentComplete}
          onClose={() => setPaymentOpen(false)}
        />
      )}

      {saveBillOpen && (
        <SaveOpenBillModal
          total={total}
          itemCount={itemCount}
          onClose={() => setSaveBillOpen(false)}
          onSave={handleSaveOpenBill}
        />
      )}

      {toast && <Toast message={toast} />}
    </div>
  );
}
