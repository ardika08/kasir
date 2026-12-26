import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  MessageCircle,
  Package,
  Receipt,
  RefreshCw,
  ShoppingCart,
  StickyNote,
  TriangleAlert,
  XCircle,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";
import PaymentModal, { type PaymentResult } from "../components/pos/PaymentModal";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import Toast from "../components/ui/Toast";
import OrderStatusBadge from "../components/wa-order/OrderStatusBadge";
import { useCurrentUser } from "../context/CurrentUserContext";
import { useSyncQueue } from "../hooks/useSyncQueue";
import { ApiError } from "../lib/api";
import type { CartLine } from "../lib/cart";
import { modifiersInlineLabel, modifiersTotal, sanitizeModifiers } from "../lib/modifiers";
import type { SelectedModifier } from "../data/modifiers";
import { formatDateTime, formatNumber, formatQty, formatRupiah, getInitials } from "../lib/format";
import {
  fetchOrder,
  toWhatsAppDigits,
  updateOrderStatus,
  type ApiOrder,
} from "../lib/public-catalog-api";
import { triggerSync } from "../lib/sync-engine";
import { enqueueSyncItem, updateSyncItem } from "../lib/sync-queue";
import { createTransactionId } from "../lib/transaction-utils";

const POLL_INTERVAL_MS = 4000;

type PageState =
  | { status: "loading" }
  | { status: "ready"; order: ApiOrder }
  | { status: "not_found" }
  | { status: "error"; message: string };

function orderItemCount(order: ApiOrder): number {
  if (Array.isArray(order.items) && order.items.length > 0) {
    return order.items.reduce((sum, item) => sum + item.qty, 0);
  }
  return order.item_count ?? 0;
}

/** Harga dasar item pesanan: `base_unit_price` server bila ada, selain itu harga − pilihan. */
function waOrderBasePrice(
  item: { price: number; base_unit_price?: number | null },
  modifiers: SelectedModifier[],
): number {
  const base = Number(item.base_unit_price);
  if (item.base_unit_price !== null && item.base_unit_price !== undefined && Number.isFinite(base)) return base;
  return modifiers.length > 0 ? item.price - modifiersTotal(modifiers) : item.price;
}

export default function WaOrderDetailPage() {
  const { orderId } = useParams();
  const { currentUser, session } = useCurrentUser();
  const { items: queueItems } = useSyncQueue();
  const [state, setState] = useState<PageState>({ status: "loading" });
  const [toast, setToast] = useState<string | null>(null);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const order = state.status === "ready" ? state.order : null;

  const loadOrder = useCallback(
    async (silent = false) => {
      if (!orderId) {
        setState({ status: "not_found" });
        return;
      }

      try {
        const response = await fetchOrder(orderId);
        setState({ status: "ready", order: response.data });
      } catch (caught) {
        if (caught instanceof ApiError && caught.status === 404) {
          setState({ status: "not_found" });
          return;
        }
        if (silent) return;
        setState((current) =>
          current.status === "ready"
            ? current
            : {
                status: "error",
                message:
                  caught instanceof ApiError
                    ? caught.message
                    : "Detail pesanan gagal dimuat.",
              },
        );
      }
    },
    [orderId],
  );

  useEffect(() => {
    setState({ status: "loading" });
    void loadOrder();
  }, [loadOrder]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadOrder(true);
    }, POLL_INTERVAL_MS);
    const handleFocus = () => void loadOrder(true);
    const handleOnline = () => void loadOrder(true);

    window.addEventListener("focus", handleFocus);
    window.addEventListener("online", handleOnline);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("online", handleOnline);
    };
  }, [loadOrder]);

  // Setelah antrean sinkron berubah (mis. transaksi pesanan terkirim), muat ulang status.
  const queueSignature = queueItems
    .filter((item) => item.type === "transaction")
    .map((item) => `${item.id}:${item.status ?? "pending"}`)
    .join("|");

  useEffect(() => {
    if (!orderId || queueSignature === "") return;
    void loadOrder(true);
  }, [orderId, queueSignature, loadOrder]);

  useEffect(() => {
    if (!toast) return;

    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const pendingItem = useMemo(
    () =>
      order
        ? queueItems.find(
            (item) =>
              item.type === "transaction" &&
              item.payload?.orderId === order.id &&
              item.status !== "failed",
          )
        : undefined,
    [order, queueItems],
  );

  const failedItem = useMemo(
    () =>
      order
        ? queueItems.find(
            (item) =>
              item.type === "transaction" &&
              item.payload?.orderId === order.id &&
              item.status === "failed",
          )
        : undefined,
    [order, queueItems],
  );

  const paymentLines = useMemo<CartLine[]>(() => {
    if (!order) return [];

    return order.items.map((item) => {
      const modifiers = sanitizeModifiers(item.modifiers);
      // Harga dasar + snapshot pilihan = harga efektif pesanan (struk menampilkan topping).
      const basePrice = waOrderBasePrice(item, modifiers);
      return {
      product: {
        id: item.product_id ?? item.id ?? order.id,
        name: item.name,
        sku: item.sku ?? "",
        barcode: "",
        price: basePrice,
        stock: item.qty,
        unit: item.unit ?? "pcs",
        categoryId: "",
        emoji: "",
        tint: "",
      },
      qty: item.qty,
      ...(modifiers.length > 0 ? { modifiers } : {}),
    };
    });
  }, [order]);

  if (state.status === "loading") {
    return (
      <div className="flex flex-col gap-4">
        <Link
          to="/wa-order"
          className="inline-flex w-fit items-center gap-1.5 text-[14px] font-medium text-muted transition-colors hover:text-brand"
        >
          <ArrowLeft className="size-4" />
          Pesanan Masuk
        </Link>
        <div className="border border-line bg-surface px-6 py-16 text-center">
          <p className="text-[14px] text-muted" role="status">
            Memuat pesanan...
          </p>
        </div>
      </div>
    );
  }

  if (state.status === "not_found") {
    return (
      <div className="flex flex-col gap-4">
        <Link
          to="/wa-order"
          className="inline-flex w-fit items-center gap-1.5 text-[14px] font-medium text-muted transition-colors hover:text-brand"
        >
          <ArrowLeft className="size-4" />
          Pesanan Masuk
        </Link>

        <div className="border border-line bg-surface px-6 py-16 text-center">
          <Package className="mx-auto size-6 text-muted" aria-hidden />
          <p className="mt-3 text-[16px] font-semibold">Pesanan tidak ditemukan</p>
          <p className="mx-auto mt-1 max-w-sm text-[14px] leading-relaxed text-muted">
            Pesanan ini mungkin milik toko lain atau tautannya tidak valid.
          </p>
          <Link
            to="/wa-order"
            className="mt-5 inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[15px] font-semibold text-on-brand transition-colors hover:bg-brand-strong"
          >
            <ArrowLeft className="size-4" aria-hidden />
            Kembali ke Pesanan
          </Link>
        </div>
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className="flex flex-col gap-4">
        <Link
          to="/wa-order"
          className="inline-flex w-fit items-center gap-1.5 text-[14px] font-medium text-muted transition-colors hover:text-brand"
        >
          <ArrowLeft className="size-4" />
          Pesanan Masuk
        </Link>

        <div className="border border-line bg-surface px-6 py-16 text-center">
          <TriangleAlert className="mx-auto size-6 text-danger" aria-hidden />
          <p className="mt-3 text-[16px] font-semibold">Detail pesanan gagal dimuat</p>
          <p className="mx-auto mt-1 max-w-sm text-[14px] leading-relaxed text-muted" role="alert">
            {state.message}
          </p>
          <button
            type="button"
            onClick={() => {
              setState({ status: "loading" });
              void loadOrder();
            }}
            className="mt-5 inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[15px] font-semibold text-on-brand transition-colors hover:bg-brand-strong"
          >
            <RefreshCw className="size-4" aria-hidden />
            Coba lagi
          </button>
        </div>
      </div>
    );
  }

  const detail = state.order;
  const itemCount = orderItemCount(detail);
  const isCompleted = detail.status === "completed";
  const isCancelled = detail.status === "cancelled";
  const isSyncing = pendingItem !== undefined;
  const waNumber = toWhatsAppDigits(detail.buyer_phone);
  const placedAt = detail.placed_at ?? detail.created_at ?? "";

  const handlePaymentComplete = (result: PaymentResult) => {
    // Cegah transaksi ganda bila tombol terklik ulang atau antrean sudah punya item.
    if (
      detail.transaction_id ||
      detail.status === "completed" ||
      detail.status === "cancelled" ||
      isSyncing ||
      failedItem
    ) {
      setPaymentOpen(false);
      return;
    }

    enqueueSyncItem("transaction", {
      id: createTransactionId(),
      cashierName: currentUser.name,
      ...(session?.user.id ? { userId: session.user.id } : {}),
      number: result.number,
      method: result.method,
      methodLabel: result.methodLabel,
      total: detail.total,
      cashReceived: result.cashReceived,
      change: result.change,
      itemCount,
      paidAt: result.paidAt,
      orderId: detail.id,
      customerName: detail.buyer_name,
      // Server menyalin item & pilihan dari pesanan; antrean menyimpan harga dasar +
      // snapshot pilihan agar tampilan lokal sama dengan kontrak transaksi.
      items: detail.items.map((item) => {
        const modifiers = sanitizeModifiers(item.modifiers);
        return {
          productId: item.product_id ?? item.id ?? detail.id,
          name: item.name,
          qty: item.qty,
          price: waOrderBasePrice(item, modifiers),
          unitName: item.unit ?? "pcs",
          discount: null,
          modifiers,
        };
      }),
    });

    setToast(`Pembayaran ${result.number} dicatat. Pesanan dikirim ke server.`);
    triggerSync();
  };

  const handleRetryFailed = () => {
    if (!failedItem) return;
    updateSyncItem(failedItem.id, {
      status: "pending",
      lastError: undefined,
      failedAt: undefined,
      attempts: 0,
    });
    setToast("Mengirim ulang transaksi pesanan...");
    triggerSync();
  };

  const handleCancelOrder = async () => {
    if (cancelling) return;

    setCancelling(true);
    try {
      const response = await updateOrderStatus(detail.id, "cancelled");
      setState({ status: "ready", order: response.data });
      setToast("Pesanan dibatalkan.");
    } catch (caught) {
      setToast(
        caught instanceof ApiError ? caught.message : "Pesanan gagal dibatalkan.",
      );
    } finally {
      setCancelling(false);
      setConfirmCancel(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <Link
        to="/wa-order"
        className="inline-flex w-fit items-center gap-1.5 text-[14px] font-medium text-muted transition-colors hover:text-brand"
      >
        <ArrowLeft className="size-4" />
        Pesanan Masuk
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[22px] font-bold leading-tight tracking-tight">
              Detail Pesanan
            </h1>
            <OrderStatusBadge status={detail.status} />
          </div>
          <p className="mt-1 text-[13px] text-muted">
            <span className="font-semibold text-foreground">{detail.buyer_name}</span>
            <span className="mx-1.5 text-line">·</span>
            <span className="tabular">{detail.order_number}</span>
            <span className="mx-1.5 text-line">·</span>
            Diterima {formatDateTime(placedAt)}
          </p>
        </div>

        <Link
          to="/wa-order"
          className="inline-flex h-11 items-center gap-1.5 rounded-[6px] border border-line px-4 text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Kembali
        </Link>
      </div>

      {isSyncing && (
        <div className="flex items-start gap-2.5 rounded-[6px] border border-brand/30 bg-brand-soft px-3.5 py-3 text-[13px] leading-relaxed text-brand">
          <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin" aria-hidden />
          <p role="status">
            Pembayaran sudah dicatat di perangkat ini. Pesanan sedang dikirim ke server dan
            akan otomatis selesai begitu tersambung — tidak perlu menekan bayar lagi.
          </p>
        </div>
      )}

      {failedItem && (
        <div className="flex flex-wrap items-start justify-between gap-2.5 rounded-[6px] border border-danger/40 bg-danger-soft px-3.5 py-3">
          <p className="flex items-start gap-2.5 text-[13px] leading-relaxed text-danger">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              Transaksi pesanan gagal disinkronkan
              {failedItem.lastError ? `: ${failedItem.lastError}` : "."}
            </span>
          </p>
          <button
            type="button"
            onClick={handleRetryFailed}
            className="h-11 shrink-0 rounded-[6px] border border-danger/40 bg-surface px-3.5 text-[14px] font-semibold text-danger transition-colors hover:bg-danger-soft"
          >
            Coba lagi
          </button>
        </div>
      )}

      {isCompleted && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-[6px] border border-success/30 bg-success-soft px-3.5 py-3">
          <p className="flex items-start gap-2.5 text-[13px] leading-relaxed text-success">
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              Pesanan selesai dan sudah tercatat sebagai transaksi.
              {detail.transaction_number && (
                <>
                  {" "}
                  Nomor transaksi{" "}
                  <span className="font-semibold">{detail.transaction_number}</span>.
                </>
              )}
            </span>
          </p>
          {detail.transaction_id && (
            <Link
              to={`/riwayat/${detail.transaction_id}`}
              className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-[6px] border border-success/40 bg-surface px-3.5 text-[14px] font-semibold text-success transition-colors hover:bg-success-soft"
            >
              <Receipt className="size-4" aria-hidden />
              Lihat di Riwayat
            </Link>
          )}
        </div>
      )}

      {isCancelled && (
        <div className="flex items-start gap-2.5 rounded-[6px] border border-line bg-surface-muted px-3.5 py-3 text-[13px] leading-relaxed text-muted">
          <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <p>Pesanan ini sudah dibatalkan dan tidak dapat diproses menjadi transaksi.</p>
        </div>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <section aria-label="Rincian pesanan" className="border border-line bg-surface">
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
              <div>
                <h2 className="text-[16px] font-bold leading-tight">Rincian Pesanan</h2>
                <p className="mt-0.5 text-[13px] text-muted">
                  {formatNumber(itemCount, 2)} item · {detail.items.length} produk
                </p>
              </div>
              <Package className="size-5 text-brand" aria-hidden />
            </div>

            <ul className="divide-y divide-line">
              {detail.items.map((item, index) => (
                <li
                  key={item.id ?? `${detail.id}-${item.product_id ?? index}`}
                  className="flex items-start justify-between gap-3 px-4 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold leading-snug">{item.name}</p>
                    {(item.modifiers ?? []).length > 0 && (
                      <p className="text-[13px] leading-snug text-foreground/85">
                        {modifiersInlineLabel(sanitizeModifiers(item.modifiers))}
                      </p>
                    )}
                    <p className="mt-0.5 text-[13px] text-muted tabular">
                      {formatQty(item.qty, item.unit)} · {formatRupiah(item.price)}
                    </p>
                  </div>
                  <p className="shrink-0 text-[15px] font-bold tabular">
                    {formatRupiah(item.subtotal)}
                  </p>
                </li>
              ))}
            </ul>

            <div className="flex items-end justify-between gap-3 border-t border-line px-4 pt-2 pb-6">
              <span className="pb-2 text-[16px] font-semibold">Total Pesanan</span>
              <span className="garis-dua text-[22px] font-bold leading-none tabular">
                {formatRupiah(detail.total)}
              </span>
            </div>
          </section>

          <section aria-label="Catatan pesanan" className="border border-line bg-surface px-4 py-3">
            <h2 className="flex items-center gap-1.5 text-[13px] font-semibold">
              <StickyNote className="size-4 text-muted" aria-hidden />
              Catatan Pembeli
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-foreground">
              {detail.notes || "Tidak ada catatan untuk pesanan ini."}
            </p>
          </section>
        </div>

        <div className="flex flex-col gap-4">
          <section aria-label="Data pembeli" className="border border-line bg-surface px-4 py-3">
            <h2 className="text-[13px] font-semibold">Data Pembeli</h2>
            <div className="mt-3 flex items-center gap-2.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-[6px] bg-brand-soft text-[13px] font-bold text-brand">
                {getInitials(detail.buyer_name)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[15px] font-semibold">{detail.buyer_name}</p>
                <p className="text-[13px] tabular text-muted">{detail.buyer_phone}</p>
              </div>
            </div>

            <a
              href={`https://wa.me/${waNumber}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-[6px] border border-line bg-surface text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
            >
              <MessageCircle className="size-4" aria-hidden />
              Hubungi Pembeli
            </a>
          </section>

          <section aria-label="Aksi pesanan" className="border border-line bg-surface px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[13px] text-muted">Total dibayar</span>
              <span className="text-[18px] font-bold leading-tight tabular">
                {formatRupiah(detail.total)}
              </span>
            </div>

            {isCompleted ? (
              <div className="mt-4 flex h-11 items-center justify-center gap-1.5 rounded-[6px] border border-success/30 bg-success-soft text-[14px] font-semibold text-success">
                <CheckCircle2 className="size-4" aria-hidden />
                Pesanan sudah diproses
              </div>
            ) : isCancelled ? (
              <div className="mt-4 flex h-11 items-center justify-center gap-1.5 rounded-[6px] border border-line bg-surface-muted text-[14px] font-semibold text-muted">
                <XCircle className="size-4" aria-hidden />
                Pesanan dibatalkan
              </div>
            ) : isSyncing ? (
              <div
                className="mt-4 flex h-11 items-center justify-center gap-1.5 rounded-[6px] border border-brand/30 bg-brand-soft text-[14px] font-semibold text-brand"
                role="status"
              >
                <Loader2 className="size-4 animate-spin" aria-hidden />
                Menunggu sinkronisasi...
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setPaymentOpen(true)}
                  disabled={Boolean(failedItem)}
                  className="mt-4 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-[6px] bg-brand px-4 text-[15px] font-semibold text-on-brand transition-colors hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <ShoppingCart className="size-4" aria-hidden />
                  Proses &amp; Bayar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmCancel(true)}
                  disabled={cancelling}
                  className="mt-2 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-[6px] border border-line bg-surface px-4 text-[14px] font-semibold text-danger transition-colors hover:bg-danger-soft disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <XCircle className="size-4" aria-hidden />
                  Batalkan Pesanan
                </button>
              </>
            )}

            <p className="mt-2 text-center text-[13px] leading-relaxed text-muted">
              {isCompleted
                ? "Transaksi tercatat sekali dan stok produk sudah dikurangi."
                : isCancelled
                  ? "Pesanan batal tidak memengaruhi stok maupun transaksi."
                  : "Pembayaran dicatat sebagai transaksi dan pesanan ditandai selesai setelah tersinkron."}
            </p>
          </section>
        </div>
      </div>

      {paymentOpen && order && (
        <PaymentModal
          total={detail.total}
          itemCount={itemCount}
          lines={paymentLines}
          subtotal={detail.subtotal}
          discountTotal={0}
          orderDiscountAmount={0}
          onComplete={handlePaymentComplete}
          onClose={() => setPaymentOpen(false)}
          // Konversi pesanan WA di server mencatat satu metode saja.
          allowSplit={false}
          customerPhone={detail.buyer_phone}
        />
      )}

      {confirmCancel && (
        <ConfirmDialog
          title="Batalkan pesanan?"
          message={`Pesanan ${detail.order_number} atas nama ${detail.buyer_name} akan dibatalkan dan tidak bisa diproses lagi.`}
          confirmLabel="Batalkan Pesanan"
          onConfirm={() => void handleCancelOrder()}
          onClose={() => setConfirmCancel(false)}
        />
      )}

      {toast && <Toast message={toast} />}
    </div>
  );
}
