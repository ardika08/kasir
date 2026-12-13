import { useEffect, useState } from "react";
import { ArrowLeft, Printer, ReceiptText, Share2 } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import ReceiptWatermark from "../components/receipt/ReceiptWatermark";
import { paymentMethodOptions } from "../components/transactions/PaymentMethodLabel";
import StatusBadge from "../components/transactions/StatusBadge";
import Toast from "../components/ui/Toast";
import { storeProfile } from "../data/mock";
import { mockTransactions, type MockTransaction } from "../data/transactions";
import { copyToClipboard } from "../lib/clipboard";
import { formatDateTime, formatRupiah } from "../lib/format";
import { itemDiscountAmount } from "../lib/transaction-utils";

type ReceiptToast = {
  tone: "success" | "error";
  message: string;
};

function buildReceiptText(transaction: MockTransaction, showWatermark: boolean): string {
  const lines = [
    storeProfile.name,
    storeProfile.address,
    storeProfile.phone,
    "",
    "STRUK PEMBAYARAN",
    `No: ${transaction.number}`,
    `Tanggal: ${formatDateTime(transaction.occurredAt)}`,
    `Kasir: ${transaction.cashierName}`,
    `Pelanggan: ${transaction.customerName ?? "Umum"}`,
    "",
  ];

  transaction.items.forEach((item) => {
    const discount = itemDiscountAmount(item);
    lines.push(item.name);
    lines.push(`${item.qty} x ${formatRupiah(item.unitPrice)} = ${formatRupiah(item.subtotal)}`);

    if (discount > 0) {
      lines.push(`Diskon: -${formatRupiah(discount)}`);
    }
  });

  lines.push("");
  lines.push(`Subtotal: ${formatRupiah(transaction.subtotal)}`);

  if (transaction.discountTotal > 0) {
    lines.push(`Diskon: -${formatRupiah(transaction.discountTotal)}`);
  }

  lines.push(`TOTAL: ${formatRupiah(transaction.total)}`);

  if (transaction.payments.length === 0) {
    lines.push(
      transaction.status === "voided" ? "Status: DIBATALKAN" : "Status: BELUM DIBAYAR",
    );
  } else {
    transaction.payments.forEach((payment) => {
      lines.push(
        `Bayar (${paymentMethodOptions[payment.method].label}): ${formatRupiah(payment.amount)}`,
      );

      if (typeof payment.tenderedAmount === "number") {
        lines.push(`Uang diterima: ${formatRupiah(payment.tenderedAmount)}`);
      }

      if (typeof payment.changeAmount === "number" && payment.changeAmount > 0) {
        lines.push(`Kembalian: ${formatRupiah(payment.changeAmount)}`);
      }
    });
  }

  lines.push("");
  lines.push("Terima kasih telah berbelanja.");
  lines.push("");

  if (showWatermark) {
    lines.push("KasirPro — Lebih dari Sekadar Kasir.");
  }

  return lines.join("\n");
}

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-slate-500">{label}</span>
      <span className="text-right font-medium text-slate-900">{value}</span>
    </div>
  );
}

export default function TransactionReceiptPage() {
  const { transactionId } = useParams();
  const transaction = mockTransactions.find((item) => item.id === transactionId);
  const [toast, setToast] = useState<ReceiptToast | null>(null);

  useEffect(() => {
    if (!toast) return;

    const timer = window.setTimeout(() => setToast(null), 3800);
    return () => window.clearTimeout(timer);
  }, [toast]);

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
          <p className="mt-3 text-[13px] font-medium">Struk tidak ditemukan</p>
          <p className="mx-auto mt-1 max-w-sm text-[11.5px] leading-relaxed text-muted">
            Transaksi untuk struk ini tidak tersedia atau sudah dihapus.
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

  const isPremium = storeProfile.plan === "premium";
  const showWatermark = !isPremium;
  const receiptWidthClass =
    storeProfile.receiptWidth === "58mm" ? "max-w-[260px] receipt-58mm" : "max-w-[360px] receipt-80mm";

  const handleShare = async () => {
    const text = buildReceiptText(transaction, showWatermark);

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

  const payment = transaction.payments[0];

  return (
    <div className="flex flex-col gap-4">
      <div className="print-hide flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            to={`/riwayat/${transaction.id}`}
            className="inline-flex w-fit items-center gap-1.5 text-[12px] font-medium text-muted transition-colors hover:text-brand"
          >
            <ArrowLeft className="size-3.5" />
            Detail Transaksi
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <h1 className="text-[22px] font-semibold tracking-tight md:text-[26px]">
              Struk Digital
            </h1>
            <StatusBadge status={transaction.status} />
          </div>
          <p className="mt-1 text-[12px] text-muted">
            <span className="font-semibold text-brand tabular">{transaction.number}</span>
            <span className="mx-1.5">·</span>
            {formatDateTime(transaction.occurredAt)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/riwayat/${transaction.id}`}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 text-[12px] font-medium text-foreground card-shadow transition-colors hover:border-brand/30 hover:text-brand"
          >
            <ArrowLeft className="size-4" />
            Kembali
          </Link>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 text-[12px] font-medium text-foreground card-shadow transition-colors hover:border-brand/30 hover:text-brand"
          >
            <Printer className="size-4" />
            Cetak
          </button>
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand px-4 text-[12px] font-semibold text-white shadow-sm shadow-brand/25 transition-colors hover:bg-brand-strong"
          >
            <Share2 className="size-4" />
            Bagikan
          </button>
        </div>
      </div>

      <div className={`print-receipt mx-auto w-full ${receiptWidthClass} rounded-2xl border border-line bg-white p-5 text-slate-900 shadow-sm`}>
        <div className="text-center">
          <span className="mx-auto grid size-10 place-items-center rounded-lg bg-brand text-[13px] font-semibold text-white print:grayscale">
            {storeProfile.initials}
          </span>
          <p className="mt-2 text-[15px] font-semibold tracking-tight">{storeProfile.name}</p>
          <p className="mt-0.5 text-[11px] text-slate-500">{storeProfile.address}</p>
          <p className="text-[11px] text-slate-500">{storeProfile.phone}</p>
        </div>

        <div className="my-3 border-t border-dashed border-slate-300" />

        <p className="text-center text-[10.5px] font-semibold uppercase tracking-[0.14em] text-slate-500">
          Struk Pembayaran
        </p>

        {transaction.status !== "completed" && (
          <p
            className={[
              "mt-2 rounded border py-1 text-center text-[10.5px] font-semibold uppercase tracking-[0.1em]",
              transaction.status === "voided"
                ? "border-slate-300 text-slate-600"
                : "border-slate-300 text-slate-600",
            ].join(" ")}
          >
            {transaction.status === "voided" ? "Dibatalkan" : "Belum Dibayar"}
          </p>
        )}

        <div className="mt-2 space-y-1 text-[11px]">
          <MetaRow label="No" value={transaction.number} />
          <MetaRow label="Tanggal" value={formatDateTime(transaction.occurredAt)} />
          <MetaRow label="Kasir" value={transaction.cashierName} />
          <MetaRow label="Pelanggan" value={transaction.customerName ?? "Umum"} />
        </div>

        <div className="my-3 border-t border-dashed border-slate-300" />

        <ul className="space-y-2">
          {transaction.items.map((item, index) => {
            const discount = itemDiscountAmount(item);

            return (
              <li key={`${item.name}-${index}`}>
                <p className="text-[11.5px] font-medium">{item.name}</p>
                <div className="mt-0.5 flex items-baseline justify-between gap-2 text-[11px] text-slate-600">
                  <span className="tabular">
                    {item.qty} × {formatRupiah(item.unitPrice)}
                    {discount > 0 && ` · diskon −${formatRupiah(discount)}`}
                  </span>
                  <span className="shrink-0 font-medium text-slate-900 tabular">
                    {formatRupiah(item.subtotal)}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>

        <div className="my-3 border-t border-dashed border-slate-300" />

        <dl className="space-y-1 text-[11.5px]">
          <div className="flex items-center justify-between text-slate-600">
            <dt>Subtotal</dt>
            <dd className="font-medium text-slate-900 tabular">
              {formatRupiah(transaction.subtotal)}
            </dd>
          </div>
          <div className="flex items-center justify-between text-slate-600">
            <dt>Diskon</dt>
            <dd className="font-medium tabular">
              {transaction.discountTotal > 0
                ? `−${formatRupiah(transaction.discountTotal)}`
                : "—"}
            </dd>
          </div>
          <div className="flex items-end justify-between border-t border-slate-300 pt-1.5">
            <dt className="font-semibold">Total</dt>
            <dd className="text-[16px] font-semibold tabular">
              {formatRupiah(transaction.total)}
            </dd>
          </div>
        </dl>

        <div className="my-3 border-t border-dashed border-slate-300" />

        <dl className="space-y-1 text-[11px]">
          {transaction.payments.length === 0 ? (
            <div className="flex items-center justify-between text-slate-600">
              <dt>Status</dt>
              <dd className="font-medium">Belum dibayar</dd>
            </div>
          ) : (
            transaction.payments.map((item, index) => (
              <div
                key={`${item.method}-${index}`}
                className="flex items-center justify-between text-slate-600"
              >
                <dt>{paymentMethodOptions[item.method].label}</dt>
                <dd className="font-medium text-slate-900 tabular">
                  {formatRupiah(item.amount)}
                </dd>
              </div>
            ))
          )}

          {payment && typeof payment.tenderedAmount === "number" && (
            <div className="flex items-center justify-between text-slate-600">
              <dt>Uang diterima</dt>
              <dd className="font-medium tabular">{formatRupiah(payment.tenderedAmount)}</dd>
            </div>
          )}

          {payment && typeof payment.changeAmount === "number" && payment.changeAmount > 0 && (
            <div className="flex items-center justify-between text-slate-600">
              <dt>Kembalian</dt>
              <dd className="font-semibold text-slate-900 tabular">
                {formatRupiah(payment.changeAmount)}
              </dd>
            </div>
          )}
        </dl>

        <div className="my-3 border-t border-dashed border-slate-300" />

        <p className="text-center text-[11px] text-slate-600">
          Terima kasih telah berbelanja.
        </p>

        <ReceiptWatermark hidden={isPremium} />
      </div>

      <p className="print-hide mx-auto max-w-sm text-center text-[10.5px] leading-relaxed text-muted">
        Struk memakai identitas toko terbaru.{" "}
        {isPremium
          ? "Paket berbayar tampil tanpa watermark."
          : "Versi gratis menampilkan watermark KasirPro."}
      </p>

      {toast && <Toast tone={toast.tone} message={toast.message} />}
    </div>
  );
}
