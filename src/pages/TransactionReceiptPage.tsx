import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowLeft, Printer, Share2 } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import ReceiptWatermark from "../components/receipt/ReceiptWatermark";
import { paymentMethodOptions } from "../components/transactions/PaymentMethodLabel";
import StatusBadge from "../components/transactions/StatusBadge";
import SyncStatusBadge from "../components/transactions/SyncStatusBadge";
import Toast from "../components/ui/Toast";
import { useSyncQueue } from "../hooks/useSyncQueue";
import { ApiError } from "../lib/api";
import { copyToClipboard } from "../lib/clipboard";
import { formatDateTime, formatNumber, formatQty, formatRupiah } from "../lib/format";
import { modifierReceiptPrice, modifiersLabel } from "../lib/modifiers";
import { translateSyncError } from "../lib/sync-errors";
import {
  describeTransactionError,
  fetchTransactionReceipt,
  findLocalQueuedDetail,
  loadCachedReceipt,
  mapLocalReceipt,
  saveCachedReceipt,
  type ReceiptData,
} from "../lib/transactions-api";

type ReceiptToast = {
  tone: "success" | "error";
  message: string;
};

type ReceiptState =
  | { kind: "loading" }
  | { kind: "not-found" }
  | { kind: "error"; message: string }
  | {
      kind: "ready";
      receipt: ReceiptData;
      source: "local" | "server" | "cache";
      message?: string;
    };

function buildReceiptText(receipt: ReceiptData): string {
  const { store, transaction, watermark } = receipt;
  const lines: string[] = [`*${store.name}*`];

  if (store.address) lines.push(store.address);
  if (store.phone) lines.push(store.phone);

  lines.push(`No: ${transaction.number}`);
  lines.push(formatDateTime(transaction.occurredAt));
  lines.push(`Kasir: ${transaction.cashierName ?? "—"}`);
  lines.push(`Pelanggan: ${transaction.customerName ?? "Umum"}`);
  lines.push("");

  const itemDiscountTotal = Math.max(
    0,
    transaction.itemDiscountTotal ??
      transaction.discountTotal - transaction.orderDiscountAmount,
  );
  const orderDiscountAmount = Math.max(0, transaction.orderDiscountAmount);

  transaction.items.forEach((item) => {
    lines.push(item.name);
    const toppings = modifiersLabel(item.modifiers);
    if (toppings) lines.push(`  + ${toppings}`);
    lines.push(
      `  ${formatQty(item.qty, item.unit)} × ${formatRupiah(item.unitPrice)} = ${formatRupiah(item.grossAmount)}`,
    );
    if (item.discountAmount > 0) {
      const percent =
        item.discountType === "percent" && item.discountValue !== null
          ? ` ${formatNumber(item.discountValue, 2)}%`
          : "";
      lines.push(`  Potongan${percent} −${formatRupiah(item.discountAmount)}`);
    }
  });

  lines.push("");
  lines.push(`Subtotal: ${formatRupiah(transaction.subtotal)}`);
  if (itemDiscountTotal > 0) {
    lines.push(`Diskon item: −${formatRupiah(itemDiscountTotal)}`);
  }
  if (orderDiscountAmount > 0) {
    const percent =
      transaction.orderDiscountType === "percent" &&
      transaction.orderDiscountValue !== null
        ? ` (${formatNumber(transaction.orderDiscountValue, 2)}%)`
        : "";
    lines.push(`Diskon pesanan${percent}: −${formatRupiah(orderDiscountAmount)}`);
  }
  lines.push(`Total: ${formatRupiah(transaction.total)}`);

  if (transaction.status === "voided") {
    lines.push("Status: DIBATALKAN");
    if (transaction.voidedByName) lines.push(`Dibatalkan oleh: ${transaction.voidedByName}`);
    if (transaction.voidedAt) lines.push(`Waktu pembatalan: ${formatDateTime(transaction.voidedAt)}`);
    if (transaction.voidReason) lines.push(`Alasan: ${transaction.voidReason}`);
  }

  if (transaction.payments.length === 0) {
    if (transaction.status !== "voided") lines.push("Status: BELUM DIBAYAR");
  } else {
    transaction.payments.forEach((payment) => {
      const label = paymentMethodOptions[payment.method].label;
      lines.push(`Bayar (${label}): ${formatRupiah(payment.amount)}`);

      if (payment.method === "cash") {
        if (payment.tenderedAmount !== null) {
          lines.push(`Uang diterima: ${formatRupiah(payment.tenderedAmount)}`);
        }
        if (payment.changeAmount > 0) {
          lines.push(`Kembalian: ${formatRupiah(payment.changeAmount)}`);
        }
      }
    });
  }

  lines.push("");
  lines.push("Terima kasih sudah berbelanja!");

  if (watermark) {
    lines.push(`${watermark.brand} — ${watermark.tagline}`);
  }

  return lines.join("\n");
}

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-black/70">{label}</span>
      <span className="text-right font-semibold text-black tabular">{value}</span>
    </div>
  );
}

function receiptRow(
  key: string,
  label: ReactNode,
  value: ReactNode,
) {
  return (
    <div key={key} className="flex items-center justify-between gap-3 text-black/70">
      <dt>{label}</dt>
      <dd className="text-right font-semibold text-black tabular">{value}</dd>
    </div>
  );
}

export default function TransactionReceiptPage() {
  const { transactionId } = useParams();
  const { items: queueItems } = useSyncQueue();
  const [toast, setToast] = useState<ReceiptToast | null>(null);
  const [retryTick, setRetryTick] = useState(0);
  const [state, setState] = useState<ReceiptState>({ kind: "loading" });

  const localDetail = useMemo(
    () => (transactionId ? findLocalQueuedDetail(transactionId, queueItems) : null),
    [queueItems, transactionId],
  );
  const hasLocalDetail = localDetail !== null;

  useEffect(() => {
    if (!transactionId) {
      setState({ kind: "not-found" });
      return;
    }

    if (localDetail) {
      setState({ kind: "ready", receipt: mapLocalReceipt(localDetail), source: "local" });
      return;
    }

    let cancelled = false;
    setState({ kind: "loading" });

    fetchTransactionReceipt(transactionId)
      .then((receipt) => {
        if (cancelled) return;
        saveCachedReceipt(transactionId, receipt);
        setState({ kind: "ready", receipt, source: "server" });
      })
      .catch((error: unknown) => {
        if (cancelled) return;

        if (error instanceof ApiError && error.status === 404) {
          setState({ kind: "not-found" });
          return;
        }

        const cached = loadCachedReceipt(transactionId);
        if (cached.receipt) {
          setState({
            kind: "ready",
            receipt: cached.receipt,
            source: "cache",
            message: describeTransactionError(error),
          });
          return;
        }

        setState({ kind: "error", message: describeTransactionError(error) });
      });

    return () => {
      cancelled = true;
    };
  }, [transactionId, hasLocalDetail, localDetail, retryTick]);

  useEffect(() => {
    if (!toast) return;

    const timer = window.setTimeout(() => setToast(null), 3800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  if (state.kind === "loading") {
    return (
      <div className="flex flex-col gap-4">
        <Link
          to="/riwayat"
          className="inline-flex h-11 w-fit items-center gap-1.5 text-[14px] font-medium text-muted transition-colors hover:text-brand"
        >
          <ArrowLeft className="size-4" />
          Riwayat Transaksi
        </Link>
        <div
          className="border border-line bg-surface px-6 py-16 text-center"
          role="status"
        >
          <p className="text-[15px] font-medium text-muted">Memuat struk…</p>
        </div>
      </div>
    );
  }

  if (state.kind === "not-found") {
    return (
      <div className="flex flex-col gap-4">
        <Link
          to="/riwayat"
          className="inline-flex h-11 w-fit items-center gap-1.5 text-[14px] font-medium text-muted transition-colors hover:text-brand"
        >
          <ArrowLeft className="size-4" />
          Riwayat Transaksi
        </Link>

        <div className="border border-line bg-surface px-6 py-16 text-center">
          <p className="text-[16px] font-semibold">Struk tidak ditemukan</p>
          <p className="mx-auto mt-1 max-w-sm text-[14px] leading-relaxed text-muted">
            Transaksi untuk struk ini tidak tersedia atau sudah dihapus.
          </p>
          <Link
            to="/riwayat"
            className="mt-4 inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[15px] font-bold text-on-brand transition-colors hover:bg-brand-strong"
          >
            <ArrowLeft className="size-[18px]" aria-hidden />
            Kembali ke Riwayat
          </Link>
        </div>
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div className="flex flex-col gap-4">
        <Link
          to="/riwayat"
          className="inline-flex h-11 w-fit items-center gap-1.5 text-[14px] font-medium text-muted transition-colors hover:text-brand"
        >
          <ArrowLeft className="size-4" />
          Riwayat Transaksi
        </Link>

        <div className="border border-line bg-surface px-6 py-16 text-center">
          <p className="text-[16px] font-semibold">Tidak dapat memuat struk</p>
          <p className="mx-auto mt-1 max-w-sm text-[14px] leading-relaxed text-muted">
            {state.message} Periksa koneksi ke server lalu coba lagi.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setRetryTick((tick) => tick + 1)}
              className="inline-flex h-11 items-center rounded-[6px] bg-brand px-4 text-[14px] font-bold text-on-brand transition-colors hover:bg-brand-strong"
            >
              Coba lagi
            </button>
            <Link
              to="/riwayat"
              className="inline-flex h-11 items-center gap-1.5 rounded-[6px] border border-line px-4 text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
            >
              <ArrowLeft className="size-4" aria-hidden />
              Kembali ke Riwayat
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const { receipt, source, message } = state;
  const { store, transaction, watermark } = receipt;
  const isLocal = transaction.isLocal;
  const isFailedSync = transaction.syncState === "failed";
  const receiptWidthClass =
    store.receiptWidth === "58mm"
      ? "max-w-[260px] receipt-58mm"
      : "max-w-[360px] receipt-80mm";

  const handleShare = async () => {
    const text = buildReceiptText(receipt);

    try {
      if (typeof navigator.share === "function") {
        await navigator.share({
          title: `Struk ${transaction.number}`,
          text,
        });
        setToast({ tone: "success", message: "Struk berhasil dibagikan." });
        return;
      }

      await copyToClipboard(text);
      setToast({ tone: "success", message: "Struk disalin ke clipboard." });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;

      try {
        await copyToClipboard(text);
        setToast({ tone: "success", message: "Struk disalin ke clipboard." });
      } catch {
        setToast({ tone: "error", message: "Struk gagal dibagikan. Coba lagi." });
      }
    }
  };

  const handlePrint = () => {
    window.print();
    setToast({ tone: "success", message: "Dialog cetak dibuka." });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="print-hide flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            to={`/riwayat/${transaction.id}`}
            className="inline-flex h-11 w-fit items-center gap-1.5 text-[14px] font-medium text-muted transition-colors hover:text-brand"
          >
            <ArrowLeft className="size-4" />
            Detail Transaksi
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <h1 className="text-[22px] font-bold tracking-tight">Struk Digital</h1>
            {transaction.syncState !== "synced" ? (
              <SyncStatusBadge state={transaction.syncState} />
            ) : (
              <StatusBadge status={transaction.status} />
            )}
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[14px] text-muted">
            <span className="font-semibold text-brand tabular">{transaction.number}</span>
            <span aria-hidden>·</span>
            <span>{formatDateTime(transaction.occurredAt)}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex h-11 items-center gap-1.5 rounded-[6px] border border-line px-4 text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
          >
            <Printer className="size-4" aria-hidden />
            Cetak
          </button>
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[15px] font-bold text-on-brand transition-colors hover:bg-brand-strong"
          >
            <Share2 className="size-[18px]" aria-hidden />
            Bagikan
          </button>
        </div>
      </div>

      {source === "cache" && (
        <div
          role="status"
          className="print-hide rounded-[6px] border border-warning/30 bg-warning-soft px-3 py-2.5"
        >
          <p className="text-[13px] font-semibold text-warning">
            Menampilkan data terakhir tersimpan.
          </p>
          <p className="mt-0.5 text-[13px] leading-relaxed text-muted">
            {message} Data bisa berbeda dari server sampai koneksi pulih.
          </p>
        </div>
      )}

      {isLocal && (
        <div
          role="status"
          className={[
            "print-hide rounded-[6px] border px-3 py-2.5",
            isFailedSync
              ? "border-danger/30 bg-danger-soft"
              : "border-warning/30 bg-warning-soft",
          ].join(" ")}
        >
          <p
            className={[
              "text-[13px] font-semibold",
              isFailedSync ? "text-danger" : "text-warning",
            ].join(" ")}
          >
            {isFailedSync ? "Gagal terkirim ke server" : "Belum terkirim ke server"}
          </p>
          <p className="mt-0.5 text-[13px] leading-relaxed text-muted">
            {isFailedSync
              ? `${translateSyncError(transaction.syncError)} Struk ini dibuat dari data di perangkat.`
              : "Struk ini dibuat dari data di perangkat dan akan memakai identitas toko terbaru setelah terkirim."}
          </p>
        </div>
      )}

      <div className="print-hide mb-1 mx-auto w-full max-w-[360px] rounded-[6px] border border-muted/40 bg-surface-muted/40 px-3 py-2 text-center text-[13px] text-muted">
        Pratinjau struk — gunakan Cetak untuk mencetak di kertas thermal.
      </div>

      <div
        className={`print-receipt mx-auto w-full ${receiptWidthClass} border border-line bg-white p-4 text-black`}
      >
        <div className="text-center">
          <span className="mx-auto grid size-10 place-items-center rounded-[6px] bg-brand text-[13px] font-bold text-on-brand print:grayscale">
            {store.initials}
          </span>
          <p className="mt-2 text-[15px] font-bold tracking-tight">{store.name}</p>
          {store.address && <p className="mt-0.5 text-[12px] text-slate-600">{store.address}</p>}
          {store.phone && <p className="text-[12px] text-slate-600">{store.phone}</p>}
        </div>

        <div className="my-2.5 border-t border-dashed border-black/40" />

        <p className="text-center text-[13px] font-bold tracking-[0.1em] text-black">
          Struk Pembayaran
        </p>

        {transaction.status !== "completed" && (
          <p className="mt-2 rounded-[4px] border border-black/60 py-1 text-center text-[12px] font-bold uppercase tracking-[0.08em] text-black">
            {transaction.status === "voided" ? "Dibatalkan" : "Belum Dibayar"}
          </p>
        )}

        {transaction.status === "voided" && (
          <div className="mt-2 space-y-0.5 rounded-[4px] border border-black/25 px-2 py-1.5 text-[12px] text-black/75">
            {transaction.voidedByName && (
              <p>Dibatalkan oleh: {transaction.voidedByName}</p>
            )}
            {transaction.voidedAt && (
              <p>Waktu: {formatDateTime(transaction.voidedAt)}</p>
            )}
            {transaction.voidReason && <p>Alasan: {transaction.voidReason}</p>}
          </div>
        )}

        <div className="mt-2.5 space-y-1 text-[13px]">
          <MetaRow label="No" value={transaction.number} />
          <MetaRow label="Tanggal" value={formatDateTime(transaction.occurredAt)} />
          <MetaRow label="Kasir" value={transaction.cashierName ?? "—"} />
          <MetaRow label="Pelanggan" value={transaction.customerName ?? "Umum"} />
        </div>

        <div className="my-3 border-t border-dashed border-slate-300" />

        <ul className="space-y-2">
          {transaction.items.map((item, index) => (
            <li key={`${item.name}-${index}`}>
              <p className="text-[13px] font-semibold text-black">{item.name}</p>
              {(item.modifiers ?? []).map((modifier, modifierIndex) => (
                <div
                  key={`${modifier.optionId}-${modifierIndex}`}
                  className="flex items-baseline justify-between gap-2 pl-2 text-[12px] text-black/70"
                >
                  <span className="min-w-0 break-words">+ {modifier.optionName}</span>
                  {modifier.price > 0 && (
                    <span className="shrink-0 tabular">{modifierReceiptPrice(modifier.price)}</span>
                  )}
                </div>
              ))}
              <div className="mt-0.5 flex items-baseline justify-between gap-2 text-[12px] text-black/70">
                <span className="tabular">
                  {formatQty(item.qty, item.unit)} × {formatRupiah(item.unitPrice)}
                  {item.discountAmount > 0 &&
                    ` · diskon${
                      item.discountType === "percent" && item.discountValue !== null
                        ? ` ${formatNumber(item.discountValue, 2)}%`
                        : ""
                    } −${formatRupiah(item.discountAmount)}`}
                </span>
                <span className="shrink-0 font-semibold text-black tabular">
                  {formatRupiah(item.subtotal)}
                </span>
              </div>
            </li>
          ))}
        </ul>

        <div className="my-2.5 border-t border-dashed border-black/40" />

        <dl className="space-y-1 text-[13px]">
          <div className="flex items-center justify-between text-black/70">
            <dt>Subtotal</dt>
            <dd className="font-semibold text-black tabular">
              {formatRupiah(transaction.subtotal)}
            </dd>
          </div>
          <div className="flex items-center justify-between text-black/70">
            <dt>Diskon item</dt>
            <dd className="font-semibold tabular">
              {Math.max(
                0,
                transaction.itemDiscountTotal ??
                  transaction.discountTotal - transaction.orderDiscountAmount,
              ) > 0
                ? `−${formatRupiah(
                    Math.max(
                      0,
                      transaction.itemDiscountTotal ??
                        transaction.discountTotal - transaction.orderDiscountAmount,
                    ),
                  )}`
                : "—"}
            </dd>
          </div>
          <div className="flex items-center justify-between text-black/70">
            <dt>
              Diskon pesanan
              {transaction.orderDiscountType === "percent" &&
                transaction.orderDiscountValue !== null &&
                ` (${formatNumber(transaction.orderDiscountValue, 2)}%)`}
            </dt>
            <dd className="font-semibold tabular">
              {transaction.orderDiscountAmount > 0
                ? `−${formatRupiah(transaction.orderDiscountAmount)}`
                : "—"}
            </dd>
          </div>
          <div className="garis-dua flex items-end justify-between pt-1.5">
            <dt className="pb-2 text-[14px] font-bold text-black">Total</dt>
            <dd className="text-[18px] font-bold leading-none text-black tabular">
              {formatRupiah(transaction.total)}
            </dd>
          </div>
        </dl>

        <div className="my-2.5 border-t border-dashed border-black/40" />

        <dl className="space-y-1 text-[13px]">
          {transaction.payments.length === 0
            ? receiptRow(
                "unpaid",
                "Status",
                <span className="text-black">
                  {transaction.status === "voided" ? "Dibatalkan" : "Belum dibayar"}
                </span>,
              )
            : transaction.payments.map((payment, index) => (
                <div key={`${payment.method}-${index}`} className="space-y-1">
                  {receiptRow(
                    `${payment.method}-${index}-method`,
                    paymentMethodOptions[payment.method].label,
                    formatRupiah(payment.amount),
                  )}
                  {payment.method === "cash" && payment.tenderedAmount !== null &&
                    receiptRow(
                      `${payment.method}-${index}-tendered`,
                      "Uang diterima",
                      formatRupiah(payment.tenderedAmount),
                    )}
                  {payment.method === "cash" &&
                    payment.changeAmount > 0 &&
                    receiptRow(
                      `${payment.method}-${index}-change`,
                      "Kembalian",
                      formatRupiah(payment.changeAmount),
                    )}
                </div>
              ))}
        </dl>

        {transaction.status === "voided" && transaction.payments.length > 0 && (
          <p className="mt-1.5 text-[12px] text-black/70">
            Pembayaran tidak berlaku karena transaksi dibatalkan.
          </p>
        )}

        <div className="my-2.5 border-t border-dashed border-black/40" />

        <p className="text-center text-[12px] text-black/80">
          Terima kasih telah berbelanja.
        </p>

        <ReceiptWatermark
          hidden={!watermark}
          brand={watermark?.brand}
          tagline={watermark?.tagline}
        />
      </div>

      <p className="print-hide mx-auto max-w-sm text-center text-[13px] leading-relaxed text-muted">
        Struk memakai identitas toko terbaru.{" "}
        {watermark
          ? "Versi gratis menampilkan watermark KasirPro."
          : "Paket berbayar tampil tanpa watermark."}
      </p>

      {toast && <Toast tone={toast.tone} message={toast.message} />}
    </div>
  );
}
