import { useEffect, useRef, useState, type ComponentType } from "react";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  Check,
  CheckCircle2,
  CreditCard,
  Landmark,
  QrCode,
  ShieldCheck,
  X,
} from "lucide-react";
import { formatNumber, formatRupiah } from "../../lib/format";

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
  description: string;
  icon: ComponentType<{ className?: string }>;
};

export const paymentMethods: MethodOption[] = [
  {
    id: "cash",
    label: "Tunai",
    description: "Uang tunai & kembalian",
    icon: Banknote,
  },
  {
    id: "qris",
    label: "QRIS",
    description: "Scan kode QR",
    icon: QrCode,
  },
  {
    id: "transfer",
    label: "Transfer",
    description: "Transfer bank",
    icon: Landmark,
  },
  {
    id: "card",
    label: "Kartu",
    description: "Debit / kredit",
    icon: CreditCard,
  },
];

type PaymentModalProps = {
  total: number;
  itemCount: number;
  onComplete: (result: PaymentResult) => void;
  onClose: () => void;
};

function buildCashSuggestions(total: number): number[] {
  if (total <= 0) return [];

  const candidates = new Set<number>([total]);

  [5000, 10000, 20000, 50000, 100000].forEach((step) => {
    const rounded = Math.ceil(total / step) * step;
    candidates.add(rounded);
    candidates.add(rounded + step);
  });

  return [...candidates]
    .filter((amount) => amount >= total)
    .sort((a, b) => a - b)
    .slice(0, 5);
}

export default function PaymentModal({
  total,
  itemCount,
  onComplete,
  onClose,
}: PaymentModalProps) {
  const [step, setStep] = useState<"method" | "detail" | "success">("method");
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [cashInput, setCashInput] = useState("");
  const [result, setResult] = useState<PaymentResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const dialogRef = useFocusTrap<HTMLDivElement>();

  useEffect(() => {
    setCashInput("");
  }, [method]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  const selected = paymentMethods.find((option) => option.id === method) ?? paymentMethods[0];
  const SelectedIcon = selected.icon;

  const cashReceived = cashInput === "" ? 0 : Number(cashInput);
  const change = cashReceived - total;

  const cashSuggestions = buildCashSuggestions(total);

  const canComplete = method !== "cash" || cashReceived >= total;

  const completePayment = () => {
    // Cegah double-submit: ref langsung berubah, jadi klik/Enter kedua yang
    // masuk sebelum React render ulang tetap ditolak.
    if (submittingRef.current) return;
    if (!canComplete) return;

    submittingRef.current = true;
    setSubmitting(true);

    const paymentResult: PaymentResult = {
      method,
      methodLabel: selected.label,
      total,
      cashReceived: method === "cash" ? cashReceived : total,
      change: method === "cash" ? change : 0,
      paidAt: new Date().toISOString(),
    };

    setResult(paymentResult);
    setStep("success");
    onComplete(paymentResult);
  };

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="payment-title"
        className="flex max-h-[92dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-10 place-items-center rounded-lg bg-brand-soft text-brand">
              <Banknote className="size-5" />
            </span>
            <div>
              <h2 id="payment-title" className="text-[14.5px] font-semibold leading-tight">
                Pembayaran
              </h2>
              <p className="text-[12.5px] text-muted">
                {step === "success"
                  ? "Transaksi selesai."
                  : step === "method"
                    ? "Pilih cara bayar pembeli."
                    : "Konfirmasi metode bayar."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            aria-label="Tutup pembayaran"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto p-4">
          {step === "success" && result ? (
            <div className="py-2 text-center">
              <span className="mx-auto grid size-16 place-items-center rounded-full bg-success-soft text-success">
                <CheckCircle2 className="size-8" />
              </span>
              <h3 className="mt-3 text-base font-semibold">Pembayaran berhasil</h3>
              <p className="mt-0.5 text-[12.5px] text-muted">
                Transaksi sudah dicatat. Keranjang siap untuk transaksi berikutnya.
              </p>

              <div className="mt-4 space-y-1.5 rounded-xl border border-line bg-surface-muted/60 p-3 text-left text-[13px]">
                <div className="flex items-center justify-between text-muted">
                  <span>Metode</span>
                  <span className="font-semibold text-foreground">{result.methodLabel}</span>
                </div>
                <div className="flex items-center justify-between text-muted">
                  <span>Total dibayar</span>
                  <span className="font-semibold text-foreground tabular">
                    {formatRupiah(result.total)}
                  </span>
                </div>
                {result.method === "cash" && (
                  <>
                    <div className="flex items-center justify-between text-muted">
                      <span>Uang diterima</span>
                      <span className="font-semibold text-foreground tabular">
                        {formatRupiah(result.cashReceived)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between border-t border-dashed border-line pt-1.5">
                      <span className="font-semibold">Kembalian</span>
                      <span className="font-semibold text-success tabular">
                        {formatRupiah(result.change)}
                      </span>
                    </div>
                  </>
                )}
              </div>

              <p className="mt-3 inline-flex items-center gap-1.5 text-[12px] font-medium text-success">
                <ShieldCheck className="size-3.5" />
                Tersimpan aman di perangkat
              </p>
            </div>
          ) : (
            <>
          <div className="rounded-xl border border-line bg-surface-muted p-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-[12.5px] font-medium text-muted">Total tagihan</p>
                <p className="text-2xl font-semibold tracking-tight text-brand tabular">
                  {formatRupiah(total)}
                </p>
              </div>
              <span className="rounded-full border border-line bg-surface px-2.5 py-1 text-[12px] font-semibold text-muted">
                {formatNumber(itemCount)} item
              </span>
            </div>
          </div>

          {step === "method" ? (
            <>
              <p className="mt-4 text-[12.5px] font-semibold text-muted">Metode pembayaran</p>
              <div className="mt-2 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Metode pembayaran">
                {paymentMethods.map((option) => {
                  const Icon = option.icon;
                  const active = option.id === method;

                  return (
                    <button
                      key={option.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setMethod(option.id)}
                      className={[
                        "relative flex flex-col items-start gap-2 rounded-xl border p-3 text-left transition-all",
                        active
                          ? "border-brand bg-brand-soft ring-2 ring-brand/15"
                          : "border-line bg-surface hover:border-brand/35 hover:bg-surface-muted",
                      ].join(" ")}
                    >
                      <span
                        className={[
                          "grid size-9 place-items-center rounded-lg",
                          active ? "bg-brand text-white" : "bg-surface-muted text-muted",
                        ].join(" ")}
                      >
                        <Icon className="size-[18px]" />
                      </span>
                      <span>
                        <span
                          className={[
                            "block text-[14px] font-semibold",
                            active ? "text-brand" : "text-foreground",
                          ].join(" ")}
                        >
                          {option.label}
                        </span>
                        <span className="mt-0.5 block text-[12px] leading-tight text-muted">
                          {option.description}
                        </span>
                      </span>

                      {active && (
                        <span className="absolute right-2.5 top-2.5 grid size-4 place-items-center rounded-full bg-brand text-white">
                          <Check className="size-2.5" strokeWidth={3.5} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 flex items-start gap-2 rounded-xl border border-line bg-surface-muted/70 px-3 py-2.5">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
                <p className="text-[12px] leading-relaxed text-muted">
                  Pembayaran diproses di perangkat dan tetap berjalan saat offline. Transaksi
                  tercatat otomatis setelah pembayaran selesai.
                </p>
              </div>
            </>
          ) : method === "cash" ? (
            <div className="mt-4">
              <label htmlFor="cash-received" className="text-[12.5px] font-semibold text-muted">
                Uang diterima
              </label>
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[14.5px] font-semibold text-muted">
                  Rp
                </span>
                <input
                  id="cash-received"
                  autoFocus
                  type="text"
                  inputMode="numeric"
                  value={cashInput === "" ? "" : formatNumber(Number(cashInput))}
                  onChange={(event) => {
                    const digits = event.target.value.replace(/\D/g, "").slice(0, 12);
                    setCashInput(digits);
                  }}
                  placeholder="0"
                  className="h-12 w-full rounded-xl border border-line bg-surface-muted pl-9 pr-3 text-lg font-semibold tabular outline-none transition-colors placeholder:font-semibold placeholder:text-muted/60 focus:border-brand focus:bg-surface focus:ring-3 focus:ring-brand/15"
                />
              </div>

              <div className="mt-2 flex flex-wrap gap-1.5">
                {cashSuggestions.map((amount) => {
                  const active = cashReceived === amount;
                  return (
                    <button
                      key={amount}
                      type="button"
                      onClick={() => setCashInput(String(amount))}
                      className={[
                        "rounded-full border px-2.5 py-1 text-[12px] font-semibold tabular transition-colors",
                        active
                          ? "border-brand bg-brand-soft text-brand"
                          : "border-line bg-surface text-muted hover:border-brand/40 hover:text-brand",
                      ].join(" ")}
                    >
                      {amount === total ? "Uang pas" : formatRupiah(amount)}
                    </button>
                  );
                })}
              </div>

              <div className="mt-3.5 space-y-1.5 rounded-xl border border-line bg-surface p-3 text-[13px]">
                <div className="flex items-center justify-between text-muted">
                  <span>Total tagihan</span>
                  <span className="font-semibold text-foreground tabular">
                    {formatRupiah(total)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-muted">
                  <span>Uang diterima</span>
                  <span className="font-semibold text-foreground tabular">
                    {cashReceived > 0 ? formatRupiah(cashReceived) : "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-dashed border-line pt-1.5">
                  <span className="font-semibold">
                    {change < 0 ? "Uang kurang" : "Kembalian"}
                  </span>
                  <span
                    className={[
                      "text-base font-semibold tabular",
                      change < 0 ? "text-danger" : change > 0 ? "text-success" : "text-muted",
                    ].join(" ")}
                  >
                    {cashReceived > 0 ? formatRupiah(Math.abs(change)) : "—"}
                  </span>
                </div>
              </div>

              {cashReceived > 0 && change < 0 && (
                <p className="mt-2 text-[12px] font-medium text-danger">
                  Uang diterima masih kurang {formatRupiah(Math.abs(change))}.
                </p>
              )}

              {cashReceived > 0 && change >= 0 && (
                <p className="mt-2 text-[12px] font-medium text-muted">
                  Kembalikan{" "}
                  <span className="font-semibold text-success">{formatRupiah(change)}</span> kepada
                  pembeli setelah pembayaran diselesaikan.
                </p>
              )}
            </div>
          ) : (
            <div className="mt-4">
              <div className="rounded-xl border border-line bg-surface-muted/60 p-5 text-center">
                <span className="mx-auto grid size-12 place-items-center rounded-lg bg-brand-soft text-brand">
                  <SelectedIcon className="size-6" />
                </span>
                <p className="mt-2.5 text-[14.5px] font-semibold">{selected.label}</p>
                <p className="mt-0.5 text-[12.5px] text-muted">{selected.description}</p>
                <p className="mt-3 text-xl font-semibold text-brand tabular">
                  {formatRupiah(total)}
                </p>
              </div>

              <div className="mt-3 flex items-start gap-2 rounded-xl border border-line bg-surface-muted/70 px-3 py-2.5">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" />
                <p className="text-[12px] leading-relaxed text-muted">
                  {method === "qris"
                    ? "Pastikan pembeli sudah menyelesaikan pembayaran QRIS sebelum menandai lunas."
                    : method === "transfer"
                      ? "Pastikan dana transfer sudah masuk ke rekening toko sebelum menandai lunas."
                      : "Pastikan pembayaran kartu berhasil di mesin EDC sebelum menandai lunas."}
                </p>
              </div>
            </div>
          )}
            </>
          )}
        </div>

        <div className="flex items-center gap-2 border-t border-line px-4 py-3">
          {step === "success" ? (
            <>
              <span className="text-[12px] text-muted">
                Siap untuk transaksi berikutnya.
              </span>
              <button
                type="button"
                onClick={onClose}
                className="ml-auto inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand px-4 text-[12.5px] font-semibold text-white shadow-lg shadow-brand/25 transition-colors hover:bg-brand-strong"
              >
                <Check className="size-4" strokeWidth={2.5} />
                Selesai
              </button>
            </>
          ) : (
            <>
              {step === "detail" ? (
                <button
                  type="button"
                  onClick={() => setStep("method")}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line px-3.5 text-[12.5px] font-semibold text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
                >
                  <ArrowLeft className="size-3.5" />
                  Ganti metode
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onClose}
                  className="h-10 rounded-xl border border-line px-3.5 text-[12.5px] font-semibold text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
                >
                  Batal
                </button>
              )}

              {step === "method" ? (
                <button
                  type="button"
                  onClick={() => setStep("detail")}
                  className="ml-auto inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand px-4 text-[12.5px] font-semibold text-white shadow-lg shadow-brand/25 transition-colors hover:bg-brand-strong"
                >
                  Lanjut
                  <ArrowRight className="size-4" strokeWidth={2.5} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={completePayment}
                  disabled={!canComplete || submitting}
                  className="ml-auto inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand px-4 text-[12.5px] font-semibold text-white shadow-lg shadow-brand/25 transition-colors hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
                >
                  <Check className="size-4" strokeWidth={2.5} />
                  {method === "cash" ? "Bayar" : "Tandai Lunas"}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
