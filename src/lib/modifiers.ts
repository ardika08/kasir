import {
  sortModifierOptions,
  type ModifierGroup,
  type ModifierOption,
  type SelectedModifier,
} from "../data/modifiers";
import { formatNumber, formatRupiah } from "./format";

/** Total harga tambahan satu unit (Rupiah bulat, sama dengan server). */
export function modifiersTotal(modifiers: SelectedModifier[] | undefined | null): number {
  if (!modifiers || modifiers.length === 0) return 0;
  return modifiers.reduce((sum, modifier) => sum + Math.max(0, Number(modifier.price) || 0), 0);
}

/** Tanda tangan opsi terurut; dipakai sebagai identitas baris keranjang. */
export function modifierSignature(modifiers: SelectedModifier[] | undefined | null): string {
  if (!modifiers || modifiers.length === 0) return "";
  return modifiers
    .map((modifier) => modifier.optionId)
    .sort()
    .join(",");
}

/** Identitas baris: produk saja untuk baris tanpa pilihan (kompatibel dengan data lama). */
export function lineKeyFor(productId: string, modifiers: SelectedModifier[] | undefined | null): string {
  const signature = modifierSignature(modifiers);
  return signature === "" ? productId : `${productId}|${signature}`;
}

/**
 * Teks ringkas seperti server (`ModifierSnapshot::label`):
 * "Less Sugar, Extra Shot (Rp5.000)". Harga hanya bila > Rp0.
 */
export function modifiersLabel(modifiers: SelectedModifier[] | undefined | null): string {
  if (!modifiers || modifiers.length === 0) return "";
  return modifiers
    .map((modifier) =>
      modifier.price > 0 ? `${modifier.optionName} (${formatRupiah(modifier.price)})` : modifier.optionName,
    )
    .join(", ");
}

/** Versi UI kasir: "Less Sugar, + Extra Shot Rp5.000". */
export function modifiersInlineLabel(modifiers: SelectedModifier[] | undefined | null): string {
  if (!modifiers || modifiers.length === 0) return "";
  return modifiers
    .map((modifier) =>
      modifier.price > 0
        ? `+ ${modifier.optionName} ${formatRupiah(modifier.price)}`
        : modifier.optionName,
    )
    .join(", ");
}

/** Harga tambahan untuk baris struk thermal ("5.000"), kosong bila Rp0. */
export function modifierReceiptPrice(price: number): string {
  return price > 0 ? formatNumber(price) : "";
}

/** Batas pilihan efektif: tidak bisa memilih lebih banyak dari jumlah opsi. */
export function effectiveMax(group: ModifierGroup): number {
  return Math.max(1, Math.min(group.maxSelect, group.options.length || 1));
}

export function isRequiredGroup(group: ModifierGroup): boolean {
  return group.minSelect >= 1;
}

export function isSingleChoice(group: ModifierGroup): boolean {
  return effectiveMax(group) === 1;
}

/** Keterangan aturan: "Pilih 1", "Pilih maks 2", "Pilih min 1, maks 3". */
export function selectionRuleText(group: ModifierGroup): string {
  const max = effectiveMax(group);
  const min = Math.min(group.minSelect, max);
  if (max === 1) return "Pilih 1";
  if (min <= 0) return `Pilih maks ${max}`;
  if (min === max) return `Pilih ${max}`;
  return `Pilih min ${min}, maks ${max}`;
}

export function availableOptions(group: ModifierGroup): ModifierOption[] {
  return group.options.filter((option) => option.isAvailable);
}

export type SelectionIssue = {
  groupId: string;
  message: string;
  /** unavailable = opsi tersedia kurang dari minimal (server menolak item). */
  kind: "unavailable" | "min" | "max";
};

/**
 * Periksa pilihan terhadap aturan grup (sama dengan validasi checkout online).
 * Mengembalikan daftar masalah; kosong = sah.
 */
export function validateSelection(
  groups: ModifierGroup[],
  selected: ReadonlySet<string>,
  productName: string,
): SelectionIssue[] {
  const issues: SelectionIssue[] = [];

  for (const group of groups) {
    const max = effectiveMax(group);
    const min = Math.min(group.minSelect, max);
    const count = group.options.filter((option) => selected.has(option.id)).length;

    // Sama dengan server: opsi tersedia < min_select → item ditolak.
    if (min > 0 && availableOptions(group).length < min && count < min) {
      issues.push({
        groupId: group.id,
        kind: "unavailable",
        message: `Pilihan "${group.name}" untuk ${productName} sedang tidak tersedia.`,
      });
      continue;
    }
    if (count < min) {
      issues.push({
        groupId: group.id,
        kind: "min",
        message:
          min === 1 ? `Pilih ${group.name} dulu.` : `Pilih minimal ${min} untuk "${group.name}".`,
      });
    } else if (count > max) {
      issues.push({ groupId: group.id, kind: "max", message: `Maksimal ${max} pilihan untuk "${group.name}".` });
    }
  }

  return issues;
}

/**
 * Pilihan awal panel. Grup wajib pilih-1 sengaja tidak dipilih otomatis agar
 * kasir sadar memilih, kecuali hanya ada satu opsi yang tersedia.
 */
export function defaultSelection(groups: ModifierGroup[]): Set<string> {
  const selected = new Set<string>();
  for (const group of groups) {
    if (!isRequiredGroup(group)) continue;
    const available = availableOptions(group);
    if (available.length === 1 && effectiveMax(group) >= 1) selected.add(available[0].id);
  }
  return selected;
}

/**
 * Snapshot pilihan terurut sesuai urutan grup di produk lalu urutan opsi,
 * sama dengan urutan snapshot server untuk checkout online.
 */
export function buildSelection(groups: ModifierGroup[], selected: ReadonlySet<string>): SelectedModifier[] {
  const result: SelectedModifier[] = [];
  for (const group of groups) {
    for (const option of sortModifierOptions(group.options)) {
      if (!selected.has(option.id)) continue;
      result.push({
        groupId: group.id,
        groupName: group.name,
        optionId: option.id,
        optionName: option.name,
        price: Math.max(0, Math.round(Number(option.price) || 0)),
      });
    }
  }
  return result;
}

/** Bersihkan snapshot dari penyimpanan/API (camelCase atau snake_case). */
/**
 * Snapshot pilihan yang sah untuk dihitung & dikirim: punya id opsi DAN id grup.
 * Satu filter untuk total lokal (`sanitizeModifiers`) dan payload (`toApiModifiers`)
 * agar total di perangkat sama dengan yang dihitung server.
 */
export function isValidModifier(modifier: Pick<SelectedModifier, "optionId" | "groupId">): boolean {
  return modifier.optionId !== "" && modifier.groupId !== "";
}

export function sanitizeModifiers(raw: unknown): SelectedModifier[] {
  if (!Array.isArray(raw)) return [];
  const result: SelectedModifier[] = [];
  const seen = new Set<string>();

  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const record = entry as Record<string, unknown>;
    const optionId = String(record.optionId ?? record.option_id ?? "");
    const groupId = String(record.groupId ?? record.group_id ?? "");
    if (!isValidModifier({ optionId, groupId }) || seen.has(optionId)) continue;
    seen.add(optionId);
    const price = Number(record.price);
    result.push({
      optionId,
      groupId,
      groupName: String(record.groupName ?? record.group_name ?? ""),
      optionName: String(record.optionName ?? record.option_name ?? "Pilihan"),
      price: Number.isFinite(price) && price > 0 ? Math.round(price) : 0,
    });
  }

  return result.slice(0, 30);
}

/** Payload API item (`modifiers[]`) dengan snapshot lengkap untuk sinkron offline. */
export function toApiModifiers(modifiers: SelectedModifier[] | undefined | null) {
  return (modifiers ?? [])
    .filter(isValidModifier)
    .map((modifier) => ({
      option_id: modifier.optionId,
      group_id: modifier.groupId,
      option_name: modifier.optionName.slice(0, 80),
      group_name: modifier.groupName.slice(0, 80),
      price: Math.max(0, modifier.price),
    }));
}

/** Bentuk grup dari API (admin, `/sync/pull`, atau katalog publik). */
export type ApiModifierGroupShape = {
  id: string;
  name: string;
  min_select: number | string | null | undefined;
  max_select: number | string | null | undefined;
  sort_order?: number | string | null;
  options?: Array<{
    id: string;
    name: string;
    price: number | string | null | undefined;
    is_available?: boolean | null;
    sort_order?: number | string | null;
  }> | null;
};

/** Satu pemetaan grup API → bentuk aplikasi (dipakai kasir & katalog publik). */
export function modifierGroupFromApiShape(api: ApiModifierGroupShape): ModifierGroup {
  const maxSelect = Math.max(1, Math.round(Number(api.max_select) || 1));
  return {
    id: api.id,
    name: api.name,
    minSelect: Math.min(maxSelect, Math.max(0, Math.round(Number(api.min_select) || 0))),
    maxSelect,
    sortOrder: Number(api.sort_order) || 0,
    options: sortModifierOptions(
      (api.options ?? [])
        .filter((option) => option && typeof option.id === "string")
        .map((option, index) => ({
          id: option.id,
          name: option.name,
          price: Math.max(0, Math.round(Number(option.price) || 0)),
          isAvailable: option.is_available !== false,
          sortOrder: Number.isFinite(Number(option.sort_order)) ? Number(option.sort_order) : index + 1,
        })),
    ),
  };
}

/** Grup aktif milik produk, urut sesuai urutan di produk. Grup tanpa opsi dilewati. */
export function resolveProductGroups(
  groupIds: readonly string[] | undefined,
  groups: ModifierGroup[],
): ModifierGroup[] {
  if (!groupIds || groupIds.length === 0) return [];
  const byId = new Map(groups.map((group) => [group.id, group]));
  const result: ModifierGroup[] = [];
  for (const id of groupIds) {
    const group = byId.get(id);
    if (group && group.options.length > 0 && !result.includes(group)) {
      result.push({ ...group, options: sortModifierOptions(group.options) });
    }
  }
  return result;
}
