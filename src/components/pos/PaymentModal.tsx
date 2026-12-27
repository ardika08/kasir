import { useEffect, useRef, useState, type ComponentType, type FormEvent } from "react";
import {
  Banknote,
  Check,
  CreditCard,
  Landmark,
  MessageCircle,
  Plus,
  Printer,
  QrCode,
  Split,
  Trash2,
  X,
} from "lucide-react";
import ReceiptWatermark from "../receipt/ReceiptWatermark";
import { useCurrentUser } from "../../context/CurrentUserContext";
import { storeProfile } from "../../data/mock";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { lineDiscountAmount, lineNet, lineUnitPrice, type CartLine } from "../../lib/cart";
import { modifierReceiptPrice, modifiersLabel } from "../../lib/modifiers";
import { formatDateTime, formatNumber, formatRupiah } from "../../lib/format";
import { createTransactionNumber } from "../../lib/transaction-utils";
import { lockBodyScroll } from "../../lib/scroll-lock";

export type PaymentMethod = "cash" | "qris" | "transfer" | "card";

/** Satu bagian pembayaran. Kembalian hanya mungkin dari bagian tunai. */
export type PaymentPart = {
  method: PaymentMethod;
  amount: number;
  /** Uang yang diterima; hanya tunai, null untuk non-tunai. */
  tenderedAmount: number | null;
  changeAmount: number;
};

export type PaymentResult = {
  /** Nomor pendek yang sama di struk, teks WA, dan riwayat transaksi. */
  number: string;
  /** Metode tunggal; untuk split: "cash" bila ada bagian tunai, selain itu bagian pertama. */
  method: PaymentMethod;
  /** Mis. "Tunai" atau "Tunai + QRIS". */
  methodLabel: string;
  total: number;
  /** Uang tunai diterima (atau total untuk non-tunai tunggal). */
  cashReceived: number;
  /** Kembalian dari bagian tunai. */
  change: number;
  paidAt: string;
  /** Rincian per metode, urutan tetap: Tunai, QRIS, Transfer, Kartu. */
  payments: PaymentPart[];
};

type NonCashMethod = Exclude<PaymentMethod, "cash">;

type SplitRow = {
  method: NonCashMethod;
  /** Digit saja, tanpa pemisah ribuan. */
  input: string;
};

const METHOD_ORDER: PaymentMethod[] = ["cash", "qris", "transfer", "card"];

function methodLabelOf(method: PaymentMethod): string {
  return paymentMethods.find((option) => option.id === method)?.label ?? method;
}

function buildResult(parts: PaymentPart[], total: number, number: string, paidAt: string): PaymentResult {
  const ordered = [...parts].sort(
    (a, b) => METHOD_ORDER.indexOf(a.method) - METHOD_ORDER.indexOf(b.method),
  );
  const cash = ordered.find((part) => part.method === "cash");
  return {
    number,
    method: ordered.length === 1 ? ordered[0].method : cash ? "cash" : ordered[0].method,
    methodLabel: ordered.map((part) => methodLabelOf(part.method)).join(" + "),
    total,
    cashReceived: cash ? cash.tenderedAmount ?? cash.amount : total,
    change: cash ? cash.changeAmount : 0,
    paidAt,
    payments: ordered,
  };
}

/** "QRIS", "QRIS dan Kartu", "QRIS, Transfer, dan Kartu". */
function joinWithDan(labels: string[]): string {
  if (labels.length <= 2) return labels.join(" dan ");
  return `${labels.slice(0, -1).join(", ")}, dan ${labels[labels.length - 1]}`;
}

function digitsOnly(value: string): string {
  return value.replace(/\D/g, "").slice(0, MAX_CASH_DIGITS).replace(/^0+(?=\d)/, "");
}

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
  /** Tampilkan "Bagi pembayaran" (default true). Pesanan WA hanya satu metode. */
  allowSplit?: boolean;
  /** Nomor WA pembeli yang sudah diketahui (mis. Pesanan WA) untuk mengisi "Kirim WA". */
  customerPhone?: string | null;
};

/** 08xx / 8xx / +62 / 62 → 628xx; spasi, strip, titik, dan + dibuang. */
function normalizeWhatsAppPhone(value: string): string {
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("0")) digits = `62${digits.slice(1)}`;
  else if (digits.startsWith("8")) digits = `62${digits}`;
  return digits;
}

const WHATSAPP_ID_PATTERN = /^628[1-9]\d{6,11}$/;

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
  /** Baris topping struk thermal: "+ Extra Shot" … "5.000". */
  modifiers: Array<{ name: string; price: string }>;
  /** Teks topping satu baris untuk WA (format sama dengan server). */
  modifiersLabel: string;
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
      modifiers: (line.modifiers ?? []).map((modifier) => ({
        name: modifier.optionName,
        price: modifierReceiptPrice(modifier.price),
      })),
      modifiersLabel: modifiersLabel(line.modifiers),
      quantity: `${formatNumber(line.qty, 2)} ${line.product.unit}`,
      unitPrice: formatRupiah(lineUnitPrice(line)),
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
    ...(line.modifiersLabel ? [`  + ${line.modifiersLabel}`] : []),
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
    ...(result.payments.length > 1
      ? result.payments.flatMap((part) => [
          `Bayar (${methodLabelOf(part.method)}): ${formatRupiah(part.amount)}`,
          ...(part.method === "cash" && part.tenderedAmount !== null
            ? [
                `Uang diterima: ${formatRupiah(part.tenderedAmount)}`,
                part.changeAmount > 0 ? `Kembalian: ${formatRupiah(part.changeAmount)}` : "Uang pas",
              ]
            : []),
        ])
      : [
          `Bayar (${result.methodLabel}): ${formatRupiah(result.cashReceived)}`,
          ...(result.method === "cash"
            ? [result.change === 0 ? "Uang pas" : `Kembalian: ${formatRupiah(result.change)}`]
            : []),
        ]),
    "",
    "Terima kasih sudah berbelanja!",
    "— via KasirFlow",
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
  allowSplit = true,
  customerPhone,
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

  // Kirim WA: nomor pembeli opsional, diisi dari data pesanan bila ada.
  const [waPanelOpen, setWaPanelOpen] = useState(false);
  const [waPhone, setWaPhone] = useState(() => customerPhone?.trim() ?? "");
  const waPhoneRef = useRef<HTMLInputElement>(null);
  const waLinkRef = useRef<HTMLAnchorElement>(null);
  const waDigits = normalizeWhatsAppPhone(waPhone);
  const waPhoneInvalid = waDigits !== "" && !WHATSAPP_ID_PATTERN.test(waDigits);

  // Bagi pembayaran: baris non-tunai dengan nominal sendiri, sisanya otomatis tunai.
  const [splitOpen, setSplitOpen] = useState(false);
  const [splitRows, setSplitRows] = useState<SplitRow[]>([]);
  const [splitAttempted, setSplitAttempted] = useState(false);
  const [splitConfirm, setSplitConfirm] = useState<null | "leave" | "close">(null);
  const splitInputRefs = useRef<Partial<Record<NonCashMethod, HTMLInputElement | null>>>({});
  const splitKeepRef = useRef<HTMLButtonElement>(null);
  const splitAddRef = useRef<HTMLDivElement>(null);
  const [lastEditedSplit, setLastEditedSplit] = useState<NonCashMethod | null>(null);

  const selected = paymentMethods.find((option) => option.id === method) ?? paymentMethods[0];
  const cashReceived = cashInput === "" ? 0 : Number(cashInput);
  const change = cashReceived - total;
  const cashSuggestions = buildCashSuggestions(total);
  const splitDirty = splitOpen && splitRows.some((row) => row.input !== "");
  const dirty = (cashInput !== "" || splitDirty) && result === null;
  const cashShort = cashInput !== "" && change < 0;

  // Hitungan split. Sisa tunai = total − semua bagian non-tunai.
  const splitAmounts = splitRows.map((row) => (row.input === "" ? 0 : Number(row.input)));
  const nonCashSum = splitAmounts.reduce((sum, amount) => sum + amount, 0);
  const cashDue = total - nonCashSum;
  // Bila non-tunai melebihi total, hanya baris penyebabnya yang ditandai:
  // baris terakhir diubah (bila berisi), selain itu baris berisi paling bawah.
  // Baris kosong tidak pernah diberi galat kelebihan.
  const overflowIndex = (() => {
    if (cashDue >= 0) return -1;
    const edited = splitRows.findIndex((row) => row.method === lastEditedSplit);
    if (edited >= 0 && splitAmounts[edited] > 0) return edited;
    for (let index = splitAmounts.length - 1; index >= 0; index -= 1) {
      if (splitAmounts[index] > 0) return index;
    }
    return -1;
  })();
  const splitRowErrors = splitRows.map((row, index) => {
    const label = methodLabelOf(row.method);
    const maxForRow = total - (nonCashSum - splitAmounts[index]);
    if (index === overflowIndex) {
      return `Maksimal ${formatRupiah(Math.max(0, maxForRow))}. ${label} tidak memberi kembalian.`;
    }
    if (row.input === "" || splitAmounts[index] === 0) {
      return splitAttempted ? `Isi nominal ${label}, atau hapus baris ini.` : null;
    }
    return null;
  });
  const splitRowsInvalid = splitRows.some(
    (row, index) => splitRowErrors[index] !== null || row.input === "" || splitAmounts[index] === 0,
  );
  // Saat non-tunai sudah menutup total, isian tunai dinonaktifkan; kosongkan
  // nilainya agar uang lama tidak muncul lagi (dengan kembalian keliru) ketika
  // baris non-tunai dihapus atau dikurangi.
  useEffect(() => {
    if (splitOpen && cashDue <= 0 && cashInput !== "") setCashInput("");
  }, [splitOpen, cashDue, cashInput]);
  const splitCashTendered = cashInput === "" ? Math.max(0, cashDue) : Number(cashInput);
  const splitCashShort = cashDue > 0 && splitCashTendered < cashDue;
  const splitChange = cashDue > 0 ? splitCashTendered - cashDue : 0;
  const splitReady = splitRows.length > 0 && !splitRowsInvalid && cashDue >= 0 && !splitCashShort;
  const usedSplitMethods = new Set(splitRows.map((row) => row.method));
  const addableMethods = paymentMethods.filter(
    (option): option is MethodOption & { id: NonCashMethod } =>
      option.id !== "cash" && !usedSplitMethods.has(option.id),
  );

  const focusSplitInput = (target: NonCashMethod | "cash" | "add") => {
    window.setTimeout(() => {
      if (target === "cash") cashRef.current?.focus();
      else if (target === "add") splitAddRef.current?.querySelector("button")?.focus();
      else splitInputRefs.current[target]?.focus();
    }, 0);
  };

  const openSplit = () => {
    setSplitOpen(true);
    setSplitRows([{ method: "qris", input: "" }]);
    setLastEditedSplit(null);
    setSplitAttempted(false);
    setSplitConfirm(null);
    focusSplitInput("qris");
  };

  const leaveSplit = () => {
    setSplitOpen(false);
    setSplitRows([]);
    setSplitAttempted(false);
    setSplitConfirm(null);
    window.setTimeout(() => cashRef.current?.focus(), 0);
  };

  const addSplitRow = (methodId: NonCashMethod) => {
    setSplitRows((rows) => (rows.some((row) => row.method === methodId) ? rows : [...rows, { method: methodId, input: "" }]));
    focusSplitInput(methodId);
  };

  const removeSplitRow = (index: number) => {
    const next = splitRows.filter((_, rowIndex) => rowIndex !== index);
    if (next.length === 0) {
      // Tanpa bagian non-tunai, pembayaran kembali ke satu metode (Tunai).
      leaveSplit();
      return;
    }
    setSplitRows(next);
    const neighbour = next[index] ?? next[index - 1];
    focusSplitInput(neighbour.method);
  };

  const fillSplitRemainder = (index: number) => {
    const others = nonCashSum - splitAmounts[index];
    const open = total - others;
    // Bila kasir sudah mengetik uang tunai yang kurang dari sisa, baris ini
    // menutup selisihnya (mis. "tunai 20 ribu, sisanya QRIS").
    const cashTyped = cashInput === "" ? 0 : Number(cashInput);
    const amount = cashTyped > 0 && cashTyped < open ? open - cashTyped : open;
    setLastEditedSplit(splitRows[index].method);
    setSplitRows((rows) =>
      rows.map((row, rowIndex) => (rowIndex === index ? { ...row, input: String(Math.max(0, amount)) } : row)),
    );
    focusSplitInput(splitRows[index].method);
  };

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

  // Split: sisa dan kembalian dibacakan setelah kasir berhenti mengetik.
  const [splitAnnouncement, setSplitAnnouncement] = useState("");
  const splitSummary = !splitOpen
    ? ""
    : cashDue < 0
      ? `Non-tunai melebihi total ${formatRupiah(-cashDue)}`
      : cashDue === 0
        ? "Lunas tanpa tunai"
        : splitCashShort
          ? `Sisa tunai ${formatRupiah(cashDue)}, uang kurang ${formatRupiah(cashDue - splitCashTendered)}`
          : cashInput === ""
            ? `Sisa tunai ${formatRupiah(cashDue)}`
            : `Sisa tunai ${formatRupiah(cashDue)}, kembalian ${formatRupiah(splitChange)}`;
  useEffect(() => {
    if (splitSummary === "") {
      setSplitAnnouncement("");
      return;
    }
    const timer = window.setTimeout(() => setSplitAnnouncement(splitSummary), 700);
    return () => window.clearTimeout(timer);
  }, [splitSummary]);

  // F4: chip "000" mati bila input kosong, angka sudah ≥ 5 digit (mis. 50.000
  // tidak bisa jadi 50.000.000), atau hasilnya > 10× total belanja sekaligus
  // > Rp1.000.000. Ketik 50 lalu 000 = 50.000 dan 150 lalu 000 = 150.000 tetap jalan.
  const cashWithZeros = `${cashInput}000`;
  const canAppendZeros =
    cashInput !== "" &&
    cashInput.length < 5 &&
    cashWithZeros.length <= MAX_CASH_DIGITS &&
    !(Number(cashWithZeros) > total * 10 && Number(cashWithZeros) > 1_000_000);
  // Split: aturan yang sama, tapi patokannya sisa tunai, bukan total belanja.
  const splitCashSuggestions = buildCashSuggestions(Math.max(0, cashDue));
  const splitCanAppendZeros =
    cashDue > 0 &&
    cashInput !== "" &&
    cashInput.length < 5 &&
    cashWithZeros.length <= MAX_CASH_DIGITS &&
    !(Number(cashWithZeros) > cashDue * 10 && Number(cashWithZeros) > 1_000_000);

  const clearCashInput = () => {
    setCashInput("");
    setShortageWarning(false);
    cashRef.current?.focus();
  };

  useEffect(() => {
    if (result) doneRef.current?.focus();
  }, [result]);

  useEffect(() => {
    const releaseScrollLock = lockBodyScroll();

    const handleKeyDown = (event: KeyboardEvent) => {
      // Layar lunas: huruf/angka pertama milik pembeli berikutnya (biasanya
      // scan barcode) — jangan tertelan tombol "Transaksi baru".
      if (
        result &&
        onNextSale &&
        // Ketikan di isian nomor WA milik nomor itu, bukan pembeli berikutnya.
        !(event.target instanceof HTMLInputElement) &&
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
      // Split: konfirmasi terbuka → Esc menutup konfirmasi (nominal tetap).
      // Split berisi nominal → minta konfirmasi dulu; kosong → kembali ke Tunai.
      if (splitOpen) {
        event.preventDefault();
        if (splitConfirm) {
          setSplitConfirm(null);
          const firstRow = splitRows[0];
          if (firstRow) splitInputRefs.current[firstRow.method]?.focus();
          return;
        }
        if (splitDirty) {
          setSplitConfirm("leave");
          window.setTimeout(() => splitKeepRef.current?.focus(), 0);
          return;
        }
        leaveSplit();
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
      releaseScrollLock();
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose, dirty, result, onNextSale, method, nonCashOpen, splitOpen, splitConfirm, splitDirty, splitRows]);

  const completePayment = (received: number) => {
    // Ref langsung berubah, jadi klik/Enter kedua sebelum render ulang ditolak.
    if (submittingRef.current) return;
    if (method === "cash" && received < total) {
      setShortageWarning(true);
      cashRef.current?.focus();
      return;
    }

    finishPayment([
      method === "cash"
        ? { method: "cash", amount: total, tenderedAmount: received, changeAmount: received - total }
        : { method, amount: total, tenderedAmount: null, changeAmount: 0 },
    ]);
  };

  const finishPayment = (parts: PaymentPart[]) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);

    const paymentResult = buildResult(parts, total, createTransactionNumber(), new Date().toISOString());
    setResult(paymentResult);
    onComplete(paymentResult);
  };

  const handleSplitSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (submittingRef.current || splitConfirm) return;
    if (!splitReady) {
      setSplitAttempted(true);
      setShortageWarning(true);
      // Bawa fokus ke isian pertama yang perlu dibetulkan.
      const firstBad = splitRows.findIndex(
        (row, index) => row.input === "" || splitAmounts[index] === 0 || splitAmounts[index] > total - (nonCashSum - splitAmounts[index]),
      );
      if (firstBad !== -1) splitInputRefs.current[splitRows[firstBad].method]?.focus();
      else cashRef.current?.focus();
      return;
    }

    const parts: PaymentPart[] = splitRows.map((row, index) => ({
      method: row.method,
      amount: splitAmounts[index],
      tenderedAmount: null,
      changeAmount: 0,
    }));
    if (cashDue > 0) {
      parts.push({
        method: "cash",
        amount: cashDue,
        tenderedAmount: splitCashTendered,
        changeAmount: splitCashTendered - cashDue,
      });
    }
    finishPayment(parts);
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
  const waHref = result
    ? `https://wa.me/${waPhoneInvalid ? "" : waDigits}?text=${encodeURIComponent(
        buildWhatsAppText(snapshot.lines, result, snapshot.orderDiscountAmount, {
          name: storeName,
          address: storeAddress,
        }),
      )}`
    : undefined;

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
              // Split berisi nominal: konfirmasi dulu sebelum semuanya dibuang.
              if (!result && splitOpen) {
                if (dirty) {
                  setSplitConfirm("close");
                  window.setTimeout(() => splitKeepRef.current?.focus(), 0);
                  return;
                }
                onClose();
                return;
              }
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

              {/* Split tanpa kembalian: angka penutupnya total dibayar, bukan bagian tunai. */}
              {result.method === "cash" && (result.payments.length === 1 || result.change > 0) ? (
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
                {result.payments.length > 1 &&
                  result.payments.flatMap((part) => [
                    <div key={part.method} className="flex justify-between gap-3 py-2">
                      <dt className="text-muted">Bayar {methodLabelOf(part.method)}</dt>
                      <dd className="font-semibold tabular">{formatRupiah(part.amount)}</dd>
                    </div>,
                    ...(part.method === "cash" && part.tenderedAmount !== null
                      ? [
                          <div key="cash-tendered" className="flex justify-between gap-3 py-2">
                            <dt className="text-muted">Uang diterima</dt>
                            <dd className="font-semibold tabular">{formatRupiah(part.tenderedAmount)}</dd>
                          </div>,
                        ]
                      : []),
                  ])}
                {/* F18: uang pas sudah tampil sebagai angka penutup; baris "Uang diterima" hanya mengulang. */}
                {result.method === "cash" && result.payments.length === 1 && result.change > 0 && (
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
                <button
                  type="button"
                  onClick={() => {
                    setWaPanelOpen((open) => !open);
                    if (!waPanelOpen) window.setTimeout(() => waPhoneRef.current?.focus(), 0);
                  }}
                  aria-expanded={waPanelOpen}
                  aria-controls="wa-send-panel"
                  className={[
                    "inline-flex h-12 items-center justify-center gap-2 rounded-[6px] border text-[15px] font-semibold transition-colors",
                    waPanelOpen ? "border-brand bg-brand-soft text-brand" : "border-line hover:bg-surface-muted",
                  ].join(" ")}
                >
                  <MessageCircle className="size-[18px]" aria-hidden />
                  Kirim WA
                </button>
              </div>

              {/* F19: nomor pembeli opsional. Kosong = buka WhatsApp tanpa nomor (pilih kontak di sana). */}
              {waPanelOpen && (
                <div id="wa-send-panel" className="mt-2 rounded-[6px] border border-line p-3">
                  <label htmlFor="wa-buyer-phone" className="block text-[13px] font-semibold">
                    Nomor WA pembeli <span className="font-normal text-muted">(opsional)</span>
                  </label>
                  <div className="mt-1.5 flex gap-2">
                    <input
                      ref={waPhoneRef}
                      id="wa-buyer-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="off"
                      value={waPhone}
                      onChange={(event) => setWaPhone(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          waLinkRef.current?.click();
                        }
                      }}
                      placeholder="contoh 0812 3456 7890"
                      aria-invalid={waPhoneInvalid ? true : undefined}
                      aria-describedby={waPhoneInvalid ? "wa-buyer-phone-error" : "wa-buyer-phone-hint"}
                      className={[
                        "h-11 min-w-0 flex-1 rounded-[6px] border-[1.5px] bg-surface px-3 text-[16px] tabular outline-none placeholder:text-muted/70 focus:border-brand",
                        waPhoneInvalid ? "border-danger" : "border-line",
                      ].join(" ")}
                    />
                    <a
                      ref={waLinkRef}
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-disabled={waPhoneInvalid ? true : undefined}
                      onClick={(event) => {
                        if (waPhoneInvalid) {
                          event.preventDefault();
                          waPhoneRef.current?.focus();
                        }
                      }}
                      className="inline-flex h-11 shrink-0 items-center justify-center rounded-[6px] bg-brand px-4 text-[15px] font-semibold text-on-brand transition-colors hover:bg-brand-strong aria-disabled:opacity-45"
                    >
                      Kirim
                    </a>
                  </div>
                  {waPhoneInvalid ? (
                    <p id="wa-buyer-phone-error" className="mt-1 text-[13px] font-semibold text-danger">
                      Nomor WA tidak valid. Kosongkan untuk memilih kontak di WhatsApp.
                    </p>
                  ) : (
                    <p id="wa-buyer-phone-hint" className="mt-1 text-[13px] text-muted">
                      Kosongkan untuk memilih kontak di WhatsApp.
                    </p>
                  )}
                </div>
              )}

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

              {splitOpen ? (
                <form onSubmit={handleSplitSubmit} className="mt-4" noValidate>
                  <fieldset>
                    <legend className="text-[15px] font-semibold">Bagi pembayaran</legend>
                    <p className="mt-0.5 text-[13px] text-muted">
                      Isi bagian non-tunai. Sisanya dibayar tunai.
                    </p>
                    <ul className="mt-2 divide-y divide-line border-y border-line">
                      {splitRows.map((row, index) => {
                        const option = paymentMethods.find((entry) => entry.id === row.method) ?? paymentMethods[1];
                        const Icon = option.icon;
                        const error = splitRowErrors[index];
                        const inputId = `split-${row.method}`;
                        const errorId = `${inputId}-error`;
                        const nextTarget = splitRows[index + 1]?.method;
                        return (
                          <li key={row.method} className="py-2">
                            <div className="flex min-w-0 items-center gap-2">
                              <label
                                htmlFor={inputId}
                                className="flex w-[5.5rem] shrink-0 items-center gap-1.5 text-[15px] font-semibold"
                              >
                                <Icon className="size-4 shrink-0 text-muted" aria-hidden />
                                {option.label}
                              </label>
                              <div className="relative min-w-0 flex-1">
                                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[16px] font-bold text-muted">
                                  Rp
                                </span>
                                <input
                                  ref={(node) => {
                                    splitInputRefs.current[row.method] = node;
                                  }}
                                  id={inputId}
                                  type="text"
                                  inputMode="numeric"
                                  autoComplete="off"
                                  value={row.input === "" ? "" : formatNumber(Number(row.input))}
                                  onChange={(event) => {
                                    const digits = digitsOnly(event.target.value);
                                    setLastEditedSplit(row.method);
                                    setSplitRows((rows) =>
                                      rows.map((entry, rowIndex) => (rowIndex === index ? { ...entry, input: digits } : entry)),
                                    );
                                  }}
                                  onKeyDown={(event) => {
                                    // Enter di baris non-tunai pindah ke isian berikutnya,
                                    // bukan langsung menyelesaikan pembayaran.
                                    if (event.key !== "Enter") return;
                                    event.preventDefault();
                                    if (nextTarget) splitInputRefs.current[nextTarget]?.focus();
                                    else if (cashDue > 0) cashRef.current?.focus();
                                    else event.currentTarget.form?.requestSubmit();
                                  }}
                                  placeholder="0"
                                  aria-invalid={error ? true : undefined}
                                  aria-describedby={error ? errorId : undefined}
                                  className={[
                                    "h-12 w-full rounded-[6px] border-[1.5px] bg-surface pl-10 pr-2 text-[18px] font-bold tabular outline-none placeholder:font-normal placeholder:text-muted focus:border-brand focus-visible:outline-none",
                                    error ? "border-danger" : "border-foreground/80",
                                  ].join(" ")}
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => fillSplitRemainder(index)}
                                aria-label={`Isi ${option.label} dengan sisa tagihan`}
                                className="h-11 shrink-0 rounded-[6px] border border-line px-2.5 text-[14px] font-semibold transition-colors hover:bg-surface-muted"
                              >
                                Sisa
                              </button>
                              <button
                                type="button"
                                onClick={() => removeSplitRow(index)}
                                aria-label={`Hapus bagian ${option.label}`}
                                className="grid size-11 shrink-0 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-danger"
                              >
                                <Trash2 className="size-[18px]" aria-hidden />
                              </button>
                            </div>
                            {error && (
                              <p id={errorId} className="mt-1 text-[13px] font-semibold text-danger">
                                {error}
                              </p>
                            )}
                          </li>
                        );
                      })}
                    </ul>

                    {addableMethods.length > 0 && (
                      <div ref={splitAddRef} className="mt-2 flex flex-wrap items-center gap-2" role="group" aria-label="Tambah metode">
                        {addableMethods.map((option) => (
                          <button
                            key={option.id}
                            type="button"
                            onClick={() => addSplitRow(option.id)}
                            aria-label={`Tambah ${option.label}`}
                            className="inline-flex h-11 items-center gap-1.5 rounded-[6px] border border-line px-3 text-[15px] font-semibold transition-colors hover:bg-surface-muted"
                          >
                            <Plus className="size-4" aria-hidden />
                            {option.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </fieldset>

                  <div className="mt-4 flex items-baseline justify-between gap-3">
                    <label htmlFor="cash-received" className="text-[15px] font-semibold">
                      Tunai diterima
                    </label>
                    <span className="text-[15px] text-muted tabular">
                      Sisa tunai{" "}
                      <span className="text-[18px] font-bold text-foreground">{formatRupiah(Math.max(0, cashDue))}</span>
                    </span>
                  </div>
                  <div className="relative mt-1.5">
                    <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[24px] font-bold text-muted">
                      Rp
                    </span>
                    <input
                      ref={cashRef}
                      id="cash-received"
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      disabled={cashDue <= 0}
                      value={cashDue <= 0 || cashInput === "" ? "" : formatNumber(Number(cashInput))}
                      onChange={(event) => {
                        setShortageWarning(false);
                        setCashInput(digitsOnly(event.target.value));
                      }}
                      placeholder={cashDue <= 0 ? "Tidak perlu tunai" : "0"}
                      aria-describedby="split-cash-hint"
                      className="h-14 w-full rounded-[6px] border-[1.5px] border-foreground/80 bg-surface pl-12 pr-3 text-[24px] font-bold tabular outline-none placeholder:text-[16px] placeholder:font-normal placeholder:text-muted focus:border-brand focus-visible:outline-none disabled:cursor-not-allowed disabled:border-line disabled:bg-surface-muted"
                    />
                  </div>

                  {/* F14: saran uang & chip "000" yang sama dengan langkah Tunai, dihitung dari sisa tunai. */}
                  {cashDue > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {splitCashSuggestions.map((amount) => (
                        <button
                          key={amount}
                          type="button"
                          onClick={() => {
                            setShortageWarning(false);
                            setCashInput(String(amount));
                            cashRef.current?.focus();
                          }}
                          className={[
                            "h-11 rounded-[6px] border px-3 text-[15px] font-semibold tabular transition-colors",
                            cashInput !== "" && Number(cashInput) === amount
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
                          if (splitCanAppendZeros) {
                            setShortageWarning(false);
                            setCashInput(cashWithZeros.slice(0, MAX_CASH_DIGITS));
                          }
                          cashRef.current?.focus();
                        }}
                        disabled={!splitCanAppendZeros}
                        aria-label="Tambah tiga nol"
                        className="h-11 rounded-[6px] border border-line px-3 text-[15px] font-semibold tabular transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-transparent"
                      >
                        000
                      </button>
                    </div>
                  )}

                  <p className="sr-only" aria-live="polite">
                    {splitAnnouncement}
                  </p>
                  <div className="mt-3 flex min-h-[2.75rem] min-w-0 flex-wrap items-end justify-between gap-x-3 gap-y-1">
                    {cashDue < 0 ? (
                      <span id="split-cash-hint" className="self-center text-[15px] font-semibold text-danger">
                        Non-tunai melebihi total {formatRupiah(-cashDue)}.
                      </span>
                    ) : cashDue === 0 ? (
                      <span id="split-cash-hint" className="self-center text-[15px] text-muted">
                        Lunas tanpa tunai.
                      </span>
                    ) : splitCashShort ? (
                      <span
                        id="split-cash-hint"
                        className={`self-center text-[16px] font-semibold ${shortageWarning ? "text-danger" : "text-muted"}`}
                      >
                        Uang kurang {formatRupiah(cashDue - splitCashTendered)}
                      </span>
                    ) : cashInput === "" ? (
                      <span id="split-cash-hint" className="self-center text-[14px] text-muted">
                        Kosongkan untuk uang pas.
                      </span>
                    ) : (
                      <>
                        <span id="split-cash-hint" className="min-w-0 shrink-0 pb-2 text-[16px] font-semibold">
                          Kembalian
                        </span>
                        <span className="garis-dua min-w-0 whitespace-nowrap text-[clamp(1.75rem,7vw,2.5rem)] font-bold leading-none tabular">
                          {formatRupiah(splitChange)}
                        </span>
                      </>
                    )}
                  </div>

                  {splitRows.length > 0 && (
                    <p className="mt-2 text-pretty text-[13px] text-muted">
                      Pastikan {joinWithDan(splitRows.map((row) => methodLabelOf(row.method)))} sudah masuk sebelum menekan Bayar.
                    </p>
                  )}

                  {splitConfirm && (
                    <div
                      role="alertdialog"
                      aria-labelledby="split-confirm-text"
                      className="mt-3 rounded-[6px] border border-line bg-surface-muted p-3"
                    >
                      <p id="split-confirm-text" className="text-[15px] font-semibold">
                        {splitConfirm === "close"
                          ? "Batalkan pembayaran? Nominal yang sudah dibagi akan dihapus."
                          : "Kembali ke satu metode? Nominal yang sudah dibagi akan dihapus."}
                      </p>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <button
                          ref={splitKeepRef}
                          type="button"
                          onClick={() => {
                            setSplitConfirm(null);
                            const firstRow = splitRows[0];
                            if (firstRow) focusSplitInput(firstRow.method);
                          }}
                          className="h-11 rounded-[6px] border border-line bg-surface px-2 text-[15px] font-semibold transition-colors hover:bg-surface-muted"
                        >
                          Lanjut membagi
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (splitConfirm === "close") onClose();
                            else leaveSplit();
                          }}
                          className="h-11 rounded-[6px] border border-danger/45 bg-surface px-2 text-[15px] font-semibold text-danger transition-colors hover:bg-danger-soft"
                        >
                          {splitConfirm === "close" ? "Ya, batalkan" : "Ya, hapus"}
                        </button>
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    aria-disabled={!splitReady || submitting}
                    disabled={submitting}
                    className={[
                      "mt-4 flex h-14 w-full min-w-0 items-center justify-between gap-2 rounded-[6px] px-5 text-[18px] font-bold transition-colors tabular",
                      splitReady
                        ? "bg-brand text-on-brand hover:bg-brand-strong"
                        : "border border-line bg-surface text-muted hover:bg-surface-muted",
                      "disabled:cursor-not-allowed disabled:opacity-45",
                    ].join(" ")}
                  >
                    {splitReady
                      ? `Bayar · ${formatRupiah(total)}`
                      : cashDue < 0
                        ? "Non-tunai melebihi total"
                        : splitCashShort
                          ? `Kurang ${formatRupiah(cashDue - splitCashTendered)}`
                          : "Lengkapi nominal"}
                    {splitReady && (
                      <kbd className="hidden rounded-[4px] border border-current/40 px-1.5 text-[12px] font-semibold opacity-80 sm:inline">
                        Enter
                      </kbd>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (splitDirty) {
                        setSplitConfirm("leave");
                        window.setTimeout(() => splitKeepRef.current?.focus(), 0);
                        return;
                      }
                      leaveSplit();
                    }}
                    className="mt-2 h-11 w-full rounded-[6px] text-[15px] font-semibold text-muted underline underline-offset-4 transition-colors hover:bg-surface-muted hover:text-foreground"
                  >
                    Kembali ke satu metode
                  </button>
                </form>
              ) : method === "cash" && !nonCashOpen ? (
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

                  <div className={`mt-2 grid gap-2 ${allowSplit && total > 0 ? "grid-cols-2" : "grid-cols-1"}`}>
                    <button
                      type="button"
                      onClick={() => {
                        setMethod("qris");
                        setNonCashOpen(true);
                        window.setTimeout(() => methodRefs.current.qris?.focus(), 0);
                      }}
                      className="h-11 w-full rounded-[6px] border border-line px-2 text-[15px] font-semibold transition-colors hover:bg-surface-muted"
                    >
                      Bayar non-tunai
                    </button>
                    {allowSplit && total > 0 && (
                      <button
                        type="button"
                        onClick={openSplit}
                        className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-[6px] border border-line px-2 text-[15px] font-semibold transition-colors hover:bg-surface-muted"
                      >
                        <Split className="size-4 shrink-0" aria-hidden />
                        Bagi pembayaran
                      </button>
                    )}
                  </div>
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
              {line.modifiers.map((modifier, modifierIndex) => (
                <p key={modifierIndex} className="flex justify-between gap-2 pl-2">
                  <span className="min-w-0 break-words">+ {modifier.name}</span>
                  {modifier.price && <span className="shrink-0">{modifier.price}</span>}
                </p>
              ))}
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
            {result.payments.length > 1 ? (
              result.payments.map((part) => (
                <div key={part.method}>
                  <p className="flex justify-between">
                    <span>{methodLabelOf(part.method)}</span>
                    <span>{formatRupiah(part.amount)}</span>
                  </p>
                  {part.method === "cash" && part.tenderedAmount !== null && (
                    <>
                      <p className="flex justify-between">
                        <span>Uang diterima</span>
                        <span>{formatRupiah(part.tenderedAmount)}</span>
                      </p>
                      <p className="flex justify-between">
                        <span>{part.changeAmount === 0 ? "Uang pas" : "Kembalian"}</span>
                        {part.changeAmount !== 0 && <span>{formatRupiah(part.changeAmount)}</span>}
                      </p>
                    </>
                  )}
                </div>
              ))
            ) : (
              <>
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
              </>
            )}
          </div>
          <p className="mt-2 text-center">Terima kasih</p>
          <ReceiptWatermark hidden={watermarkHidden} />
        </div>
      )}
    </div>
  );
}
