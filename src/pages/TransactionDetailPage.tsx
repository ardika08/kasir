import type { ReactNode } from "react";
import { ArrowLeft, ReceiptText, TicketPercent } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import PaymentMethodLabel, {
  paymentMethodOptions,
} from "../components/transactions/PaymentMethodLabel";
import StatusBadge from "../components/transactions/StatusBadge";
import {
  mockTransactions,
} from "../data/transactions";
import { formatDateTime, formatNumber, formatRupiah } from "../lib/format";
import { itemDiscountAmount, transactionItemCount } from "../lib/transaction-utils";

function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">
        {label}
      </dt>
      <dd className="mt-1 text-[12.5px] font-medium text-foreground">{value}</dd>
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
          className="inline-flex w-fit items-center gap-1.5 text-[12px] font-medium text-muted transition-colors hover:text-brand"
        >
          <ArrowLeft className="size-3.5" />
          Riwayat Transaksi
        </Link>

        <div className="rounded-2xl border border-line bg-surface px-6 py-16 text-center card-shadow">
          <span className="mx-auto grid size-12 place-items-center rounded-xl bg-surface-muted text-muted">
            <ReceiptText className="size-6" />
          </span>
          <p className="mt-3 text-[13px] font-medium">Transaksi tidak ditemukan</p>
          <p className="mx-auto mt-1 max-w-sm text-[11.5px] leading-relaxed text-muted">
            Transaksi ini mungkin sudah dihapus atau tautannya tidak valid.
          </p>
          <Link
            to="/riwayat"
            className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-3.5 text-[11.5px] font-semibold text-white shadow-sm shadow-brand/25 transition-colors hover:bg-brand-strong"
          >
            <ArrowLeft className="size-3.5" />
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
        className="inline-flex w-fit items-center gap-1.5 text-[12px] font-medium text-muted transition-colors hover:text-brand"
      >
        <ArrowLeft className="size-3.5" />
        Riwayat Transaksi
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[22px] font-semibold tracking-tight md:text-[26px]">
              Detail Transaksi
            </h1>
            <StatusBadge status={transaction.status} />
          </div>
          <p className="mt-1 text-[12px] text-muted md:text-[13px]">
            <span className="font-semibold text-brand tabular">{transaction.number}</span>
            <span className="mx-1.5 text-line">·</span>
            {formatDateTime(transaction.occurredAt)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {transaction.status === "completed" && (
            <Link
              to={`/riwayat/${transaction.id}/struk`}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand px-4 text-[12px] font-semibold text-white shadow-sm shadow-brand/25 transition-colors hover:bg-brand-strong"
            >
              <ReceiptText className="size-4" />
              Struk Digital
            </Link>
          )}
          <Link
            to="/riwayat"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 text-[12px] font-medium text-foreground card-shadow transition-colors hover:border-brand/30 hover:text-brand"
          >
            <ArrowLeft className="size-4" />
            Kembali
          </Link>
        </div>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <section
            aria-label="Informasi transaksi"
            className="rounded-2xl border border-line bg-surface p-4 card-shadow md:p-5"
          >
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">
              Informasi Transaksi
            </p>
            <dl className="mt-3 grid gap-x-4 gap-y-3 sm:grid-cols-2">
              <InfoRow label="Nomor Transaksi" value={transaction.number} />
              <InfoRow label="Waktu" value={formatDateTime(transaction.occurredAt)} />
              <InfoRow label="Kasir" value={transaction.cashierName} />
              <InfoRow label="Pelanggan" value={transaction.customerName ?? "Umum"} />
              <InfoRow label="Jumlah Item" value={`${formatNumber(transactionItemCount(transaction))} item`} />
              <InfoRow
                label="Metode Bayar"
                value={<PaymentMethodLabel method={paymentMethod ?? null} />}
              />
            </dl>
          </section>

          <section
            aria-label="Item transaksi"
            className="overflow-hidden rounded-2xl border border-line bg-surface card-shadow"
          >
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3.5">
              <div>
                <h2 className="text-[13.5px] font-semibold">Item Dibeli</h2>
                <p className="text-[11px] text-muted">
                  {formatNumber(transactionItemCount(transaction))} item · {transaction.items.length} produk
                </p>
              </div>
              <span className="grid size-8 place-items-center rounded-lg bg-brand-soft text-brand">
                <ReceiptText className="size-4" />
              </span>
            </div>

            <ul className="divide-y divide-line">
              {transaction.items.map((item, index) => {
                const gross = item.qty * item.unitPrice;
                const discount = itemDiscountAmount(item);

                return (
                  <li key={`${item.name}-${index}`} className="px-4 py-3.5">
                    <div className="flex items-start gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-surface-muted text-xl">
                        {item.emoji}
                      </span>

                      <div className="flex min-w-0 flex-1 items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-[12.5px] font-medium">{item.name}</p>
                          <p className="mt-0.5 text-[11px] text-muted tabular">
                            {item.qty} × {formatRupiah(item.unitPrice)}
                          </p>
                          {item.discount && (
                            <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-success-soft px-1.5 py-0.5 text-[10.5px] font-medium text-success">
                              <TicketPercent className="size-3" />
                              {item.discount.type === "percent"
                                ? `Diskon ${item.discount.value}% · −${formatRupiah(discount)}`
                                : `Diskon −${formatRupiah(discount)}`}
                            </span>
                          )}
                        </div>

                        <div className="shrink-0 text-right">
                          <p className="text-[12.5px] font-semibold tabular">
                            {formatRupiah(item.subtotal)}
                          </p>
                          {discount > 0 && (
                            <p className="text-[10.5px] text-muted line-through tabular">
                              {formatRupiah(gross)}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="flex items-center justify-between border-t border-line bg-surface-muted/50 px-4 py-3">
              <span className="text-[11px] text-muted">Subtotal item</span>
              <span className="text-[12.5px] font-semibold tabular">
                {formatRupiah(transaction.subtotal)}
              </span>
            </div>
          </section>
        </div>

        <aside className="flex flex-col gap-4">
          <section
            aria-label="Ringkasan pembayaran"
            className="rounded-2xl border border-line bg-surface p-4 card-shadow md:p-5"
          >
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">
              Ringkasan Pembayaran
            </p>

            <dl className="mt-3 space-y-2 text-[12px]">
              <div className="flex items-center justify-between gap-3 text-muted">
                <dt>Subtotal</dt>
                <dd className="font-medium text-foreground tabular">
                  {formatRupiah(transaction.subtotal)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 text-muted">
                <dt>Diskon</dt>
                <dd className="font-medium tabular">
                  {transaction.discountTotal > 0 ? (
                    <span className="text-success">
                      −{formatRupiah(transaction.discountTotal)}
                    </span>
                  ) : (
                    "—"
                  )}
                </dd>
              </div>
              <div className="flex items-end justify-between gap-3 border-t border-dashed border-line pt-2.5">
                <dt className="text-[13px] font-semibold">Total</dt>
                <dd className="text-[22px] font-semibold leading-none tracking-tight text-brand tabular">
                  {formatRupiah(transaction.total)}
                </dd>
              </div>
            </dl>

            <div className="mt-4 border-t border-line pt-3">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                Pembayaran
              </p>

              {transaction.payments.length === 0 ? (
                <div className="mt-2 rounded-lg border border-warning/25 bg-warning-soft px-3 py-2.5">
                  <p className="text-[11.5px] font-semibold text-warning">Belum dibayar</p>
                  <p className="mt-0.5 text-[10.5px] leading-relaxed text-warning/90">
                    Tagihan ini masih tersimpan sebagai Open Bill.
                  </p>
                </div>
              ) : (
                <div className="mt-2 space-y-1.5">
                  {transaction.payments.map((payment) => {
                    const option = paymentMethodOptions[payment.method];
                    const Icon = option.icon;

                    return (
                      <div
                        key={`${payment.method}-${payment.amount}`}
                        className="flex items-center justify-between gap-2 text-[12px]"
                      >
                        <span className="inline-flex items-center gap-1.5 text-muted">
                          <Icon className="size-3.5" strokeWidth={1.8} />
                          {option.label}
                        </span>
                        <span className="font-semibold tabular">
                          {formatRupiah(payment.amount)}
                        </span>
                      </div>
                    );
                  })}

                  {typeof tendered === "number" && (
                    <div className="flex items-center justify-between gap-2 border-t border-dashed border-line pt-1.5 text-[12px] text-muted">
                      <span>Uang diterima</span>
                      <span className="font-medium tabular">{formatRupiah(tendered)}</span>
                    </div>
                  )}

                  {typeof change === "number" && change > 0 && (
                    <div className="flex items-center justify-between gap-2 text-[12px]">
                      <span className="text-muted">Kembalian</span>
                      <span className="font-semibold text-success tabular">
                        {formatRupiah(change)}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {transaction.status === "voided" && (
              <p className="mt-3 rounded-lg border border-danger/25 bg-danger-soft px-3 py-2 text-[10.5px] leading-relaxed text-danger">
                Transaksi ini dibatalkan dan tidak dihitung dalam omzet.
              </p>
            )}

            {transaction.status === "open" && (
              <Link
                to="/open-bill"
                className="mt-3 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-line bg-surface text-[11.5px] font-semibold text-muted transition-colors hover:border-brand/30 hover:text-brand"
              >
                Lihat daftar Open Bill
              </Link>
            )}
          </section>

          <section className="rounded-2xl border border-line bg-surface p-4 card-shadow">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">
              Pelanggan
            </p>
            <p className="mt-2 text-[13px] font-medium">
              {transaction.customerName ?? "Pelanggan umum"}
            </p>
            <p className="mt-1 text-[11px] text-muted">
              Dicatat oleh kasir {transaction.cashierName}
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
