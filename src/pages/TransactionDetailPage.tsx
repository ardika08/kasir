import type { ReactNode } from "react";
import { ArrowLeft, ReceiptText } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import PaymentMethodLabel, {
  paymentMethodOptions,
} from "../components/transactions/PaymentMethodLabel";
import StatusBadge from "../components/transactions/StatusBadge";
import { mockTransactions } from "../data/transactions";
import { formatDateTime, formatNumber, formatRupiah } from "../lib/format";
import { itemDiscountAmount, transactionItemCount } from "../lib/transaction-utils";

function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-line py-2.5 last:border-b-0">
      <dt className="shrink-0 text-[13px] text-muted">{label}</dt>
      <dd className="text-right text-[14px] font-semibold text-foreground">{value}</dd>
    </div>
  );
}

export default function TransactionDetailPage() {
  const { transactionId } = useParams();
  const transaction = mockTransactions.find((item) => item.id === transactionId);

  if (!transaction) {
    return (
      <div className="flex flex-col gap-4">
        <Link
          to="/riwayat"
          className="inline-flex w-fit items-center gap-1.5 text-[14px] font-medium text-muted transition-colors hover:text-brand"
        >
          <ArrowLeft className="size-4" />
          Riwayat Transaksi
        </Link>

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

  const paymentMethod = transaction.payments[0]?.method;
  const tendered = transaction.payments[0]?.tenderedAmount;
  const change = transaction.payments[0]?.changeAmount;

  return (
    <div className="flex flex-col gap-4">
      <Link
        to="/riwayat"
        className="inline-flex w-fit items-center gap-1.5 text-[14px] font-medium text-muted transition-colors hover:text-brand"
      >
        <ArrowLeft className="size-4" />
        Riwayat Transaksi
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[22px] font-bold tracking-tight">Detail Transaksi</h1>
            <StatusBadge status={transaction.status} />
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[14px] text-muted">
            <span className="font-semibold text-brand tabular">{transaction.number}</span>
            <span aria-hidden>·</span>
            <span>{formatDateTime(transaction.occurredAt)}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {transaction.status === "completed" && (
            <Link
              to={`/riwayat/${transaction.id}/struk`}
              className="inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[15px] font-bold text-on-brand transition-colors hover:bg-brand-strong"
            >
              <ReceiptText className="size-[18px]" aria-hidden />
              Struk Digital
            </Link>
          )}
          <Link
            to="/riwayat"
            className="inline-flex h-11 items-center gap-1.5 rounded-[6px] border border-line px-4 text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
          >
            <ArrowLeft className="size-4" aria-hidden />
            Kembali
          </Link>
        </div>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <section aria-label="Informasi transaksi" className="border border-line bg-surface px-4 py-3">
            <h2 className="text-[14px] font-bold text-foreground">Informasi Transaksi</h2>
            <dl className="mt-2">
              <InfoRow label="Nomor Transaksi" value={transaction.number} />
              <InfoRow label="Waktu" value={formatDateTime(transaction.occurredAt)} />
              <InfoRow label="Kasir" value={transaction.cashierName} />
              <InfoRow label="Pelanggan" value={transaction.customerName ?? "Umum"} />
              <InfoRow
                label="Jumlah Item"
                value={`${formatNumber(transactionItemCount(transaction))} item`}
              />
              <InfoRow
                label="Metode Bayar"
                value={<PaymentMethodLabel method={paymentMethod ?? null} />}
              />
            </dl>
          </section>

          <section aria-label="Item transaksi" className="border border-line bg-surface">
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
              <div>
                <h2 className="text-[16px] font-bold leading-tight">Item Dibeli</h2>
                <p className="mt-0.5 text-[13px] text-muted">
                  {formatNumber(transactionItemCount(transaction))} item ·{" "}
                  {transaction.items.length} produk
                </p>
              </div>
              <ReceiptText className="size-5 text-brand" aria-hidden />
            </div>

            <ul className="divide-y divide-line">
              {transaction.items.map((item, index) => {
                const gross = item.qty * item.unitPrice;
                const discount = itemDiscountAmount(item);

                return (
                  <li
                    key={`${item.name}-${index}`}
                    className="flex items-start justify-between gap-3 px-4 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-[15px] font-semibold leading-snug">{item.name}</p>
                      <p className="mt-0.5 text-[13px] text-muted tabular">
                        {formatNumber(item.qty)} × {formatRupiah(item.unitPrice)}
                      </p>
                      {item.discount && (
                        <p className="mt-0.5 text-[13px] font-semibold text-success tabular">
                          {item.discount.type === "percent"
                            ? `Diskon ${item.discount.value}% · −${formatRupiah(discount)}`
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
                          {formatRupiah(gross)}
                        </p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="flex items-center justify-between border-t border-line px-4 py-2.5">
              <span className="text-[13px] text-muted">Subtotal item</span>
              <span className="text-[14px] font-bold tabular">
                {formatRupiah(transaction.subtotal)}
              </span>
            </div>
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
                <dt className="text-[13px] text-muted">Diskon</dt>
                <dd className="text-[14px] font-semibold tabular">
                  {transaction.discountTotal > 0 ? (
                    <span className="text-success">
                      −{formatRupiah(transaction.discountTotal)}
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
                    Tagihan ini masih tersimpan sebagai Open Bill.
                  </p>
                </div>
              ) : (
                <div className="mt-2">
                  {transaction.payments.map((payment) => {
                    const option = paymentMethodOptions[payment.method];
                    const Icon = option.icon;

                    return (
                      <div
                        key={`${payment.method}-${payment.amount}`}
                        className="flex items-center justify-between gap-2 py-2"
                      >
                        <span className="inline-flex items-center gap-1.5 text-[14px] text-muted">
                          <Icon className="size-4" strokeWidth={1.8} aria-hidden />
                          {option.label}
                        </span>
                        <span className="text-[14px] font-semibold tabular">
                          {formatRupiah(payment.amount)}
                        </span>
                      </div>
                    );
                  })}

                  {typeof tendered === "number" && (
                    <div className="flex items-center justify-between gap-2 py-2 text-[14px] text-muted">
                      <span>Uang diterima</span>
                      <span className="font-semibold tabular">
                        {formatRupiah(tendered)}
                      </span>
                    </div>
                  )}

                  {typeof change === "number" && change > 0 && (
                    <div className="flex items-center justify-between gap-2 py-2 text-[14px] text-muted">
                      <span>Kembalian</span>
                      <span className="font-semibold text-success tabular">
                        {formatRupiah(change)}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {transaction.status === "voided" && (
              <p className="mt-3 rounded-[6px] border border-danger/30 bg-danger-soft px-3 py-2 text-[13px] leading-relaxed text-danger">
                Transaksi ini dibatalkan dan tidak dihitung dalam omzet.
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
            <p className="mt-1.5 text-[15px] font-semibold">
              {transaction.customerName ?? "Pelanggan umum"}
            </p>
            <p className="mt-0.5 text-[13px] text-muted">
              Dicatat oleh kasir {transaction.cashierName}
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
