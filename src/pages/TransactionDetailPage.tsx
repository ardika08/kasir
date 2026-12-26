import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ArrowLeft, Ban, ReceiptText } from "lucide-react";
import { Link, useLocation, useParams } from "react-router-dom";
import PaymentMethodLabel, {
  paymentMethodOptions,
} from "../components/transactions/PaymentMethodLabel";
import StatusBadge from "../components/transactions/StatusBadge";
import SyncStatusBadge from "../components/transactions/SyncStatusBadge";
import VoidTransactionDialog from "../components/transactions/VoidTransactionDialog";
import Toast from "../components/ui/Toast";
import { useCurrentUser } from "../context/CurrentUserContext";
import { useSyncQueue } from "../hooks/useSyncQueue";
import { ApiError } from "../lib/api";
import {
  formatDateTime,
  formatNumber,
  formatQty,
  formatQuantities,
  formatRupiah,
} from "../lib/format";
import { modifiersInlineLabel } from "../lib/modifiers";
import { useOnlineStatus } from "../lib/hooks";
import { translateSyncError } from "../lib/sync-errors";
import {
  describeTransactionError,
  fetchTransactionDetail,
  findLocalQueuedDetail,
  loadCachedDetail,
  saveCachedDetail,
  voidTransaction,
  type TransactionDetail,
} from "../lib/transactions-api";

type DetailState =
  | { kind: "loading" }
  | { kind: "not-found" }
  | { kind: "error"; message: string }
  | {
      kind: "ready";
      detail: TransactionDetail;
      source: "local" | "server" | "cache";
      message?: string;
    };

function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line py-2.5 last:border-b-0">
      <dt className="shrink-0 text-[13px] text-muted">{label}</dt>
      <dd className="text-right text-[14px] font-semibold text-foreground">{value}</dd>
    </div>
  );
}

function BackLink() {
  const location = useLocation();
  const state = location.state as { from?: unknown } | null;
  const from = state?.from;
  const target =
    typeof from === "string" && from.startsWith("/riwayat") ? from : "/riwayat";

  return (
    <Link
      to={target}
      className="inline-flex h-11 w-fit items-center gap-1.5 text-[14px] font-medium text-muted transition-colors hover:text-brand"
    >
      <ArrowLeft className="size-4" aria-hidden />
      Riwayat Transaksi
    </Link>
  );
}

function describeVoidError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.kind === "offline") {
      return "Pembatalan membutuhkan koneksi ke server. Sambungkan perangkat lalu coba lagi.";
    }
    if (error.kind === "timeout" || error.kind === "network") {
      return "Tidak dapat terhubung ke server. Pembatalan belum tersimpan.";
    }
    return error.message;
  }

  return "Transaksi gagal dibatalkan.";
}

export default function TransactionDetailPage() {
  const { transactionId } = useParams();
  const { role } = useCurrentUser();
  const online = useOnlineStatus();
  const { items: queueItems } = useSyncQueue();
  const [retryTick, setRetryTick] = useState(0);
  const [state, setState] = useState<DetailState>({ kind: "loading" });
  const [voidOpen, setVoidOpen] = useState(false);
  const [voiding, setVoiding] = useState(false);
  const [voidError, setVoidError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ tone: "success" | "error"; message: string } | null>(
    null,
  );
  const canVoid = role === "owner" || role === "admin";

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3800);
    return () => window.clearTimeout(timer);
  }, [toast]);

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
      setState({ kind: "ready", detail: localDetail, source: "local" });
      return;
    }

    let cancelled = false;
    setState({ kind: "loading" });

    fetchTransactionDetail(transactionId)
      .then((detail) => {
        if (cancelled) return;
        saveCachedDetail(transactionId, detail);
        setState({ kind: "ready", detail, source: "server" });
      })
      .catch((error: unknown) => {
        if (cancelled) return;

        if (error instanceof ApiError && error.status === 404) {
          setState({ kind: "not-found" });
          return;
        }

        const cached = loadCachedDetail(transactionId);
        if (cached.detail) {
          setState({
            kind: "ready",
            detail: cached.detail,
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

  if (state.kind === "loading") {
    return (
      <div className="flex flex-col gap-4">
        <BackLink />
        <div
          className="border border-line bg-surface px-6 py-16 text-center"
          role="status"
        >
          <p className="text-[15px] font-medium text-muted">Memuat transaksi…</p>
        </div>
      </div>
    );
  }

  if (state.kind === "not-found") {
    return (
      <div className="flex flex-col gap-4">
        <BackLink />

        <div className="border border-line bg-surface px-6 py-16 text-center">
          <p className="text-[16px] font-semibold">Transaksi tidak ditemukan</p>
          <p className="mx-auto mt-1 max-w-sm text-[14px] leading-relaxed text-muted">
            Transaksi ini mungkin sudah dihapus atau tautannya tidak valid.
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
        <BackLink />

        <div className="border border-line bg-surface px-6 py-16 text-center">
          <p className="text-[16px] font-semibold">Tidak dapat memuat transaksi</p>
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

  const { detail: transaction, source, message } = state;
  const isFailedSync = transaction.syncState === "failed";
  const quantitiesText = formatQuantities(transaction.quantities);
  const itemDiscountTotal = Math.max(
    0,
    transaction.itemDiscountTotal ??
      transaction.discountTotal - transaction.orderDiscountAmount,
  );
  const orderDiscountAmount = Math.max(0, transaction.orderDiscountAmount);
  const voidDisabledReason =
    transaction.status === "open"
      ? "Open Bill belum dibayar dan tidak dapat dibatalkan."
      : transaction.isLocal
        ? "Transaksi yang belum tersinkron ke server tidak dapat dibatalkan."
        : !online
          ? "Pembatalan membutuhkan koneksi ke server. Sambungkan perangkat lalu coba lagi."
          : null;

  const handleVoid = async (reason: string) => {
    if (!transactionId || voiding) return;

    setVoiding(true);
    setVoidError(null);
    try {
      const updated = await voidTransaction(transactionId, reason);
      saveCachedDetail(transactionId, updated);
      setState({ kind: "ready", detail: updated, source: "server" });
      setVoidOpen(false);
      setToast({
        tone: "success",
        message: "Transaksi dibatalkan. Stok produk sudah dikembalikan.",
      });
    } catch (error) {
      setVoidError(describeVoidError(error));
    } finally {
      setVoiding(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <BackLink />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[22px] font-bold tracking-tight">Detail Transaksi</h1>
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
          {transaction.status !== "open" && (
            <Link
              to={`/riwayat/${transaction.id}/struk`}
              className="inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[15px] font-bold text-on-brand transition-colors hover:bg-brand-strong"
            >
              <ReceiptText className="size-[18px]" aria-hidden />
              {transaction.status === "voided" ? "Struk Pembatalan" : "Struk Digital"}
            </Link>
          )}
          {canVoid && transaction.status !== "voided" && (
            <button
              type="button"
              disabled={voidDisabledReason !== null}
              title={voidDisabledReason ?? undefined}
              onClick={() => {
                setVoidError(null);
                setVoidOpen(true);
              }}
              className="inline-flex h-11 items-center gap-1.5 rounded-[6px] border border-danger/40 px-4 text-[14px] font-semibold text-danger transition-colors hover:bg-danger-soft disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Ban className="size-4" aria-hidden />
              Batalkan Transaksi
            </button>
          )}
        </div>
      </div>

      {canVoid && transaction.status !== "voided" && voidDisabledReason && (
        <p
          role="status"
          className="rounded-[6px] border border-warning/30 bg-warning-soft px-3 py-2.5 text-[13px] leading-relaxed text-muted"
        >
          {voidDisabledReason}
        </p>
      )}

      {transaction.status === "voided" && (
        <section
          aria-label="Pembatalan transaksi"
          className="rounded-[6px] border border-danger/30 bg-danger-soft px-4 py-3"
        >
          <p className="text-[14px] font-bold text-danger">Transaksi Dibatalkan</p>
          <dl className="mt-2 grid gap-x-4 gap-y-1.5 text-[13px] sm:grid-cols-[9.5rem_minmax(0,1fr)]">
            <dt className="text-muted">Dibatalkan oleh</dt>
            <dd className="font-semibold text-foreground">
              {transaction.voidedByName ?? "—"}
            </dd>
            <dt className="text-muted">Waktu pembatalan</dt>
            <dd className="font-semibold text-foreground">
              {transaction.voidedAt ? formatDateTime(transaction.voidedAt) : "—"}
            </dd>
            <dt className="text-muted">Alasan</dt>
            <dd className="font-semibold text-foreground">
              {transaction.voidReason ?? "—"}
            </dd>
          </dl>
          <p className="mt-2 text-[13px] leading-relaxed text-muted">
            Transaksi ini tidak dihitung dalam omzet. Stok produk sudah dikembalikan.
          </p>
        </section>
      )}

      {source === "cache" && (
        <div
          role="status"
          className="rounded-[6px] border border-warning/30 bg-warning-soft px-3 py-2.5"
        >
          <p className="text-[13px] font-semibold text-warning">
            Menampilkan data terakhir tersimpan.
          </p>
          <p className="mt-0.5 text-[13px] leading-relaxed text-muted">
            {message} Data bisa berbeda dari server sampai koneksi pulih.
          </p>
        </div>
      )}

      {transaction.isLocal && (
        <div
          role="status"
          className={[
            "rounded-[6px] border px-3 py-2.5",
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
              ? `${translateSyncError(transaction.syncError)} Transaksi tetap tersimpan di perangkat ini.`
              : "Transaksi tersimpan di perangkat dan akan dikirim otomatis saat terhubung ke server."}
          </p>
        </div>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <section
            aria-label="Informasi transaksi"
            className="border border-line bg-surface px-4 py-3"
          >
            <h2 className="text-[14px] font-bold text-foreground">Informasi Transaksi</h2>
            <dl className="mt-2">
              <InfoRow label="Nomor Transaksi" value={transaction.number} />
              <InfoRow label="Waktu" value={formatDateTime(transaction.occurredAt)} />
              <InfoRow label="Kasir" value={transaction.cashierName ?? "—"} />
              <InfoRow label="Pelanggan" value={transaction.customerName ?? "Umum"} />
              <InfoRow
                label="Jumlah Produk"
                value={`${formatNumber(transaction.productCount)} produk`}
              />
              <InfoRow label="Kuantitas" value={quantitiesText || "—"} />
              <InfoRow
                label="Metode Bayar"
                value={<PaymentMethodLabel methods={transaction.paymentMethods} />}
              />
            </dl>
          </section>

          <section aria-label="Produk transaksi" className="border border-line bg-surface">
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
              <div>
                <h2 className="text-[16px] font-bold leading-tight">Produk Dibeli</h2>
                <p className="mt-0.5 text-[13px] text-muted">
                  {formatNumber(transaction.productCount)} produk
                  {quantitiesText ? ` · ${quantitiesText}` : ""}
                </p>
              </div>
              <ReceiptText className="size-5 text-muted" aria-hidden />
            </div>

            <ul className="divide-y divide-line">
              {transaction.items.map((item, index) => {
                const discount = item.discountAmount;

                return (
                  <li
                    key={`${item.name}-${index}`}
                    className="flex items-start justify-between gap-3 px-4 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-[15px] font-semibold leading-snug">{item.name}</p>
                      {(item.modifiers ?? []).length > 0 && (
                        <p className="text-[13px] leading-snug text-foreground/85">
                          {modifiersInlineLabel(item.modifiers)}
                        </p>
                      )}
                      <p className="mt-0.5 text-[13px] text-muted tabular">
                        {formatQty(item.qty, item.unit)} × {formatRupiah(item.unitPrice)}
                      </p>
                      {discount > 0 && (
                        <p className="mt-0.5 text-[13px] font-semibold text-success tabular">
                          {item.discountType === "percent"
                            ? `Diskon ${formatNumber(item.discountValue ?? 0, 2)}% · −${formatRupiah(discount)}`
                            : `Diskon · −${formatRupiah(discount)}`}
                        </p>
                      )}
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="text-[16px] font-bold tabular">
                        {formatRupiah(item.subtotal)}
                      </p>
                      {discount > 0 && (
                        <p className="text-[13px] text-muted line-through tabular">
                          {formatRupiah(item.grossAmount)}
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        <aside className="flex flex-col gap-4">
          <section
            aria-label="Ringkasan pembayaran"
            className="border border-line bg-surface px-4 py-3"
          >
            <h2 className="text-[14px] font-bold text-foreground">Ringkasan Pembayaran</h2>

            <dl className="mt-2">
              <div className="flex items-center justify-between gap-3 py-2.5">
                <dt className="text-[13px] text-muted">Subtotal</dt>
                <dd className="text-[14px] font-semibold tabular">
                  {formatRupiah(transaction.subtotal)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-2.5">
                <dt className="text-[13px] text-muted">Diskon item</dt>
                <dd className="text-[14px] font-semibold tabular">
                  {itemDiscountTotal > 0 ? (
                    <span className="text-success">
                      −{formatRupiah(itemDiscountTotal)}
                    </span>
                  ) : (
                    "—"
                  )}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-2.5">
                <dt className="text-[13px] text-muted">
                  Diskon pesanan
                  {transaction.orderDiscountType === "percent" &&
                    transaction.orderDiscountValue !== null &&
                    ` (${formatNumber(transaction.orderDiscountValue, 2)}%)`}
                </dt>
                <dd className="text-[14px] font-semibold tabular">
                  {orderDiscountAmount > 0 ? (
                    <span className="text-success">
                      −{formatRupiah(orderDiscountAmount)}
                    </span>
                  ) : (
                    "—"
                  )}
                </dd>
              </div>

              <div className="flex items-end justify-between gap-3 pt-2">
                <dt className="pb-2 text-[16px] font-semibold">Total</dt>
                <dd className="garis-dua text-[22px] font-bold leading-none tabular">
                  {formatRupiah(transaction.total)}
                </dd>
              </div>
            </dl>

            <div className="mt-4 border-t border-line pt-3">
              <p className="text-[12px] font-bold text-muted">Pembayaran</p>

              {transaction.payments.length === 0 ? (
                <div className="mt-2 rounded-[6px] border border-warning/30 bg-warning-soft px-3 py-2.5">
                  <p className="text-[13px] font-semibold text-warning">Belum dibayar</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-muted">
                    Tagihan ini masih tersimpan sebagai Open Bill dan belum dapat
                    dibatalkan.
                  </p>
                </div>
              ) : (
                <div className="mt-2 divide-y divide-line">
                  {transaction.payments.map((payment, index) => {
                    const option = paymentMethodOptions[payment.method];
                    const Icon = option.icon;
                    const isCash = payment.method === "cash";

                    return (
                      <div key={`${payment.method}-${index}`} className="py-1">
                        <div className="flex items-center justify-between gap-2 py-1">
                          <span className="inline-flex items-center gap-1.5 text-[14px] text-muted">
                            <Icon className="size-4" strokeWidth={1.8} aria-hidden />
                            {option.label}
                          </span>
                          <span className="text-[14px] font-semibold tabular">
                            {formatRupiah(payment.amount)}
                          </span>
                        </div>

                        {isCash && payment.tenderedAmount !== null && (
                          <div className="flex items-center justify-between gap-2 py-1 pl-5 text-[14px] text-muted">
                            <span>Uang diterima</span>
                            <span className="font-semibold tabular">
                              {formatRupiah(payment.tenderedAmount)}
                            </span>
                          </div>
                        )}

                        {isCash && payment.changeAmount > 0 && (
                          <div className="flex items-center justify-between gap-2 py-1 pl-5 text-[14px] text-muted">
                            <span>Kembalian</span>
                            <span className="font-semibold text-success tabular">
                              {formatRupiah(payment.changeAmount)}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {transaction.status === "voided" && transaction.payments.length > 0 && (
              <p className="mt-2 text-[13px] leading-relaxed text-muted">
                Pembayaran di atas tidak berlaku karena transaksi dibatalkan.
              </p>
            )}

            {transaction.status === "open" && (
              <Link
                to="/open-bill"
                className="mt-3 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-[6px] border border-line text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
              >
                Lihat daftar Open Bill
              </Link>
            )}
          </section>

          <section aria-label="Pelanggan" className="border border-line bg-surface px-4 py-3">
            <h2 className="text-[12px] font-bold text-muted">Pelanggan</h2>
            <p className="mt-1.5 text-pretty text-[15px] font-semibold">
              {transaction.customerName ?? "Pelanggan umum"}
            </p>
            <p className="mt-0.5 text-[13px] text-muted">
              {transaction.cashierName
                ? `Dicatat oleh kasir ${transaction.cashierName}`
                : "Nama kasir belum tercatat"}
            </p>
          </section>
        </aside>
      </div>

      {voidOpen && (
        <VoidTransactionDialog
          transactionNumber={transaction.number}
          submitting={voiding}
          error={voidError}
          onClose={() => {
            if (voiding) return;
            setVoidOpen(false);
            setVoidError(null);
          }}
          onConfirm={handleVoid}
        />
      )}

      {toast && <Toast tone={toast.tone} message={toast.message} />}
    </div>
  );
}
