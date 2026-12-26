import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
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
import ModifierPicker from "../components/pos/ModifierPicker";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import Toast, { type ToastAction } from "../components/ui/Toast";
import { type InventoryProduct } from "../data/inventory";
import { useCart } from "../hooks/useCart";
import { useCategories } from "../hooks/useCategories";
import { useModifierGroups } from "../hooks/useModifierGroups";
import type { SelectedModifier } from "../data/modifiers";
import { resolveProductGroups } from "../lib/modifiers";
import { useOnlineStatus } from "../lib/hooks";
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
import { triggerSync } from "../lib/sync-engine";
import {
  decrementProductStock,
  loadInventoryProducts,
  subscribeInventoryProducts,
} from "../lib/inventory-storage";
import { createTransactionId } from "../lib/transaction-utils";
import { compareProductsByName, matchesKeyword, normalizeKeyword } from "../lib/search";
import {
  allowsDecimalQty,
  cartLineKey,
  isMinQty,
  normalizeQty,
  productQtyInLines,
  type CartLine,
  type LineDiscount,
} from "../lib/cart";
import { RESUME_NOTICE_KEY } from "./OpenBillPage";
import { useCurrentUser } from "../context/CurrentUserContext";
import { lockBodyScroll } from "../lib/scroll-lock";

/** Jendela Urungkan (dijeda selama toast disorot/difokus/ditekan). */
const UNDO_TOAST_MS = 8000;

type UndoSnapshot = {
  lines: CartLine[];
  orderDiscount: LineDiscount | null;
  billId: string | null;
  /** Bill yang dihapus dan perlu dikembalikan ke daftar Open Bill saat Urungkan. */
  restoredBill?: StoredOpenBill | null;
};

function discountEquals(a: LineDiscount | null, b: LineDiscount | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.type === b.type && a.value === b.value;
}

/**
 * Gabung barang yang ditambah setelah "Kosongkan" ke snapshot lama saat Urungkan.
 * Baris sama (produk + topping sama): qty dijumlah; baris baru ditambahkan. Total
 * qty per produk tetap dibatasi stok. Diskon baris lama dipertahankan.
 */
function mergeCartLines(snapshotLines: CartLine[], currentLines: CartLine[]): CartLine[] {
  const merged = snapshotLines.map((line) => ({ ...line }));
  for (const added of currentLines) {
    const key = cartLineKey(added);
    const index = merged.findIndex((line) => cartLineKey(line) === key);
    const room = added.product.stock - productQtyInLines(merged, added.product.id);
    if (room <= 0) continue;
    if (index >= 0) {
      const existing = merged[index];
      const qty = normalizeQty(existing.qty + Math.min(added.qty, room), existing.product.unit);
      merged[index] = { ...existing, qty };
    } else {
      merged.push({ ...added, qty: normalizeQty(Math.min(added.qty, room), added.product.unit) });
    }
  }
  return merged;
}

/** Bandingkan isi pesanan untuk mendeteksi perubahan setelah snapshot undo. */
function orderEquals(a: UndoSnapshot, b: UndoSnapshot): boolean {
  return (
    a.billId === b.billId &&
    a.lines.length === b.lines.length &&
    a.lines.every((line, index) => {
      const other = b.lines[index];
      return (
        cartLineKey(line) === cartLineKey(other) &&
        line.qty === other.qty &&
        discountEquals(line.discount ?? null, other.discount ?? null)
      );
    }) &&
    discountEquals(a.orderDiscount, b.orderDiscount)
  );
}

export default function KasirPage() {
  const { currentUser, session } = useCurrentUser();
  // F7: grid & keranjang membaca stok dari penyimpanan, bukan konstanta statis,
  // agar pengurangan stok saat transaksi terlihat di sesi ini & setelah reload.
  const [products, setProducts] = useState<InventoryProduct[]>(() => loadInventoryProducts());
  useEffect(
    () =>
      subscribeInventoryProducts(() => {
        setProducts((current) => {
          const next = loadInventoryProducts();
          return JSON.stringify(next) === JSON.stringify(current) ? current : next;
        });
      }),
    [],
  );
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState("all");
  const { categories } = useCategories();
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
  const { groups: modifierGroups, setOptionAvailability } = useModifierGroups();
  const online = useOnlineStatus();
  // Panel Pilih Topping: tambah baru (dari kartu/cari/scan) atau ubah baris keranjang.
  const [picker, setPicker] = useState<
    | { mode: "add"; productId: string; amount: number; anchor: HTMLElement | null }
    | { mode: "edit"; lineKey: string; anchor: HTMLElement | null }
    | null
  >(null);
  // F7: bedakan batal (fokus ke tombol Bayar) dari selesai bayar (fokus ke pencarian).
  const paymentSettledRef = useRef(false);

  // F3: snapshot undo + penanda aksi agar Urungkan batal bila isi pesanan berubah.
  const undoSnapshotRef = useRef<UndoSnapshot | null>(null);
  const undoAfterRef = useRef<UndoSnapshot | null>(null);
  const undoExpectChangeRef = useRef(false);
  // F2: mode gabung ("Kosongkan") membuat undo tetap sah selama toast; barang yang
  // ditambah setelahnya digabung saat Urungkan. linesRef menyimpan isi terkini agar
  // handler klik toast bisa membaca pesanan saat ini (bukan snapshot saat toast dibuat).
  const undoMergeRef = useRef(false);
  const linesRef = useRef<CartLine[]>([]);

  // F4: tombol pemicu lembar Pesanan untuk dikembalikan fokusnya saat ditutup manual.
  const sheetTriggerRef = useRef<HTMLButtonElement | null>(null);

  const {
    lines,
    getQuantity,
    getLine,
    addProduct,
    increaseQuantity,
    decreaseQuantity,
    setQuantity,
    updateLineModifiers,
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

  // F2: sinkronkan isi pesanan terkini ke ref agar handler klik toast bisa
  // membaca pesanan saat ini saat menggabungkan barang yang ditambah setelah aksi.
  useEffect(() => {
    linesRef.current = lines;
  }, [lines]);

  // Produk nonaktif tidak dijual di kasir (tetap dipakai useCart agar isi
  // keranjang lama tidak hilang). Diurutkan di satu tempat ini (nama A–Z, id
  // pemutus seri) agar grid, tab kategori, dan pencarian konsisten serta tidak
  // berpindah posisi setelah sinkron, edit produk, atau penjualan.
  const sellableProducts = useMemo(
    () => products.filter((product) => product.isActive !== false).sort(compareProductsByName),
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

  // F4: tutup lembar manual (Esc/X/backdrop) kembalikan fokus ke pemicu;
  // jalur Bayar/F9 menutup lembar tanpa mengembalikan fokus (Pembayaran yang fokus).
  const closeSheet = useCallback(() => {
    sheetTriggerRef.current?.focus();
    setSheetOpen(false);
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
        modifiers: line.modifiers ?? [],
        price: line.product.price,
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
      triggerSync();
    }
    const name = activeBill?.customerName.trim();
    detachActiveBill();
    clearCart();
    notify(`Open Bill${name ? ` ${name}` : ""} disimpan.`);
    focusSearchAfterBill();
  }, [activeBillId, activeBill, clearCart, detachActiveBill, focusSearchAfterBill, itemCount, notify, orderDiscount, toOpenBillItems, total]);

  const showUndoToast = useCallback(
    (
      snapshot: {
        lines: CartLine[];
        orderDiscount: LineDiscount | null;
        billId?: string | null;
        restoredBill?: StoredOpenBill | null;
      },
      message: string,
      options?: { merge?: boolean },
    ) => {
      undoSnapshotRef.current = {
        lines: snapshot.lines,
        orderDiscount: snapshot.orderDiscount,
        billId: snapshot.billId ?? null,
        restoredBill: snapshot.restoredBill ?? null,
      };
      undoMergeRef.current = options?.merge ?? false;
      undoAfterRef.current = null;
      undoExpectChangeRef.current = true;
      setToastAction({
        label: "Urungkan",
        onClick: () => {
          const snap = undoSnapshotRef.current;
          // F1: aksi Urungkan tidak boleh terjadi selama dialog modal terbuka.
          // F20: snapshot sudah habis → tombolnya ikut hilang, bukan klik mati.
          if (!snap) {
            setToast(null);
            setToastAction(null);
            return;
          }
          if (isDialogOpen()) return;
          // F2: sekali Urungkan, snapshot dibuang supaya tidak bisa dipakai dua kali.
          undoSnapshotRef.current = null;
          // F24: kembalikan bill yang dihapus ke daftar Open Bill.
          if (snap.restoredBill) {
            addOpenBill(snap.restoredBill);
            triggerSync();
          }
          // F2: mode gabung menyatukan barang yang ditambah setelah aksi ke snapshot lama.
          const nextLines = undoMergeRef.current
            ? mergeCartLines(snap.lines, linesRef.current)
            : snap.lines;
          restoreCart(nextLines, snap.orderDiscount);
          // F13: kalau pesanan tadi bagian dari Open Bill, pasang kembali
          // tautannya supaya Urungkan benar-benar membatalkan tindakan.
          if (snap.billId) {
            setActiveBillId(snap.billId);
            setActiveOpenBill(snap.billId);
          }
          setToast(null);
          setToastAction(null);
        },
      });
      setToastTone("neutral");
      setToast(message);
    },
    [restoreCart],
  );

  const handleDetachDeleteBill = useCallback(() => {
    const bill = activeBill;
    if (activeBillId && bill) {
      removeOpenBill(activeBillId);
      triggerSync();
      // F24: tawarkan Urungkan — kembalikan bill (id, nama, item, diskon, waktu sama)
      // plus isi pesanan dan tautan bill aktif saat diurungkan.
      showUndoToast(
        { lines, orderDiscount, billId: activeBillId, restoredBill: bill },
        "Open Bill dihapus.",
      );
    } else if (activeBillId) {
      removeOpenBill(activeBillId);
      triggerSync();
    }
    detachActiveBill();
    clearCart();
    focusSearchAfterBill();
  }, [activeBillId, activeBill, detachActiveBill, clearCart, focusSearchAfterBill, lines, orderDiscount, showUndoToast]);

  const handleClearCart = () => {
    const snapshotLines = lines.map((line) => {
      const fresh = products.find((p) => p.id === line.product.id) ?? line.product;
      // Harga snapshot Open Bill tetap dipakai; stok dari data terkini.
      const product = line.priceLocked ? { ...fresh, price: line.product.price } : fresh;
      return { ...line, product, qty: Math.min(line.qty, product.stock) };
    });
    showUndoToast(
      { lines: snapshotLines, orderDiscount, billId: activeBillId },
      "Pesanan dikosongkan.",
      { merge: true },
    );
    detachActiveBill();
    clearCart();
    focusSearchAfterBill();
  };

  const handleDecrease = (lineKey: string) => {
    const line = getLine(lineKey);
    // "−" saat qty di langkah terkecil (1 bulat / 0,5 pecahan) menghapus baris
    // → beri kesempatan undo juga.
    if (line && isMinQty(line.qty, line.product.unit)) {
      showUndoToast(
        { lines: [...lines], orderDiscount, billId: activeBillId },
        `${line.product.name} dihapus dari pesanan.`,
      );
      setToastTone("neutral");
    }
    decreaseQuantity(lineKey);
  };

  const dismissToast = useCallback(() => {
    setToast(null);
    setToastAction(null);
  }, []);

  // Toast biasa hilang sendiri. F20: toast ber-Urungkan dihitung mundur oleh
  // <Toast> (duration/onExpire) supaya bisa dijeda saat disorot/difokus/ditekan.
  useEffect(() => {
    if (!toast || toastAction) return;

    const timer = window.setTimeout(dismissToast, 3200);
    return () => window.clearTimeout(timer);
  }, [toast, toastAction, dismissToast]);

  // F3: Urungkan hanya sah selama isi pesanan (baris/diskon pesanan/bill aktif)
  // belum berubah sejak snapshot diambil untuk aksi tanpa penggabungan (hapus baris).
  // F2: untuk "Kosongkan" (mode gabung) undo tetap sah selama toast tampil — barang
  // yang ditambah setelahnya digabung saat Urungkan, jadi tidak pernah dibatalkan.
  useEffect(() => {
    if (!toastAction) {
      undoSnapshotRef.current = null;
      undoAfterRef.current = null;
      undoExpectChangeRef.current = false;
      undoMergeRef.current = false;
      return;
    }

    const snapshot = undoSnapshotRef.current;
    if (!snapshot) return;

    if (undoMergeRef.current) return;

    const current: UndoSnapshot = { lines, orderDiscount, billId: activeBillId };

    if (undoExpectChangeRef.current) {
      undoAfterRef.current = current;
      undoExpectChangeRef.current = false;
      return;
    }

    if (
      orderEquals(current, snapshot) ||
      (undoAfterRef.current && orderEquals(current, undoAfterRef.current))
    ) {
      return;
    }

    // Jangan membiarkan pemulihan pesanan lama hilang tanpa penjelasan.
    notify("Pesanan sebelumnya tidak bisa dipulihkan lagi.", "neutral");
    undoSnapshotRef.current = null;
    undoAfterRef.current = null;
  }, [lines, orderDiscount, activeBillId, toastAction, notify]);

  // Ctrl/⌘+Z menjalankan Urungkan selama toast-nya masih tampil (kecuali saat
  // sedang mengetik, agar undo teks bawaan browser tetap jalan, dan selama
  // dialog modal terbuka).
  useEffect(() => {
    if (!toastAction) return;
    const handleUndo = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== "z") return;
      const target = event.target as HTMLElement | null;
      if (event.shiftKey || isDialogOpen()) return;
      if (target && (target.isContentEditable || target.tagName === "TEXTAREA" ||
        target.tagName === "INPUT" && target.dataset.cartUndo !== "true")) return;
      event.preventDefault();
      toastAction.onClick();
    };
    window.addEventListener("keydown", handleUndo);
    return () => window.removeEventListener("keydown", handleUndo);
  }, [toastAction]);

  /** Grup topping aktif produk ini (urut sesuai produk); kosong = alur lama. */
  const productGroups = useCallback(
    (product: CartLine["product"]) => {
      const current = products.find((candidate) => candidate.id === product.id) ?? product;
      return resolveProductGroups(current.modifierGroupIds, modifierGroups);
    },
    [modifierGroups, products],
  );
  const productHasModifiers = useCallback(
    (product: CartLine["product"]) => productGroups(product).length > 0,
    [productGroups],
  );

  /**
   * Tambah dari grid/scan/cari; jelaskan bila tidak bisa (stok habis / sudah maks).
   * Produk bertopping membuka panel Pilih Topping (qty dari pengali pencarian).
   */
  const handleAdd = (
    product: InventoryProduct | CartLine["product"],
    amount = 1,
    anchor: HTMLElement | null = null,
  ) => {
    if (!allowsDecimalQty(product.unit) && !Number.isInteger(amount)) {
      notify(`${product.name} bersatuan ${product.unit}, jumlah tidak bisa pecahan.`, "warning");
      return false;
    }
    if (product.stock <= 0) {
      notify(`${product.name} stoknya habis.`, "warning");
      return false;
    }
    if (getQuantity(product.id) >= product.stock) {
      notify(`Stok ${product.name} tinggal ${formatNumber(product.stock, 2)} ${product.unit}, semuanya sudah di pesanan.`, "warning");
      return false;
    }
    const remaining = product.stock - getQuantity(product.id);
    if (productHasModifiers(product)) {
      setPicker({ mode: "add", productId: product.id, amount, anchor });
      return true;
    }
    addProduct(product, amount);
    if (amount > remaining) {
      notify(
        `Stok ${product.name} tinggal ${formatNumber(product.stock, 2)} ${product.unit}; jumlah diatur ke ${formatNumber(product.stock, 2)}.`,
        "warning",
      );
    }
    return true;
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

    const resumedBill = loadOpenBills().find((bill) => bill.id === getActiveOpenBillId());
    if (resumedBill) {
      const message = `Open Bill ${resumedBill.customerName.trim() || "tanpa nama"} dilanjutkan.`;
      notify(dropped
        ? `${message} ${dropped} barang sudah habis dan tidak dimasukkan ke pesanan.`
        : message, dropped ? "warning" : "neutral");
      focusSearchAfterBill();
    } else if (dropped) {
      notify(`${dropped} barang pada Open Bill ini sudah habis dan tidak dimasukkan ke pesanan.`, "warning");
    }
  }, [notify, focusSearchAfterBill]);

  const discountLine = discountTargetId ? getLine(discountTargetId) : undefined;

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
        paymentSettledRef.current = false;
        setPaymentOpen(true);
      }
    };

    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [scannerOpen, lines.length]);

  // "?" (Shift+/) membuka daftar pintasan selama tidak ada dialog lain:
  // di luar isian, atau di kolom cari yang masih kosong (F6). Bila kolom cari
  // sudah berisi teks, "?" tetap diketik seperti biasa.
  useEffect(() => {
    const handleHelp = (event: KeyboardEvent) => {
      if (event.key !== "?" || event.ctrlKey || event.metaKey || event.altKey) return;
      if (isDialogOpen()) return;
      const target = event.target as HTMLElement | null;
      const isTyping =
        target !== null &&
        (target.isContentEditable ||
          target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT");
      const isEmptySearch =
        target instanceof HTMLInputElement &&
        target.dataset.productSearch !== undefined &&
        target.value === "";
      if (isTyping && !isEmptySearch) return;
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

  // Kategori dihapus/diganti di perangkat lain: kembali ke "Semua" agar daftar tidak kosong.
  const effectiveCategory = categories.some((category) => category.id === activeCategory)
    ? activeCategory
    : "all";

  const categoryProducts = useMemo(
    () =>
      sellableProducts.filter(
        (product) => effectiveCategory === "all" || product.categoryId === effectiveCategory,
      ),
    [effectiveCategory, sellableProducts],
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
      triggerSync();
      notify(
        customerName
          ? `Open Bill untuk ${customerName} diperbarui.`
          : "Open Bill diperbarui.",
      );
    } else {
      addOpenBill(bill);
      triggerSync();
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
    paymentSettledRef.current = true;
    // F7: kurangi stok lokal (persisted) sesuai qty terjual, tidak menyentuh sync queue.
    lines.forEach((line) => {
      decrementProductStock(line.product.id, line.qty);
    });

    enqueueSyncItem("transaction", {
      id: createTransactionId(),
      // Identitas pembuat disimpan di antrean; server mempertahankannya hanya
      // bila pengguna ini memang terdaftar di toko yang sama.
      cashierName: currentUser.name,
      ...(session?.user.id ? { userId: session.user.id } : {}),
      number: result.number,
      method: result.method,
      methodLabel: result.methodLabel,
      total: result.total,
      cashReceived: result.cashReceived,
      change: result.change,
      // Rincian per metode (juga untuk pembayaran split); dibaca sync-engine.
      payments: result.payments.map((part) => ({
        method: part.method,
        amount: part.amount,
        tenderedAmount: part.tenderedAmount,
        changeAmount: part.changeAmount,
      })),
      itemCount,
      paidAt: result.paidAt,
      ...(activeBillId
        ? { openBillId: activeBillId, customerName: activeBill?.customerName ?? "" }
        : {}),
      // `price` = harga DASAR; topping dikirim sebagai snapshot `modifiers` (kontrak unit_price).
      items: lines.map((line) => ({
        productId: line.product.id,
        name: line.product.name,
        qty: line.qty,
        price: line.product.price,
        unitName: line.product.unit,
        discount: line.discount ?? null,
        modifiers: line.modifiers ?? [],
      })),
      orderDiscount: orderDiscount ?? null,
    });

    // Bila bill aktif ikut dibayar: tandai tuntas (hapus dari daftar open bill).
    // Penyelesaian di server lewat transaksi ber-open_bill_id, jadi tidak perlu antrean hapus.
    if (activeBillId) {
      removeOpenBill(activeBillId, { enqueue: false });
      setToastTone("success");
      setToast(
        `Open Bill${activeBill?.customerName.trim() ? ` ${activeBill.customerName.trim()}` : ""} selesai dibayar.`,
      );
    }
    triggerSync();
    detachActiveBill();
    setToastAction(null);
    setProducts(loadInventoryProducts());
    clearCart();
  };

  // Panel dari pencarian/scan (tanpa kartu pemicu): fokus kembali ke pencarian.
  const pickerRef = useRef(picker);
  pickerRef.current = picker;
  const closePicker = useCallback(() => {
    const current = pickerRef.current;
    if (current && current.mode === "add" && !current.anchor) {
      setSearchFocusSignal((signal) => signal + 1);
    }
    setPicker(null);
  }, []);

  // Data panel dari state terkini (stok & grup bisa berubah selama panel terbuka).
  const pickerView = useMemo(() => {
    if (!picker) return null;
    if (picker.mode === "add") {
      const product = sellableProducts.find((candidate) => candidate.id === picker.productId);
      if (!product) return null;
      const groups = productGroups(product);
      if (groups.length === 0) return null;
      return {
        key: `add-${product.id}`,
        mode: "add" as const,
        product,
        groups,
        initialModifiers: undefined,
        initialQty: picker.amount,
        maxQty: product.stock - getQuantity(product.id),
        anchor: picker.anchor,
      };
    }
    const line = getLine(picker.lineKey);
    if (!line) return null;
    const product = products.find((candidate) => candidate.id === line.product.id) ?? line.product;
    return {
      key: `edit-${picker.lineKey}`,
      mode: "edit" as const,
      product: line.product,
      groups: resolveProductGroups(product.modifierGroupIds, modifierGroups),
      initialModifiers: line.modifiers ?? [],
      initialQty: line.qty,
      maxQty: line.product.stock - productQtyInLines(lines, line.product.id, picker.lineKey),
      anchor: picker.anchor,
    };
    // getLine/getQuantity diturunkan dari `lines`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [picker, sellableProducts, products, productGroups, modifierGroups, lines]);

  // Baris/produk yang sedang dipilih hilang (mis. Urungkan/sinkron): tutup panel.
  useEffect(() => {
    if (picker && !pickerView) setPicker(null);
  }, [picker, pickerView]);

  const handlePickerSubmit = (modifiers: SelectedModifier[], qty: number) => {
    if (!pickerView) return;
    if (pickerView.mode === "add") {
      addProduct(pickerView.product, qty, modifiers);
    } else if (picker?.mode === "edit") {
      updateLineModifiers(picker.lineKey, modifiers, qty);
    }
    closePicker();
  };

  const activeBillName = activeBill && lines.length > 0 ? activeBill.customerName.trim() : null;

  const cartProps = {
    lines,
    subtotal,
    discountTotal,
    orderDiscountAmount,
    orderDiscount,
    total,
    itemCount,
    activeBillName,
    updatingBill: activeBillId !== null,
    onLeaveBill: handleDetachRequest,
    onClear: handleClearCart,
    onIncrease: (lineKey: string) => {
      const clamped = increaseQuantity(lineKey);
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
    onFractionRejected: (name: string, unit: string) =>
      notify(`${name} bersatuan ${unit}, jumlah tidak bisa pecahan.`, "warning"),
    onEditDiscount: setDiscountTargetId,
    onEditModifiers: (lineKey: string, anchor: HTMLElement | null) =>
      setPicker({ mode: "edit", lineKey, anchor }),
    onEditOrderDiscount: () => setOrderDiscountOpen(true),
    onSaveBill: () => setSaveBillOpen(true),
    onLineRemoved: () => setSearchFocusSignal((current) => current + 1),
    onPay: () => {
      setSheetOpen(false);
      paymentSettledRef.current = false;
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
            categories={categories}
            activeCategory={effectiveCategory}
            onCategoryChange={setActiveCategory}
            getQuantity={getQuantity}
            onAdd={handleAdd}
            hasModifiers={productHasModifiers}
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
              sheetTriggerRef.current = event.currentTarget;
              setSheetOpen(true);
            }}
            disabled={lines.length === 0}
            data-order-trigger
            aria-label={`Lihat pesanan: ${formatNumber(itemCount)} barang, total ${formatRupiah(total)}`}
            className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-[6px] px-2 text-left transition-colors hover:bg-surface-muted disabled:cursor-default disabled:hover:bg-transparent"
          >
            <span className="min-w-0">
              <span className="block text-[13px] text-muted tabular" aria-live="polite">
                {lines.length === 0 ? "Pesanan kosong" : `${formatNumber(itemCount)} barang`}
              </span>
              <span className="block whitespace-nowrap text-[clamp(20px,5.6vw,22px)] font-bold leading-tight tabular">
                {formatRupiah(total)}
              </span>
            </span>
            {lines.length > 0 && <ChevronUp className="size-5 shrink-0 text-muted" aria-hidden />}
          </button>
          <button
            type="button"
            onClick={() => {
              paymentSettledRef.current = false;
              setPaymentOpen(true);
            }}
            disabled={lines.length === 0}
            data-pay-trigger
            className="h-14 min-w-[40%] basis-auto shrink-0 rounded-[6px] bg-brand px-4 text-[18px] font-bold text-on-brand transition-colors hover:bg-brand-strong disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-muted"
          >
            Bayar
          </button>
        </div>
      </div>

      {sheetOpen && (
        <CartSheet onClose={closeSheet}>
          <CartPanel {...cartProps} variant="sheet" onCloseSheet={closeSheet} />
        </CartSheet>
      )}

      {scannerOpen && (
        <BarcodeScanner
          products={sellableProducts}
          getQuantity={getQuantity}
          onAdd={(product) => {
            if (productHasModifiers(product)) {
              // Scan produk bertopping: tutup scanner, pilih topping di panel yang sama.
              setScannerOpen(false);
              setPicker({ mode: "add", productId: product.id, amount: 1, anchor: null });
              return "picker";
            }
            addProduct(product);
          }}
          onClose={closeScanner}
        />
      )}

      {discountLine && (
        <DiscountModal
          line={discountLine}
          onClose={() => setDiscountTargetId(null)}
          onSave={(discount) => {
            setLineDiscount(cartLineKey(discountLine), discount);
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
            if (paymentSettledRef.current) {
              // F7: selesai bayar → kembali ke pencarian (siap scan pembeli berikutnya).
              paymentSettledRef.current = false;
              setSearchFocusSignal((current) => current + 1);
              return;
            }
            // F7: batal → fokus kembali ke tombol Bayar yang terlihat (panel desktop
            // atau bar bawah HP; termasuk bila dibuka lewat F9 atau dari lembar Pesanan).
            window.setTimeout(() => {
              const trigger = Array.from(
                document.querySelectorAll<HTMLButtonElement>("[data-pay-trigger]"),
              ).find((element) => element.getClientRects().length > 0 && !element.disabled);
              trigger?.focus();
            }, 0);
          }}
          onNextSale={(firstChar) => {
            // Ketikan/scan pertama pembeli berikutnya di layar sukses: jangan
            // hilang — tutup layar dan mulai pencarian dengan huruf itu.
            setPaymentOpen(false);
            paymentSettledRef.current = false;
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
          isUpdating={activeBillId !== null}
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

      {pickerView && (
        <ModifierPicker
          key={pickerView.key}
          productName={pickerView.product.name}
          basePrice={pickerView.product.price}
          unit={pickerView.product.unit}
          groups={pickerView.groups}
          initialModifiers={pickerView.initialModifiers}
          initialQty={pickerView.initialQty}
          maxQty={pickerView.maxQty}
          anchor={pickerView.anchor}
          submitLabel={pickerView.mode === "edit" ? "Simpan Perubahan" : "Tambah ke Pesanan"}
          availability={{ online, onToggle: setOptionAvailability }}
          onClose={closePicker}
          onSubmit={handlePickerSubmit}
        />
      )}

      {shortcutHelpOpen && <ShortcutHelpDialog onClose={() => setShortcutHelpOpen(false)} />}

      <Toast
        message={toast}
        tone={toastTone}
        action={toastAction ?? undefined}
        actionDisabled={
          sheetOpen ||
          scannerOpen ||
          discountLine !== undefined ||
          orderDiscountOpen ||
          paymentOpen ||
          saveBillOpen ||
          detachConfirmOpen ||
          shortcutHelpOpen ||
          picker !== null
        }
        position="column"
        duration={UNDO_TOAST_MS}
        onExpire={dismissToast}
      />
    </div>
  );
}

/** Lembar bawah berisi panel Pesanan untuk layar di bawah 1024px. */
function CartSheet({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  // F4: kembalikan fokus ke pemicu hanya lewat onClose (Esc/X/backdrop), bukan
  // saat lembar ditutup karena Pembayaran dibuka.
  const sheetRef = useFocusTrap<HTMLDivElement>({ restoreFocus: false });

  useEffect(() => {
    sheetRef.current?.querySelector<HTMLElement>("h2")?.focus();
  }, [sheetRef]);

  useEffect(() => {
    const releaseScrollLock = lockBodyScroll();
    const handleKeyDown = (event: KeyboardEvent) => {
      // Ada dialog lain di atas lembar ini (mis. Diskon): biarkan Esc menutup itu saja.
      if (event.key === "Escape" && document.querySelectorAll('[aria-modal="true"]').length <= 1) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      releaseScrollLock();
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
