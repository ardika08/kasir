import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { ChevronUp } from "lucide-react";
import CartPanel from "../components/pos/CartPanel";
import ProductGrid from "../components/pos/ProductGrid";
import { isDialogOpen, parseQuantityQuery } from "../components/pos/ProductSearch";
import { useFocusTrap } from "../hooks/useFocusTrap";
import { formatNumber, formatRupiah } from "../lib/format";
import BarcodeScanner from "../components/pos/BarcodeScanner";
import DiscountModal from "../components/pos/DiscountModal";
import OrderDiscountModal from "../components/pos/OrderDiscountModal";
import PaymentModal, { type PaymentResult } from "../components/pos/PaymentModal";
import SaveOpenBillModal from "../components/pos/SaveOpenBillModal";
import ShortcutHelpDialog from "../components/pos/ShortcutHelpDialog";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import Toast, { type ToastAction } from "../components/ui/Toast";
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
  const [toastTone, setToastTone] = useState<"success" | "warning" | "neutral" | "error">("success");
  const [activeBillId, setActiveBillId] = useState<string | null>(() => getActiveOpenBillId());
  const [detachConfirmOpen, setDetachConfirmOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [searchFocusSignal, setSearchFocusSignal] = useState(0);
  const [shortcutHelpOpen, setShortcutHelpOpen] = useState(false);

  const {
    lines,
    getQuantity,
    addProduct,
    increaseQuantity,
    decreaseQuantity,
    setQuantity,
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

  // Produk nonaktif tidak dijual di kasir (tetap dipakai useCart agar isi
  // keranjang lama tidak hilang).
  const sellableProducts = useMemo(
    () => products.filter((product) => product.isActive !== false),
    [products],
  );

  const closeScanner = useCallback(() => setScannerOpen(false), []);
  const closeOrderDiscount = useCallback(() => setOrderDiscountOpen(false), []);

  const activeBill = useMemo(() => {
    if (!activeBillId) return null;
    return loadOpenBills().find((bill) => bill.id === activeBillId) ?? null;
  }, [activeBillId]);

  // Pesan biasa (tanpa Urungkan): selalu buang aksi toast sebelumnya agar
  // tombol Urungkan lama tidak menempel di pesan baru.
  const notify = useCallback((message: string, tone: "success" | "warning" | "neutral" | "error" = "success") => {
    setToastAction(null);
    setToastTone(tone);
    setToast(message);
  }, []);

  const detachActiveBill = useCallback(() => {
    setActiveBillId(null);
    setActiveOpenBill(null);
    setDetachConfirmOpen(false);
  }, []);

  const focusSearchAfterBill = useCallback(() => {
    setSheetOpen(false);
    setSearchFocusSignal((current) => current + 1);
  }, []);

  const handleDetachRequest = useCallback(() => {
    if (lines.length === 0) {
      detachActiveBill();
      focusSearchAfterBill();
      return;
    }
    setDetachConfirmOpen(true);
  }, [lines.length, detachActiveBill, focusSearchAfterBill]);

  const toOpenBillItems = useCallback(
    () =>
      lines.map((line) => ({
        productId: line.product.id,
        qty: line.qty,
        ...(line.discount ? { discount: line.discount } : {}),
      })),
    [lines],
  );

  const handleDetachKeepBill = useCallback(() => {
    if (activeBillId) {
      updateOpenBill(activeBillId, {
        items: toOpenBillItems(),
        ...(orderDiscount ? { orderDiscount } : { orderDiscount: undefined }),
        total,
        itemCount,
      });
    }
    const name = activeBill?.customerName.trim();
    detachActiveBill();
    clearCart();
    notify(`Open Bill${name ? ` ${name}` : ""} disimpan.`);
    focusSearchAfterBill();
  }, [activeBillId, activeBill, clearCart, detachActiveBill, focusSearchAfterBill, itemCount, notify, orderDiscount, toOpenBillItems, total]);

  const handleDetachDeleteBill = useCallback(() => {
    if (activeBillId) removeOpenBill(activeBillId);
    detachActiveBill();
    clearCart();
    notify("Open Bill dihapus.", "neutral");
    focusSearchAfterBill();
  }, [activeBillId, detachActiveBill, clearCart, notify, focusSearchAfterBill]);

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

  const handleDecrease = (productId: string) => {
    const line = lines.find((l) => l.product.id === productId);
    // "−" saat qty = 1 menghapus baris → beri kesempatan undo juga.
    if (line && line.qty <= 1) {
      showUndoToast({ lines: [...lines], orderDiscount }, `${line.product.name} dihapus dari pesanan.`);
      setToastTone("neutral");
    }
    decreaseQuantity(productId);
  };

  useEffect(() => {
    if (!toast) return;

    const timer = window.setTimeout(() => {
      setToast(null);
      setToastAction(null);
    }, toastAction ? 8000 : 3200);
    return () => window.clearTimeout(timer);
  }, [toast, toastAction]);

  // Ctrl/⌘+Z menjalankan Urungkan selama toast-nya masih tampil (kecuali saat
  // sedang mengetik, agar undo teks bawaan browser tetap jalan).
  useEffect(() => {
    if (!toastAction) return;
    const handleUndo = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "z") return;
      const target = event.target as HTMLElement | null;
      if (event.shiftKey || document.querySelectorAll('[aria-modal="true"]').length > (sheetOpen ? 1 : 0)) return;
      if (target && (target.isContentEditable || target.tagName === "TEXTAREA" ||
        target.tagName === "INPUT" && target.dataset.cartUndo !== "true")) return;
      event.preventDefault();
      toastAction.onClick();
    };
    window.addEventListener("keydown", handleUndo);
    return () => window.removeEventListener("keydown", handleUndo);
  }, [toastAction, sheetOpen]);

  /** Tambah dari grid/scan/cari; jelaskan bila tidak bisa (stok habis / sudah maks). */
  const handleAdd = (product: InventoryProduct | CartLine["product"], amount = 1) => {
    if (product.stock <= 0) {
      notify(`${product.name} stoknya habis.`, "warning");
      return;
    }
    if (getQuantity(product.id) >= product.stock) {
      notify(`Stok ${product.name} tinggal ${formatNumber(product.stock, 2)} ${product.unit}, semuanya sudah di pesanan.`, "warning");
      return;
    }
    const remaining = product.stock - getQuantity(product.id);
    addProduct(product, amount);
    if (amount > remaining) {
      notify(
        `Stok ${product.name} tinggal ${formatNumber(product.stock, 2)} ${product.unit}; jumlah diatur ke ${formatNumber(product.stock, 2)}.`,
        "warning",
      );
    }
  };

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
      if (event.key !== "F3" && event.key !== "F9") return;
      // Shortcut halaman diam selama ada dialog terbuka (kecuali F3 menutup scanner).
      if (event.key === "F3" && scannerOpen) {
        event.preventDefault();
        setScannerOpen(false);
        return;
      }
      if (isDialogOpen()) return;

      event.preventDefault();
      if (event.key === "F3") {
        setSheetOpen(false);
        setScannerOpen(true);
      } else if (lines.length > 0) {
        setSheetOpen(false);
        setPaymentOpen(true);
      }
    };

    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [scannerOpen, lines.length]);

  // "?" (Shift+/) membuka daftar pintasan selama fokus tidak sedang di isian
  // dan tidak ada dialog lain.
  useEffect(() => {
    const handleHelp = (event: KeyboardEvent) => {
      if (event.key !== "?" || event.ctrlKey || event.metaKey || event.altKey) return;
      if (isDialogOpen()) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.isContentEditable ||
          target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }
      event.preventDefault();
      setShortcutHelpOpen(true);
    };

    window.addEventListener("keydown", handleHelp);
    return () => window.removeEventListener("keydown", handleHelp);
  }, []);

  // Lembar pesanan HP: tutup otomatis saat pesanan kosong.
  useEffect(() => {
    if (lines.length === 0) setSheetOpen(false);
  }, [lines.length]);

  const categoryProducts = useMemo(
    () =>
      sellableProducts.filter(
        (product) => activeCategory === "all" || product.categoryId === activeCategory,
      ),
    [activeCategory, sellableProducts],
  );

  const visibleProducts = useMemo(() => {
    // Pengali ("24*kopi") bukan bagian kata kunci.
    const keyword = normalizeKeyword(parseQuantityQuery(query).keyword);
    return categoryProducts.filter((product) => matchesKeyword(product, keyword));
  }, [categoryProducts, query]);

  const handleSaveOpenBill = (customerName: string) => {
    const bill: StoredOpenBill = {
      id: activeBillId ?? createOpenBillId(),
      customerName,
      createdAt: activeBill?.createdAt ?? new Date().toISOString(),
      items: toOpenBillItems(),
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
    focusSearchAfterBill();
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
      setToastTone("success");
      setToast(
        `Open Bill${activeBill?.customerName.trim() ? ` ${activeBill.customerName.trim()}` : ""} selesai dibayar.`,
      );
    }
    detachActiveBill();
    setToastAction(null);
    setProducts(loadInventoryProducts());
    clearCart();
  };

  const activeBillName = activeBill && lines.length > 0 ? activeBill.customerName.trim() : null;

  const cartProps = {
    lines,
    subtotal,
    discountTotal,
    orderDiscountAmount,
    total,
    itemCount,
    activeBillName,
    onLeaveBill: handleDetachRequest,
    onClear: handleClearCart,
    onIncrease: (productId: string) => {
      const clamped = increaseQuantity(productId);
      if (clamped) {
        notify(
          `Stok ${clamped.name} tinggal ${formatNumber(clamped.stock, 2)} ${clamped.unit}; jumlah diatur ke batas stok.`,
          "warning",
        );
      }
    },
    onDecrease: handleDecrease,
    onSetQuantity: setQuantity,
    onClamped: (name: string, stock: number, unit: string) =>
      notify(
        `Stok ${name} tinggal ${formatNumber(stock, 2)} ${unit}; jumlah diatur ke ${formatNumber(stock, 2)}.`,
        "warning",
      ),
    onEditDiscount: setDiscountTargetId,
    onEditOrderDiscount: () => setOrderDiscountOpen(true),
    onSaveBill: () => setSaveBillOpen(true),
    onLineRemoved: () => setSearchFocusSignal((current) => current + 1),
    onPay: () => {
      setSheetOpen(false);
      setPaymentOpen(true);
    },
  };

  return (
    <div className="flex flex-col pb-20 md:pb-24 lg:pb-0">
      <h1 className="sr-only">Kasir</h1>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0">
          <ProductGrid
            allProducts={sellableProducts}
            products={visibleProducts}
            searchSuggestions={sellableProducts}
            query={query}
            onQueryChange={setQuery}
            activeCategory={activeCategory}
            onCategoryChange={setActiveCategory}
            getQuantity={getQuantity}
            onAdd={handleAdd}
            onScan={() => setScannerOpen(true)}
            searchFocusSignal={searchFocusSignal}
            onShortcutHelp={() => setShortcutHelpOpen(true)}
          />
        </div>

        <div className="hidden lg:block">
          <CartPanel {...cartProps} variant="panel" />
        </div>
      </div>

      {/* HP & tablet potret: satu keputusan berikutnya selalu terlihat di bawah. */}
      <div className="fixed inset-x-0 bottom-[calc(62px+env(safe-area-inset-bottom))] z-30 border-t-2 border-foreground bg-surface md:bottom-0 lg:hidden">
        <div className="mx-auto flex max-w-[1500px] items-stretch gap-2 px-3 py-2">
          <button
            type="button"
            onClick={(event) => {
              event.currentTarget.focus();
              setSheetOpen(true);
            }}
            disabled={lines.length === 0}
            aria-label={`Lihat pesanan: ${formatNumber(itemCount)} barang, total ${formatRupiah(total)}`}
            className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-[6px] px-2 text-left transition-colors hover:bg-surface-muted disabled:cursor-default disabled:hover:bg-transparent"
          >
            <span className="min-w-0">
              <span className="block text-[13px] text-muted tabular" aria-live="polite">
                {lines.length === 0 ? "Pesanan kosong" : `${formatNumber(itemCount)} barang`}
              </span>
              <span className="block truncate text-[22px] font-bold leading-tight tabular">
                {formatRupiah(total)}
              </span>
            </span>
            {lines.length > 0 && <ChevronUp className="size-5 shrink-0 text-muted" aria-hidden />}
          </button>
          <button
            type="button"
            onClick={() => setPaymentOpen(true)}
            disabled={lines.length === 0}
            className="h-14 basis-1/2 shrink-0 rounded-[6px] bg-brand px-4 text-[18px] font-bold text-on-brand transition-colors hover:bg-brand-strong disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-muted"
          >
            Bayar
          </button>
        </div>
      </div>

      {sheetOpen && (
        <CartSheet onClose={() => setSheetOpen(false)}>
          <CartPanel {...cartProps} variant="sheet" onCloseSheet={() => setSheetOpen(false)} />
        </CartSheet>
      )}

      {scannerOpen && (
        <BarcodeScanner
          products={sellableProducts}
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
          lines={lines}
          subtotal={subtotal}
          discountTotal={discountTotal}
          orderDiscountAmount={orderDiscountAmount}
          onComplete={handlePaymentComplete}
          onClose={() => {
            setPaymentOpen(false);
            // Kembali ke pencarian: siap scan pembeli berikutnya.
            setSearchFocusSignal((current) => current + 1);
          }}
          onNextSale={(firstChar) => {
            // Ketikan/scan pertama pembeli berikutnya di layar sukses: jangan
            // hilang — tutup layar dan mulai pencarian dengan huruf itu.
            setPaymentOpen(false);
            setQuery(firstChar);
            setSearchFocusSignal((current) => current + 1);
          }}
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
          title="Keluar dari Open Bill?"
          message={`Open Bill "${activeBill.customerName.trim() || "tanpa nama"}" masih berisi ${itemCount} barang. Simpan untuk dilanjutkan nanti, atau hapus Open Bill ini.`}
          choices={[
            { label: "Simpan & keluar", onClick: handleDetachKeepBill },
            { label: "Hapus Open Bill", onClick: handleDetachDeleteBill, variant: "danger" },
          ]}
          onClose={() => setDetachConfirmOpen(false)}
        />
      )}

      {shortcutHelpOpen && <ShortcutHelpDialog onClose={() => setShortcutHelpOpen(false)} />}

      {toast && <Toast message={toast} tone={toastTone} action={toastAction ?? undefined} />}
    </div>
  );
}

/** Lembar bawah berisi panel Pesanan untuk layar di bawah 1024px. */
function CartSheet({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const sheetRef = useFocusTrap<HTMLDivElement>();

  useEffect(() => {
    sheetRef.current?.querySelector<HTMLElement>("h2")?.focus();
  }, [sheetRef]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (event: KeyboardEvent) => {
      // Ada dialog lain di atas lembar ini (mis. Diskon): biarkan Esc menutup itu saja.
      if (event.key === "Escape" && document.querySelectorAll('[aria-modal="true"]').length <= 1) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end bg-black/45 lg:hidden"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-label="Pesanan"
        tabIndex={-1}
        className="h-[88dvh] w-full overflow-hidden rounded-t-[10px] border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]"
      >
        {children}
      </div>
    </div>
  );
}
