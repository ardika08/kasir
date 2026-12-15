import { useEffect, useRef, useState, type ComponentType, type FormEvent } from "react";
import { Banknote, Check, CreditCard, Landmark, MessageCircle, Printer, QrCode, X } from "lucide-react";
import ReceiptWatermark from "../receipt/ReceiptWatermark";
import { storeProfile } from "../../data/mock";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { lineDiscountAmount, lineNet, type CartLine } from "../../lib/cart";
import { formatDateTime, formatNumber, formatRupiah } from "../../lib/format";

export type PaymentMethod = "cash" | "qris" | "transfer" | "card";

export type PaymentResult = {
  method: PaymentMethod;
  methodLabel: string;
  total: number;
  cashReceived: number;
  change: number;
  paidAt: string;
};

type MethodOption = {
  id: PaymentMethod;
  label: string;
  confirmHint: string;
  confirmLabel: string;
  icon: ComponentType<{ className?: string }>;
};

export const paymentMethods: MethodOption[] = [
  {
    id: "cash",
    label: "Tunai",
    confirmHint: "",
    confirmLabel: "Bayar",
    icon: Banknote,
  },
  {
    id: "qris",
    label: "QRIS",
    confirmHint: "Tunggu sampai pembeli menunjukkan bukti bayar QRIS berhasil.",
    confirmLabel: "QRIS sudah masuk",
    icon: QrCode,
  },
  {
    id: "transfer",
    label: "Transfer",
    confirmHint: "Cek dana sudah masuk ke rekening toko sebelum menandai lunas.",
    confirmLabel: "Transfer sudah masuk",
    icon: Landmark,
  },
  {
    id: "card",
    label: "Kartu",
    confirmHint: "Pastikan mesin EDC mencetak bukti transaksi berhasil.",
    confirmLabel: "Kartu berhasil",
    icon: CreditCard,
  },
];

type PaymentModalProps = {
  total: number;
  itemCount: number;
  lines: CartLine[];
  subtotal: number;
  discountTotal: number;
  orderDiscountAmount: number;
  onComplete: (result: PaymentResult) => void;
  onClose: () => void;
};

/** Saran uang yang benar-benar dipegang pembeli: pecahan Rupiah yang umum. */
function buildCashSuggestions(total: number): number[] {
  if (total <= 0) return [];

  const candidates = new Set<number>();
  [5000, 10000, 20000, 50000, 100000].forEach((note) => {
    const rounded = Math.ceil(total / note) * note;
    if (rounded > total) candidates.add(rounded);
  });

  return [...candidates].sort((a, b) => a - b).slice(0, 3);
}

function buildWhatsAppText(lines: CartLine[], result: PaymentResult): string {
  const rows = lines.map(
    (line) =>
      `${line.product.name}\n  ${formatNumber(line.qty)} × ${formatRupiah(line.product.price)} = ${formatRupiah(lineNet(line))}`,
  );

  return [
    `*${storeProfile.name}*`,
    storeProfile.address,
    formatDateTime(result.paidAt),
    "",
    ...rows,
    "",
    `Total: ${formatRupiah(result.total)}`,
    `Bayar (${result.methodLabel}): ${formatRupiah(result.cashReceived)}`,
    ...(result.method === "cash" ? [`Kembalian: ${formatRupiah(result.change)}`] : []),
    "",
    "Terima kasih sudah berbelanja!",
  ].join("\n");
}

export default function PaymentModal({
  total,
  itemCount,
  lines,
  subtotal,
  discountTotal,
  orderDiscountAmount,
  onComplete,
  onClose,
}: PaymentModalProps) {
  // Simpan isi pesanan saat modal dibuka: setelah lunas keranjang dikosongkan,
  // tapi struk tetap butuh barangnya.
  const [snapshot] = useState(() => ({ lines, subtotal, discountTotal, orderDiscountAmount, itemCount }));
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [cashInput, setCashInput] = useState("");
  const [result, setResult] = useState<PaymentResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const dialogRef = useFocusTrap<HTMLDivElement>();
  const cashRef = useRef<HTMLInputElement>(null);
  const doneRef = useRef<HTMLButtonElement>(null);

  const selected = paymentMethods.find((option) => option.id === method) ?? paymentMethods[0];
  const cashReceived = cashInput === "" ? 0 : Number(cashInput);
  const change = cashReceived - total;
  const cashSuggestions = buildCashSuggestions(total);
  const dirty = cashInput !== "" && result === null;

  useEffect(() => {
    if (result) doneRef.current?.focus();
  }, [result]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // Esc pertama menghapus uang yang sudah diketik, bukan langsung menutup.
      if (dirty) {
        event.preventDefault();
        setCashInput("");
        cashRef.current?.focus();
        return;
      }
      onClose();
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose, dirty]);

  const completePayment = (received: number) => {
    // Ref langsung berubah, jadi klik/Enter kedua sebelum render ulang ditolak.
    if (submittingRef.current) return;
    if (method === "cash" && received < total) return;

    submittingRef.current = true;
    setSubmitting(true);

    const paymentResult: PaymentResult = {
      method,
      methodLabel: selected.label,
      total,
      cashReceived: method === "cash" ? received : total,
      change: method === "cash" ? received - total : 0,
      paidAt: new Date().toISOString(),
    };

    setResult(paymentResult);
    onComplete(paymentResult);
  };

  const handleCashSubmit = (event: FormEvent) => {
    event.preventDefault();
    // Enter tanpa angka = pembeli membayar uang pas.
    completePayment(cashInput === "" ? total : cashReceived);
  };

  const receiptWidthClass = storeProfile.receiptWidth === "58mm" ? "receipt-58mm" : "receipt-80mm";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !dirty) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="payment-title"
        className="print-hide flex max-h-[94dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[10px] border border-line bg-surface sm:rounded-[8px]"
      >
        <div className="flex items-center justify-between gap-3 border-b border-line py-1.5 pl-5 pr-2">
          <h2 id="payment-title" className="text-[18px] font-bold">
            {result ? "Lunas" : "Pembayaran"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="grid size-11 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            aria-label={result ? "Tutup" : "Batalkan pembayaran"}
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-4">
          {result ? (
            <div>
              <p className="flex items-center gap-2 text-[16px] font-semibold text-success" role="status">
                <Check className="size-5" strokeWidth={3} aria-hidden />
                Transaksi tercatat · {result.methodLabel}
              </p>

              {result.method === "cash" ? (
                <div className="mt-4">
                  <p className="text-[16px] font-semibold text-muted">Kembalian</p>
                  <p className="garis-dua garis-dua--draw mt-1 inline-block text-[3.25rem] font-bold leading-none tabular">
                    {formatRupiah(result.change)}
                  </p>
                </div>
              ) : (
                <div className="mt-4">
                  <p className="text-[16px] font-semibold text-muted">Total dibayar</p>
                  <p className="garis-dua garis-dua--draw mt-1 inline-block text-[2.5rem] font-bold leading-none tabular">
                    {formatRupiah(result.total)}
                  </p>
                </div>
              )}

              <dl className="mt-5 divide-y divide-line border-y border-line text-[15px]">
                <div className="flex justify-between gap-3 py-2">
                  <dt className="text-muted">Total belanja</dt>
                  <dd className="font-semibold tabular">{formatRupiah(result.total)}</dd>
                </div>
                {result.method === "cash" && (
                  <div className="flex justify-between gap-3 py-2">
                    <dt className="text-muted">Uang diterima</dt>
                    <dd className="font-semibold tabular">{formatRupiah(result.cashReceived)}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-3 py-2">
                  <dt className="text-muted">Barang</dt>
                  <dd className="font-semibold tabular">{formatNumber(snapshot.itemCount)}</dd>
                </div>
              </dl>

              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-[6px] border border-line text-[15px] font-semibold transition-colors hover:bg-surface-muted"
                >
                  <Printer className="size-[18px]" aria-hidden />
                  Cetak struk
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(buildWhatsAppText(snapshot.lines, result))}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-[6px] border border-line text-[15px] font-semibold transition-colors hover:bg-surface-muted"
                >
                  <MessageCircle className="size-[18px]" aria-hidden />
                  Kirim WA
                </a>
              </div>

              <button
                ref={doneRef}
                type="button"
                onClick={onClose}
                className="mt-2 flex h-14 w-full items-center justify-between rounded-[6px] bg-brand px-5 text-[18px] font-bold text-on-brand transition-colors hover:bg-brand-strong"
              >
                Transaksi baru
                <kbd className="rounded-[4px] border border-current/40 px-1.5 text-[12px] font-semibold opacity-80">
                  Enter
                </kbd>
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-[15px] font-semibold text-muted">Total belanja</p>
                  <p className="text-[22px] font-bold leading-tight tabular">{formatRupiah(total)}</p>
                </div>
                <p className="pb-1.5 text-[14px] text-muted tabular">{formatNumber(itemCount)} barang</p>
              </div>

              <div
                className="mt-4 grid grid-cols-4 rounded-[6px] border border-line p-1"
                role="radiogroup"
                aria-label="Cara bayar"
              >
                {paymentMethods.map((option) => {
                  const Icon = option.icon;
                  const active = option.id === method;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => {
                        setMethod(option.id);
                        setCashInput("");
                        if (option.id === "cash") window.setTimeout(() => cashRef.current?.focus(), 0);
                      }}
                      className={[
                        "flex h-12 flex-col items-center justify-center gap-0.5 rounded-[4px] text-[13px] font-semibold transition-colors",
                        active
                          ? "bg-brand text-on-brand"
                          : "text-muted hover:bg-surface-muted hover:text-foreground",
                      ].join(" ")}
                    >
                      <Icon className="size-[18px]" aria-hidden />
                      {option.label}
                    </button>
                  );
                })}
              </div>

              {method === "cash" ? (
                <form onSubmit={handleCashSubmit} className="mt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setCashInput(String(total));
                      completePayment(total);
                    }}
                    disabled={submitting}
                    className="flex h-14 w-full items-center justify-between rounded-[6px] border-[1.5px] border-brand px-4 text-[18px] font-bold text-brand transition-colors hover:bg-brand-soft disabled:opacity-50"
                  >
                    <span>Uang pas</span>
                    <span className="tabular">{formatRupiah(total)}</span>
                  </button>

                  <label htmlFor="cash-received" className="mt-4 block text-[15px] font-semibold">
                    Uang diterima
                  </label>
                  <div className="relative mt-1.5">
                    <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[22px] font-bold text-muted">
                      Rp
                    </span>
                    <input
                      ref={cashRef}
                      id="cash-received"
                      autoFocus
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      value={cashInput === "" ? "" : formatNumber(Number(cashInput))}
                      onChange={(event) => {
                        const digits = event.target.value.replace(/\D/g, "").slice(0, 12);
                        setCashInput(digits.replace(/^0+(?=\d)/, ""));
                      }}
                      placeholder={formatNumber(total)}
                      aria-describedby="cash-hint"
                      className="h-14 w-full rounded-[6px] border-[1.5px] border-foreground/80 bg-surface pl-12 pr-3 text-[22px] font-bold tabular outline-none placeholder:font-semibold placeholder:text-muted focus:border-brand focus-visible:outline-none"
                    />
                  </div>

                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {cashSuggestions.map((amount) => (
                      <button
                        key={amount}
                        type="button"
                        onClick={() => {
                          setCashInput(String(amount));
                          cashRef.current?.focus();
                        }}
                        className={[
                          "h-11 rounded-[6px] border text-[15px] font-semibold tabular transition-colors",
                          cashReceived === amount
                            ? "border-brand bg-brand-soft text-brand"
                            : "border-line hover:bg-surface-muted",
                        ].join(" ")}
                      >
                        {formatRupiah(amount)}
                      </button>
                    ))}
                  </div>

                  <div className="mt-4 flex min-h-[4.25rem] items-end justify-between gap-3" aria-live="polite">
                    {cashInput === "" ? (
                      <p id="cash-hint" className="pb-1 text-[14px] text-muted">
                        Ketik uang dari pembeli, atau tekan Enter untuk uang pas.
                      </p>
                    ) : change < 0 ? (
                      <>
                        <span id="cash-hint" className="pb-1 text-[16px] font-semibold text-danger">
                          Uang kurang
                        </span>
                        <span className="text-[2.5rem] font-bold leading-none text-danger tabular">
                          {formatRupiah(Math.abs(change))}
                        </span>
                      </>
                    ) : (
                      <>
                        <span id="cash-hint" className="pb-2 text-[16px] font-semibold">
                          Kembalian
                        </span>
                        <span className="garis-dua text-[2.5rem] font-bold leading-none tabular">
                          {formatRupiah(change)}
                        </span>
                      </>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || (cashInput !== "" && change < 0)}
                    className="mt-5 flex h-14 w-full items-center justify-between rounded-[6px] bg-brand px-5 text-[18px] font-bold text-on-brand transition-colors hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {cashInput === "" ? "Bayar uang pas" : "Bayar"}
                    <kbd className="rounded-[4px] border border-current/40 px-1.5 text-[12px] font-semibold opacity-80">
                      Enter
                    </kbd>
                  </button>
                </form>
              ) : (
                <div className="mt-5">
                  <p className="text-[15px] leading-relaxed text-muted">{selected.confirmHint}</p>
                  <button
                    type="button"
                    onClick={() => completePayment(total)}
                    disabled={submitting}
                    className="mt-5 flex h-14 w-full items-center justify-center gap-2 rounded-[6px] bg-brand px-5 text-[18px] font-bold text-on-brand transition-colors hover:bg-brand-strong disabled:opacity-45"
                  >
                    <Check className="size-5" strokeWidth={3} aria-hidden />
                    {selected.confirmLabel}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {result && (
        <div className={`print-receipt ${receiptWidthClass} hidden bg-white p-2 text-black print:block`}>
          <p className="text-center text-[13px] font-bold">{storeProfile.name}</p>
          <p className="text-center">{storeProfile.address}</p>
          <p className="text-center">{storeProfile.phone}</p>
          <p className="mt-1 border-b border-dashed border-black pb-1 text-center">
            {formatDateTime(result.paidAt)}
          </p>
          {snapshot.lines.map((line) => (
            <div key={line.product.id} className="mt-1">
              <p>{line.product.name}</p>
              <p className="flex justify-between">
                <span>
                  {formatNumber(line.qty)} × {formatRupiah(line.product.price)}
                </span>
                <span>{formatRupiah(lineNet(line))}</span>
              </p>
              {lineDiscountAmount(line) > 0 && (
                <p className="flex justify-between">
                  <span>Potongan</span>
                  <span>−{formatRupiah(lineDiscountAmount(line))}</span>
                </p>
              )}
            </div>
          ))}
          <div className="mt-1 border-t border-dashed border-black pt-1">
            {snapshot.orderDiscountAmount > 0 && (
              <p className="flex justify-between">
                <span>Diskon pesanan</span>
                <span>−{formatRupiah(snapshot.orderDiscountAmount)}</span>
              </p>
            )}
            <p className="flex justify-between font-bold">
              <span>TOTAL</span>
              <span>{formatRupiah(result.total)}</span>
            </p>
            <p className="flex justify-between">
              <span>{result.methodLabel}</span>
              <span>{formatRupiah(result.cashReceived)}</span>
            </p>
            {result.method === "cash" && (
              <p className="flex justify-between">
                <span>Kembalian</span>
                <span>{formatRupiah(result.change)}</span>
              </p>
            )}
          </div>
          <p className="mt-2 text-center">Terima kasih</p>
          <ReceiptWatermark hidden={storeProfile.plan === "premium"} />
        </div>
      )}
    </div>
  );
}
