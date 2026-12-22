import { useEffect, useRef, useState, type ComponentType, type FormEvent } from "react";
import { Banknote, Check, CreditCard, Landmark, MessageCircle, Printer, QrCode, X } from "lucide-react";
import ReceiptWatermark from "../receipt/ReceiptWatermark";
import { useCurrentUser } from "../../context/CurrentUserContext";
import { storeProfile } from "../../data/mock";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { lineDiscountAmount, lineNet, type CartLine } from "../../lib/cart";
import { formatDateTime, formatNumber, formatRupiah } from "../../lib/format";
import { createTransactionNumber } from "../../lib/transaction-utils";

export type PaymentMethod = "cash" | "qris" | "transfer" | "card";

export type PaymentResult = {
  /** Nomor pendek yang sama di struk, teks WA, dan riwayat transaksi. */
  number: string;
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
  /** Ketikan/scan pertama di layar sukses: tutup & teruskan ke pencarian. */
  onNextSale?: (firstChar: string) => void;
};

/** Enter "nyasar" (sisa scanner, ketuk ganda) yang datang secepat ini setelah modal terbuka diabaikan. */
const STRAY_ENTER_MS = 400;

/** F2: uang diterima dibatasi 9 digit (Rp999.999.999). */
const MAX_CASH_DIGITS = 9;
const MAX_CASH_AMOUNT = 10 ** MAX_CASH_DIGITS - 1;

/** Saran uang yang benar-benar dipegang pembeli: pecahan Rupiah yang umum. */
function buildCashSuggestions(total: number): number[] {
  if (total <= 0) return [];

  const candidates = new Set<number>([
    Math.ceil(total / 5000) * 5000,
    Math.ceil(total / 50000) * 50000,
    Math.ceil(total / 100000) * 100000,
  ]);

  candidates.delete(total);
  return [...candidates]
    .filter((amount) => amount > total && amount <= MAX_CASH_AMOUNT)
    .sort((a, b) => a - b)
    .slice(0, 4);
}

type ReceiptLine = {
  name: string;
  quantity: string;
  unitPrice: string;
  gross: string;
  discount: string | null;
};

/** Satu sumber angka untuk WA dan struk: bruto − potongan − diskon pesanan = total. */
function buildReceiptLines(lines: CartLine[]): ReceiptLine[] {
  return lines.map((line) => {
    const discount = lineDiscountAmount(line);
    const gross = lineNet(line) + discount;
    return {
      name: line.product.name,
      quantity: `${formatNumber(line.qty, 2)} ${line.product.unit}`,
      unitPrice: formatRupiah(line.product.price),
      gross: formatRupiah(gross),
      discount: discount > 0 ? formatRupiah(discount) : null,
    };
  });
}

function buildWhatsAppText(
  lines: CartLine[],
  result: PaymentResult,
  orderDiscountAmount: number,
  store: { name: string; address: string },
): string {
  const rows = buildReceiptLines(lines).map((line) => [
    line.name,
    `  ${line.quantity} × ${line.unitPrice} = ${line.gross}`,
    ...(line.discount ? [`  Potongan −${line.discount}`] : []),
  ].join("\n"));

  return [
    `*${store.name}*`,
    ...(store.address ? [store.address] : []),
    `No: ${result.number}`,
    formatDateTime(result.paidAt),
    "",
    ...rows,
    "",
    ...(orderDiscountAmount > 0 ? [`Diskon pesanan: −${formatRupiah(orderDiscountAmount)}`] : []),
    `Total: ${formatRupiah(result.total)}`,
    `Bayar (${result.methodLabel}): ${formatRupiah(result.cashReceived)}`,
    ...(result.method === "cash"
      ? [result.change === 0 ? "Uang pas" : `Kembalian: ${formatRupiah(result.change)}`]
      : []),
    "",
    "Terima kasih sudah berbelanja!",
    "— via KasirPro",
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
  onNextSale,
}: PaymentModalProps) {
  const { store } = useCurrentUser();
  const storeName = store?.name || storeProfile.name;
  // Toko baru belum tentu punya alamat/telepon; jangan pakai data toko contoh.
  const storeAddress = store?.address ?? "";
  const storePhone = store?.phone ?? "";
  const openedAt = useRef(performance.now());
  // Simpan isi pesanan saat modal dibuka: setelah lunas keranjang dikosongkan,
  // tapi struk tetap butuh barangnya.
  const [snapshot] = useState(() => ({ lines, subtotal, discountTotal, orderDiscountAmount, itemCount }));
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [nonCashOpen, setNonCashOpen] = useState(false);
  const [cashInput, setCashInput] = useState("");
  const [shortageWarning, setShortageWarning] = useState(false);

  useEffect(() => {
    setShortageWarning(false);
    if (cashInput === "") return;
    const timer = window.setTimeout(() => setShortageWarning(true), 600);
    return () => window.clearTimeout(timer);
  }, [cashInput]);
  const [result, setResult] = useState<PaymentResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [strayEnterNotice, setStrayEnterNotice] = useState(false);
  const submittingRef = useRef(false);
  const dialogRef = useFocusTrap<HTMLDivElement>();
  const cashRef = useRef<HTMLInputElement>(null);
  const doneRef = useRef<HTMLButtonElement>(null);
  const methodRefs = useRef<Partial<Record<PaymentMethod, HTMLButtonElement | null>>>({});

  const selected = paymentMethods.find((option) => option.id === method) ?? paymentMethods[0];
  const cashReceived = cashInput === "" ? 0 : Number(cashInput);
  const change = cashReceived - total;
  const cashSuggestions = buildCashSuggestions(total);
  const dirty = cashInput !== "" && result === null;
  const cashShort = cashInput !== "" && change < 0;

  // Dibacakan setelah kasir berhenti mengetik, bukan di setiap digit.
  // Saat input kosong (mis. setelah Esc) state & live region langsung dikosongkan,
  // bukan menunggu debounce, supaya nominal kembalian lama tidak tertinggal.
  const [cashAnnouncement, setCashAnnouncement] = useState("");
  useEffect(() => {
    if (cashInput === "") {
      setCashAnnouncement("");
      return;
    }
    const message =
      change < 0
        ? `Uang kurang ${formatRupiah(Math.abs(change))}`
        : `Kembalian ${formatRupiah(change)}`;
    const timer = window.setTimeout(() => setCashAnnouncement(message), 700);
    return () => window.clearTimeout(timer);
  }, [cashInput, change]);

  // F4: chip "000" mati bila input kosong, angka sudah ≥ 5 digit (mis. 50.000
  // tidak bisa jadi 50.000.000), atau hasilnya > 10× total belanja sekaligus
  // > Rp1.000.000. Ketik 50 lalu 000 = 50.000 dan 150 lalu 000 = 150.000 tetap jalan.
  const cashWithZeros = `${cashInput}000`;
  const canAppendZeros =
    cashInput !== "" &&
    cashInput.length < 5 &&
    cashWithZeros.length <= MAX_CASH_DIGITS &&
    !(Number(cashWithZeros) > total * 10 && Number(cashWithZeros) > 1_000_000);

  const clearCashInput = () => {
    setCashInput("");
    setShortageWarning(false);
    cashRef.current?.focus();
  };

  useEffect(() => {
    if (result) doneRef.current?.focus();
  }, [result]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      // Layar lunas: huruf/angka pertama milik pembeli berikutnya (biasanya
      // scan barcode) — jangan tertelan tombol "Transaksi baru".
      if (
        result &&
        onNextSale &&
        event.key.length === 1 &&
        event.key !== " " &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey
      ) {
        event.preventDefault();
        onNextSale(event.key);
        return;
      }

      if (event.key !== "Escape") return;
      // Layar Lunas: Esc langsung menutup, apa pun metodenya.
      if (result) {
        onClose();
        return;
      }
      // Esc di langkah non-tunai kembali ke Tunai lebih dulu, baru Esc
      // berikutnya mengikuti perilaku yang sudah ada (hapus uang / tutup).
      if (method !== "cash" || nonCashOpen) {
        event.preventDefault();
        setMethod("cash");
        setNonCashOpen(false);
        cashRef.current?.focus();
        return;
      }
      // Esc pertama menghapus uang yang sudah diketik, bukan langsung menutup.
      if (dirty) {
        event.preventDefault();
        clearCashInput();
        return;
      }
      onClose();
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose, dirty, result, onNextSale, method, nonCashOpen]);

  const completePayment = (received: number) => {
    // Ref langsung berubah, jadi klik/Enter kedua sebelum render ulang ditolak.
    if (submittingRef.current) return;
    if (method === "cash" && received < total) {
      setShortageWarning(true);
      cashRef.current?.focus();
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);

    const paymentResult: PaymentResult = {
      number: createTransactionNumber(),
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
    if (cashInput === "") {
      // Enter tanpa angka = uang pas, tapi hanya bila disengaja: Enter yang
      // datang sekejap setelah modal terbuka (sisa scanner) diabaikan.
      if (performance.now() - openedAt.current < STRAY_ENTER_MS) {
        setStrayEnterNotice(true);
        window.setTimeout(() => setStrayEnterNotice(false), 700);
        return;
      }
      completePayment(total);
      return;
    }
    completePayment(cashReceived);
  };

  const receiptWidthClass =
    (store?.receipt_width ?? storeProfile.receiptWidth) === "58mm"
      ? "receipt-58mm"
      : "receipt-80mm";
  const watermarkHidden = (store?.plan ?? storeProfile.plan) === "premium";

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
            onClick={() => {
              // F9: pengaman dirty yang sama dengan Esc di langkah Tunai —
              // klik pertama menghapus nominal, klik kedua menutup.
              if (dirty && method === "cash" && !nonCashOpen) {
                clearCashInput();
                return;
              }
              onClose();
            }}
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
              <p className="mt-1 text-[13px] text-muted tabular">No: {result.number}</p>

              {result.method === "cash" ? (
                <div className="mt-4">
                  <p className="text-[16px] font-semibold text-muted">
                    {result.change === 0 ? "Uang pas" : "Kembalian"}
                  </p>
                  <p className="garis-dua garis-dua--draw mt-1 inline-block max-w-full text-[clamp(2.25rem,11.5vw,3.25rem)] font-bold leading-none tabular whitespace-nowrap">
                    {formatRupiah(result.change === 0 ? result.cashReceived : result.change)}
                  </p>
                </div>
              ) : (
                <div className="mt-4">
                  <p className="text-[16px] font-semibold text-muted">Total dibayar</p>
                  <p className="garis-dua garis-dua--draw mt-1 inline-block text-[2.75rem] font-bold leading-none tabular">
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
                  href={`https://wa.me/?text=${encodeURIComponent(
                    buildWhatsAppText(snapshot.lines, result, snapshot.orderDiscountAmount, {
                      name: storeName,
                      address: storeAddress,
                    }),
                  )}`}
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
                <kbd className="hidden rounded-[4px] border border-current/40 px-1.5 text-[12px] font-semibold opacity-80 sm:inline">
                  Enter
                </kbd>
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-[15px] font-semibold text-muted">Total belanja</p>
                  <p className="text-[calc(1rem*2)] font-bold leading-tight tabular">{formatRupiah(total)}</p>
                </div>
                <p className="pb-1.5 text-[14px] text-muted tabular">{formatNumber(itemCount)} barang</p>
              </div>

              {method === "cash" && !nonCashOpen ? (
                <form onSubmit={handleCashSubmit} className="mt-5">
                  <label htmlFor="cash-received" className="block text-[15px] font-semibold">
                    Uang diterima
                  </label>
                  <div className="relative mt-1.5">
                    <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[24px] font-bold text-muted">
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
                        setShortageWarning(false);
                        const digits = event.target.value.replace(/\D/g, "").slice(0, MAX_CASH_DIGITS);
                        setCashInput(digits.replace(/^0+(?=\d)/, ""));
                      }}
                      placeholder="0"
                      aria-describedby="cash-hint"
                      className="h-14 w-full rounded-[6px] border-[1.5px] border-foreground/80 bg-surface pl-12 pr-3 text-[24px] font-bold tabular outline-none placeholder:font-normal placeholder:text-muted focus:border-brand focus-visible:outline-none"
                    />
                  </div>

                  <div className="mt-2 flex flex-wrap gap-2">
                    {cashSuggestions.map((amount) => (
                      <button
                        key={amount}
                        type="button"
                        onClick={() => {
                          setCashInput(String(amount));
                          cashRef.current?.focus();
                        }}
                        className={[
                          "h-11 rounded-[6px] border px-3 text-[15px] font-semibold tabular transition-colors",
                          cashReceived === amount
                            ? "border-brand bg-brand-soft text-brand"
                            : "border-line hover:bg-surface-muted",
                        ].join(" ")}
                      >
                        {formatRupiah(amount)}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        if (canAppendZeros) setCashInput(cashWithZeros.slice(0, MAX_CASH_DIGITS));
                        cashRef.current?.focus();
                      }}
                      disabled={!canAppendZeros}
                      aria-label="Tambah tiga nol"
                      className="h-11 rounded-[6px] border border-line px-3 text-[15px] font-semibold tabular transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-transparent"
                    >
                      000
                    </button>
                  </div>

                  <p className="sr-only" aria-live="polite">
                    {cashInput === "" ? "" : cashAnnouncement}
                  </p>
                  <div className="mt-4 flex min-w-0 flex-wrap items-end justify-between gap-x-3 gap-y-1 sm:min-h-[4.25rem]">
                    {cashInput === "" ? (
                      <p
                        id="cash-hint"
                        className={[
                          "hidden self-center text-[14px] text-muted sm:block",
                          strayEnterNotice ? "font-semibold text-foreground" : "",
                        ].join(" ")}
                      >
                        Tekan Enter untuk uang pas.
                      </p>
                    ) : change < 0 ? (
                      <span
                        id="cash-hint"
                        className={`min-w-0 self-center text-[16px] font-semibold ${shortageWarning ? "text-danger" : "text-muted"}`}
                      >
                        Uang kurang
                      </span>
                    ) : (
                      <>
                        <span id="cash-hint" className="min-w-0 shrink-0 pb-2 text-[16px] font-semibold">
                          Kembalian
                        </span>
                        <span className="garis-dua min-w-0 whitespace-nowrap text-[clamp(1.75rem,7vw,2.5rem)] font-bold leading-none tabular">
                          {formatRupiah(change)}
                        </span>
                      </>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className={[
                      "mt-5 flex h-14 w-full min-w-0 items-center justify-between gap-2 rounded-[6px] px-5 text-[18px] font-bold transition-colors tabular",
                      cashShort
                        ? "border border-line bg-surface text-foreground hover:bg-surface-muted"
                        : "bg-brand text-on-brand hover:bg-brand-strong",
                      "disabled:cursor-not-allowed disabled:opacity-45",
                    ].join(" ")}
                  >
                    {cashInput === ""
                      ? `Bayar uang pas · ${formatRupiah(total)}`
                      : cashShort
                        ? `Kurang ${formatRupiah(Math.abs(change))}`
                        : "Bayar"}
                    {!cashShort && <kbd className="hidden rounded-[4px] border border-current/40 px-1.5 text-[12px] font-semibold opacity-80 sm:inline">
                      Enter
                    </kbd>}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMethod("qris");
                      setNonCashOpen(true);
                      window.setTimeout(() => methodRefs.current.qris?.focus(), 0);
                    }}
                    className="mt-2 h-11 w-full rounded-[6px] border border-line text-[15px] font-semibold transition-colors hover:bg-surface-muted"
                  >
                    Bayar non-tunai
                  </button>
                </form>
              ) : (
                <div className="mt-5">
                  <div className="grid grid-cols-3 gap-2" role="group" aria-label="Pilih pembayaran non-tunai">
                    {paymentMethods.filter((option) => option.id !== "cash").map((option) => {
                      const Icon = option.icon;
                      const active = option.id === method;
                      return (
                        <button
                          key={option.id}
                          ref={(node) => {
                            methodRefs.current[option.id] = node;
                          }}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setMethod(option.id)}
                          className={[
                            "flex h-11 items-center justify-center gap-1.5 rounded-[6px] border text-[14px] font-semibold transition-colors",
                            active ? "border-brand bg-brand-soft text-brand" : "border-line hover:bg-surface-muted",
                          ].join(" ")}
                        >
                          <Icon className="size-4" aria-hidden />
                          {option.label}
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-4 text-pretty text-[15px] leading-relaxed text-muted">{selected.confirmHint}</p>
                  <button
                    type="button"
                    onClick={() => completePayment(total)}
                    disabled={submitting}
                    className="mt-5 flex h-14 w-full items-center justify-center gap-2 rounded-[6px] bg-brand px-5 text-[18px] font-bold text-on-brand transition-colors hover:bg-brand-strong disabled:opacity-45"
                  >
                    <Check className="size-5" strokeWidth={3} aria-hidden />
                    {selected.confirmLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMethod("cash");
                      setNonCashOpen(false);
                      window.setTimeout(() => cashRef.current?.focus(), 0);
                    }}
                    className="mt-2 h-11 w-full rounded-[6px] text-[15px] font-semibold text-muted underline underline-offset-4 transition-colors hover:bg-surface-muted hover:text-foreground"
                  >
                    Kembali ke Tunai
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {result && (
        <div className={`print-receipt ${receiptWidthClass} hidden bg-white p-2 text-black print:block`}>
          <p className="text-center text-[13px] font-bold">{storeName}</p>
          {storeAddress !== "" && <p className="text-center">{storeAddress}</p>}
          {storePhone !== "" && <p className="text-center">{storePhone}</p>}
          <p className="mt-1 text-center">No: {result.number}</p>
          <p className="border-b border-dashed border-black pb-1 text-center">
            {formatDateTime(result.paidAt)}
          </p>
          {buildReceiptLines(snapshot.lines).map((line, index) => (
            <div key={`${line.name}-${index}`} className="mt-1">
              <p>{line.name}</p>
              <p className="flex justify-between">
                <span>
                  {line.quantity} × {line.unitPrice}
                </span>
                <span>{line.gross}</span>
              </p>
              {line.discount && (
                <p className="flex justify-between">
                  <span>Potongan</span>
                  <span>−{line.discount}</span>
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
                <span>{result.change === 0 ? "Uang pas" : "Kembalian"}</span>
                {result.change !== 0 && <span>{formatRupiah(result.change)}</span>}
              </p>
            )}
          </div>
          <p className="mt-2 text-center">Terima kasih</p>
          <ReceiptWatermark hidden={watermarkHidden} />
        </div>
      )}
    </div>
  );
}
