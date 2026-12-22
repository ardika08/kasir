const rupiahFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const numberFormatter = new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: 0,
});

const dateTimeFormatter = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatRupiah(value: number): string {
  return rupiahFormatter.format(value).replace(/\u00a0/g, "");
}

const decimalFormatters = new Map<number, Intl.NumberFormat>();

/** Angka format Indonesia; `maxFractionDigits` > 0 untuk qty pecahan (0,5 kg). */
export function formatNumber(value: number, maxFractionDigits = 0): string {
  if (maxFractionDigits <= 0) return numberFormatter.format(value);

  let formatter = decimalFormatters.get(maxFractionDigits);
  if (!formatter) {
    formatter = new Intl.NumberFormat("id-ID", { maximumFractionDigits: maxFractionDigits });
    decimalFormatters.set(maxFractionDigits, formatter);
  }
  return formatter.format(value);
}

/** Qty dengan satuan, termasuk pecahan (mis. "0,5 kg"); maksimal 3 desimal. */
export function formatQty(qty: number, unit?: string | null): string {
  const amount = formatNumber(qty, 3);
  const trimmedUnit = unit?.trim();
  return trimmedUnit ? `${amount} ${trimmedUnit}` : amount;
}

/** Gabungkan kuantitas per satuan, mis. "2 pcs · 0,5 kg". */
export function formatQuantities(
  quantities: Array<{ unit: string | null; qty: number }>,
): string {
  return quantities
    .filter((entry) => entry.qty > 0)
    .map((entry) => formatQty(entry.qty, entry.unit))
    .join(" · ");
}

export function formatDateTime(isoDate: string): string {
  const date = new Date(isoDate);

  if (Number.isNaN(date.getTime())) return "—";

  return dateTimeFormatter.format(date);
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);

  if (parts.length === 0) return "?";

  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}
