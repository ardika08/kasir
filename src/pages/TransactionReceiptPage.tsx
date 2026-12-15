import { useEffect, useState } from "react";
import { ArrowLeft, Printer, Share2 } from "lucide-react";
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
      <span className="text-black/70">{label}</span>
      <span className="text-right font-semibold text-black tabular">{value}</span>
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
          className="inline-flex w-fit items-center gap-1.5 text-[14px] font-medium text-muted transition-colors hover:text-brand"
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
            className="inline-flex w-fit items-center gap-1.5 text-[14px] font-medium text-muted transition-colors hover:text-brand"
          >
            <ArrowLeft className="size-4" />
            Detail Transaksi
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <h1 className="text-[22px] font-bold tracking-tight">Struk Digital</h1>
            <StatusBadge status={transaction.status} />
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[14px] text-muted">
            <span className="font-semibold text-brand tabular">{transaction.number}</span>
            <span aria-hidden>·</span>
            <span>{formatDateTime(transaction.occurredAt)}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/riwayat/${transaction.id}`}
            className="inline-flex h-11 items-center gap-1.5 rounded-[6px] border border-line px-4 text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
          >
            <ArrowLeft className="size-4" aria-hidden />
            Kembali
          </Link>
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

      <div className="print-hide mb-1 mx-auto w-full max-w-[360px] rounded-[6px] border border-muted/40 bg-surface-muted/40 px-3 py-2 text-center text-[13px] text-muted">
        Pratinjau struk — gunakan Cetak untuk mencetak di kertas thermal.
      </div>

      <div className={`print-receipt mx-auto w-full ${receiptWidthClass} border border-line bg-white p-4 text-black`}>
        <div className="text-center">
          <span className="mx-auto grid size-10 place-items-center rounded-[6px] bg-brand text-[13px] font-bold text-on-brand print:grayscale">
            {storeProfile.initials}
          </span>
          <p className="mt-2 text-[15px] font-bold tracking-tight">{storeProfile.name}</p>
          <p className="mt-0.5 text-[12px] text-slate-600">{storeProfile.address}</p>
          <p className="text-[12px] text-slate-600">{storeProfile.phone}</p>
        </div>

        <div className="my-2.5 border-t border-dashed border-black/40" />

        <p className="text-center text-[13px] font-bold tracking-[0.1em] text-black">
          Struk Pembayaran
        </p>

        {transaction.status !== "completed" && (
          <p
            className={[
              "mt-2 rounded-[4px] border py-1 text-center text-[12px] font-bold uppercase tracking-[0.08em] text-black",
              transaction.status === "voided" ? "border-black/60" : "border-black/60",
            ].join(" ")}
          >
            {transaction.status === "voided" ? "Dibatalkan" : "Belum Dibayar"}
          </p>
        )}

        <div className="mt-2.5 space-y-1 text-[13px]">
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
                <p className="text-[13px] font-semibold text-black">{item.name}</p>
                <div className="mt-0.5 flex items-baseline justify-between gap-2 text-[12px] text-black/70">
                  <span className="tabular">
                    {item.qty} × {formatRupiah(item.unitPrice)}
                    {discount > 0 && ` · diskon −${formatRupiah(discount)}`}
                  </span>
                  <span className="shrink-0 font-semibold text-black tabular">
                    {formatRupiah(item.subtotal)}
                  </span>
                </div>
              </li>
            );
          })}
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
            <dt>Diskon</dt>
            <dd className="font-semibold tabular">
              {transaction.discountTotal > 0
                ? `−${formatRupiah(transaction.discountTotal)}`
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
          {transaction.payments.length === 0 ? (
            <div className="flex items-center justify-between text-black/70">
              <dt>Status</dt>
              <dd className="font-semibold text-black">Belum dibayar</dd>
            </div>
          ) : (
            transaction.payments.map((item, index) => (
              <div
                key={`${item.method}-${index}`}
                className="flex items-center justify-between text-black/70"
              >
                <dt>{paymentMethodOptions[item.method].label}</dt>
                <dd className="font-semibold text-black tabular">
                  {formatRupiah(item.amount)}
                </dd>
              </div>
            ))
          )}

          {payment && typeof payment.tenderedAmount === "number" && (
            <div className="flex items-center justify-between text-black/70">
              <dt>Uang diterima</dt>
              <dd className="font-semibold tabular">{formatRupiah(payment.tenderedAmount)}</dd>
            </div>
          )}

          {payment && typeof payment.changeAmount === "number" && payment.changeAmount > 0 && (
            <div className="flex items-center justify-between text-black/70">
              <dt>Kembalian</dt>
              <dd className="font-semibold text-black tabular">
                {formatRupiah(payment.changeAmount)}
              </dd>
            </div>
          )}
        </dl>

        <div className="my-2.5 border-t border-dashed border-black/40" />

        <p className="text-center text-[12px] text-black/80">
          Terima kasih telah berbelanja.
        </p>

        <ReceiptWatermark hidden={isPremium} />
      </div>

      <p className="print-hide mx-auto max-w-sm text-center text-[13px] leading-relaxed text-muted">
        Struk memakai identitas toko terbaru.{" "}
        {isPremium
          ? "Paket berbayar tampil tanpa watermark."
          : "Versi gratis menampilkan watermark KasirPro."}
      </p>

      {toast && <Toast tone={toast.tone} message={toast.message} />}
    </div>
  );
}
