import { useCallback, useEffect, useMemo, useState } from "react";
import { ReceiptText, ScanBarcode } from "lucide-react";
import CartPanel from "../components/pos/CartPanel";
import ProductGrid from "../components/pos/ProductGrid";
import BarcodeScanner from "../components/pos/BarcodeScanner";
import DiscountModal from "../components/pos/DiscountModal";
import OrderDiscountModal from "../components/pos/OrderDiscountModal";
import PaymentModal, { type PaymentResult } from "../components/pos/PaymentModal";
import SaveOpenBillModal from "../components/pos/SaveOpenBillModal";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import Toast, { type ToastAction } from "../components/ui/Toast";
import { categories } from "../data/mock";
import { type InventoryProduct } from "../data/inventory";
import { useCart } from "../hooks/useCart";
import {
  addOpenBill,
  createOpenBillId,
  getActiveOpenBillId,
  loadOpenBills,
  removeOpenBill,
  setActiveOpenBill,
  updateOpenBill,
  type StoredOpenBill,
} from "../lib/open-bills";
import { enqueueSyncItem } from "../lib/sync-queue";
import { decrementProductStock, loadInventoryProducts } from "../lib/inventory-storage";
import { matchesKeyword, normalizeKeyword } from "../lib/search";
import type { CartLine, LineDiscount } from "../lib/cart";
import { RESUME_NOTICE_KEY } from "./OpenBillPage";

export default function KasirPage() {
  // F7: grid & keranjang membaca stok dari penyimpanan, bukan konstanta statis,
  // agar pengurangan stok saat transaksi terlihat di sesi ini & setelah reload.
  const [products, setProducts] = useState<InventoryProduct[]>(() => loadInventoryProducts());
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("all");
  const [scannerOpen, setScannerOpen] = useState(false);
  const [discountTargetId, setDiscountTargetId] = useState<string | null>(null);
  const [orderDiscountOpen, setOrderDiscountOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [saveBillOpen, setSaveBillOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [toastAction, setToastAction] = useState<ToastAction | null>(null);
  const [activeBillId, setActiveBillId] = useState<string | null>(() => getActiveOpenBillId());
  const [detachConfirmOpen, setDetachConfirmOpen] = useState(false);

  const {
    lines,
    getQuantity,
    addProduct,
    increaseQuantity,
    decreaseQuantity,
    removeLine,
    restoreCart,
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
  } = useCart(products);

  const closeScanner = useCallback(() => setScannerOpen(false), []);
  const closeOrderDiscount = useCallback(() => setOrderDiscountOpen(false), []);

  const activeBill = useMemo(() => {
    if (!activeBillId) return null;
    return loadOpenBills().find((bill) => bill.id === activeBillId) ?? null;
  }, [activeBillId]);

  // Pesan biasa (tanpa Urungkan): selalu buang aksi toast sebelumnya agar
  // tombol Urungkan lama tidak menempel di pesan baru.
  const notify = useCallback((message: string) => {
    setToastAction(null);
    setToast(message);
  }, []);

  const detachActiveBill = useCallback(() => {
    setActiveBillId(null);
    setActiveOpenBill(null);
    setDetachConfirmOpen(false);
  }, []);

  const handleDetachRequest = useCallback(() => {
    if (lines.length === 0) {
      detachActiveBill();
      return;
    }
    setDetachConfirmOpen(true);
  }, [lines.length, detachActiveBill]);

  const handleDetachKeepBill = useCallback(() => {
    detachActiveBill();
    clearCart();
    notify("Open Bill dikembalikan ke daftar.");
  }, [detachActiveBill, clearCart, notify]);

  const handleDetachDeleteBill = useCallback(() => {
    if (activeBillId) removeOpenBill(activeBillId);
    detachActiveBill();
    clearCart();
    notify("Open Bill dihapus.");
  }, [activeBillId, detachActiveBill, clearCart, notify]);

  const showUndoToast = useCallback(
    (
      snapshot: { lines: CartLine[]; orderDiscount: LineDiscount | null; billId?: string | null },
      message: string,
    ) => {
      setToastAction({
        label: "Urungkan",
        onClick: () => {
          restoreCart(snapshot.lines, snapshot.orderDiscount);
          // F13: kalau pesanan tadi bagian dari Open Bill, pasang kembali
          // tautannya supaya Urungkan benar-benar membatalkan tindakan.
          if (snapshot.billId) {
            setActiveBillId(snapshot.billId);
            setActiveOpenBill(snapshot.billId);
          }
          setToast(null);
          setToastAction(null);
        },
      });
      setToast(message);
    },
    [restoreCart],
  );

  const handleClearCart = () => {
    const snapshotLines = lines.map((line) => {
      const product = products.find((p) => p.id === line.product.id) ?? line.product;
      return { ...line, product, qty: Math.min(line.qty, product.stock) };
    });
    showUndoToast(
      { lines: snapshotLines, orderDiscount, billId: activeBillId },
      "Pesanan dikosongkan.",
    );
    detachActiveBill();
    clearCart();
  };

  const handleRemoveLine = (productId: string) => {
    if (!lines.find((line) => line.product.id === productId)) return;
    // Snapshot: entire current state so undo restores everything including the removed line.
    showUndoToast({ lines: [...lines], orderDiscount }, `${lines.find((l) => l.product.id === productId)?.product.name ?? "Item"} dihapus dari pesanan.`);
    removeLine(productId);
  };

  const handleDecrease = (productId: string) => {
    const line = lines.find((l) => l.product.id === productId);
    // "−" saat qty = 1 menghapus baris → beri kesempatan undo juga.
    if (line && line.qty <= 1) {
      showUndoToast({ lines: [...lines], orderDiscount }, `${line.product.name} dihapus dari pesanan.`);
    }
    decreaseQuantity(productId);
  };

  useEffect(() => {
    if (!toast) return;

    const timer = window.setTimeout(() => {
      setToast(null);
      setToastAction(null);
    }, toastAction ? 5000 : 3200);
    return () => window.clearTimeout(timer);
  }, [toast, toastAction]);

  // F12: OpenBillPage menandai barang yang tidak ikut saat bill dilanjutkan
  // (stok sudah habis) — sampaikan ke kasir, jangan hilang diam-diam.
  useEffect(() => {
    let dropped: string | null = null;

    try {
      dropped = sessionStorage.getItem(RESUME_NOTICE_KEY);
      if (dropped !== null) sessionStorage.removeItem(RESUME_NOTICE_KEY);
    } catch {
      dropped = null;
    }

    if (dropped) {
      notify(
        `${dropped} barang pada Open Bill ini sudah habis dan tidak dimasukkan ke pesanan.`,
      );
    }
  }, [notify]);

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
      products.filter(
        (product) => activeCategory === "all" || product.categoryId === activeCategory,
      ),
    [activeCategory, products],
  );

  const visibleProducts = useMemo(() => {
    const keyword = normalizeKeyword(query);
    return categoryProducts.filter((product) => matchesKeyword(product, keyword));
  }, [categoryProducts, query]);

  const handleSaveOpenBill = (customerName: string) => {
    const bill: StoredOpenBill = {
      id: activeBillId ?? createOpenBillId(),
      customerName,
      createdAt: activeBill?.createdAt ?? new Date().toISOString(),
      items: lines.map((line) => ({
        productId: line.product.id,
        qty: line.qty,
        ...(line.discount ? { discount: line.discount } : {}),
      })),
      ...(orderDiscount ? { orderDiscount } : {}),
      total,
      itemCount,
    };

    if (activeBillId) {
      updateOpenBill(activeBillId, bill);
      notify(
        customerName
          ? `Open Bill untuk ${customerName} diperbarui.`
          : "Open Bill diperbarui.",
      );
    } else {
      addOpenBill(bill);
      notify(
        customerName ? `Open Bill untuk ${customerName} disimpan.` : "Open Bill disimpan.",
      );
    }
    detachActiveBill();
    clearCart();
    setSaveBillOpen(false);
  };

  const handlePaymentComplete = (result: PaymentResult) => {
    // F7: kurangi stok lokal (persisted) sesuai qty terjual, tidak menyentuh sync queue.
    lines.forEach((line) => {
      decrementProductStock(line.product.id, line.qty);
    });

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

    // Bila bill aktif ikut dibayar: tandai tuntas (hapus dari daftar open bill).
    if (activeBillId) {
      removeOpenBill(activeBillId);
      setToast(
        `Open Bill${activeBill?.customerName.trim() ? ` ${activeBill.customerName.trim()}` : ""} selesai dibayar.`,
      );
    }
    detachActiveBill();
    setToastAction(null);
    setProducts(loadInventoryProducts());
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
            onClick={handleDetachRequest}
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
          onDecrease={handleDecrease}
          onRemove={handleRemoveLine}
          onEditDiscount={setDiscountTargetId}
          onEditOrderDiscount={() => setOrderDiscountOpen(true)}
          onSaveBill={() => setSaveBillOpen(true)}
          onPay={() => setPaymentOpen(true)}
        />
      </div>

      <p className="text-center text-[12px] text-muted">
        {categories.length - 1} kategori · {products.length} produk · data disimpan di
        perangkat
      </p>

      {scannerOpen && (
        <BarcodeScanner
          products={products}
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
          initialCustomerName={activeBill?.customerName ?? ""}
          onClose={() => setSaveBillOpen(false)}
          onSave={handleSaveOpenBill}
        />
      )}

      {detachConfirmOpen && activeBill && (
        <ConfirmDialog
          title="Lepas Open Bill"
          message={`"${activeBill.customerName.trim() || "Tanpa nama"}" (${activeBill.itemCount} item) masih berisi pesanan. Kembalikan ke daftar untuk menyimpannya, atau hapus untuk membuang tagihan ini.`}
          choices={[
            { label: "Kembalikan ke daftar", onClick: handleDetachKeepBill },
            { label: "Hapus tagihan", onClick: handleDetachDeleteBill, variant: "danger" },
          ]}
          onClose={() => setDetachConfirmOpen(false)}
        />
      )}

      {toast && <Toast message={toast} action={toastAction ?? undefined} />}
    </div>
  );
}
