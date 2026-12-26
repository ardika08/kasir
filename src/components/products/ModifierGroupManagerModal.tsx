import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ListChecks,
  Pencil,
  Plus,
  Search,
  Trash2,
  WifiOff,
  X,
} from "lucide-react";
import {
  MAX_GROUPS_PER_PRODUCT,
  MAX_OPTIONS_PER_GROUP,
  MAX_SELECT_LIMIT,
  MODIFIER_NAME_MAX,
  MODIFIER_PRICE_MAX,
  normalizeModifierName,
  type ModifierGroup,
} from "../../data/modifiers";
import type { InventoryProduct } from "../../data/inventory";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { formatNumber, formatRupiah } from "../../lib/format";
import { useOnlineStatus } from "../../lib/hooks";
import { isRequiredGroup, selectionRuleText } from "../../lib/modifiers";
import { createModifierId } from "../../lib/modifier-storage";
import { lockBodyScroll } from "../../lib/scroll-lock";
import { compareProductsByName, matchesKeyword, normalizeKeyword } from "../../lib/search";
import ConfirmDialog from "../ui/ConfirmDialog";
import Switch from "../ui/Switch";

type ModifierGroupManagerModalProps = {
  groups: ModifierGroup[];
  products: InventoryProduct[];
  /**
   * `sortOrder` undefined = grup baru (server/perangkat menaruhnya paling akhir).
   * `availabilityChanged` = id opsi yang status habis/tersedianya diubah pengguna atau opsi baru.
   */
  onSave: (
    group: Omit<ModifierGroup, "sortOrder"> & { sortOrder?: number },
    productIds: string[],
    availabilityChanged: string[],
  ) => void;
  onMove: (groupId: string, direction: "up" | "down") => void;
  onDelete: (groupId: string) => void;
  onClose: () => void;
};

type DraftOption = {
  id: string;
  name: string;
  price: string;
  isAvailable: boolean;
};

type Draft = {
  id: string;
  isNew: boolean;
  name: string;
  required: boolean;
  minSelect: string;
  maxSelect: string;
  options: DraftOption[];
  productIds: string[];
  /** Status tersedia tiap opsi saat editor dibuka (opsi baru tidak ada di sini). */
  initialAvailability: Record<string, boolean>;
};

type DraftErrors = {
  name?: string;
  minSelect?: string;
  maxSelect?: string;
  options?: string;
  optionRows: Record<string, { name?: string; price?: string }>;
  products?: string;
};

function newOption(): DraftOption {
  return { id: createModifierId("option"), name: "", price: "0", isAvailable: true };
}

function draftFromGroup(group: ModifierGroup | null, products: InventoryProduct[]): Draft {
  if (!group) {
    return {
      id: createModifierId("group"),
      isNew: true,
      name: "",
      required: false,
      minSelect: "0",
      maxSelect: "1",
      options: [newOption()],
      productIds: [],
      initialAvailability: {},
    };
  }
  return {
    id: group.id,
    isNew: false,
    name: group.name,
    required: group.minSelect >= 1,
    minSelect: String(group.minSelect),
    maxSelect: String(group.maxSelect),
    options: group.options.map((option) => ({
      id: option.id,
      name: option.name,
      price: String(option.price),
      isAvailable: option.isAvailable,
    })),
    productIds: products
      .filter((product) => product.modifierGroupIds?.includes(group.id))
      .map((product) => product.id),
    initialAvailability: Object.fromEntries(group.options.map((option) => [option.id, option.isAvailable])),
  };
}

function parseIntField(value: string): number {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return Number.NaN;
  return Number(trimmed);
}

/** Validasi sama dengan server (`StoreModifierGroupRequest` + `ModifierGroupService`). */
function validateDraft(
  draft: Draft,
  groups: ModifierGroup[],
  products: InventoryProduct[],
): { errors: DraftErrors; valid: boolean } {
  const errors: DraftErrors = { optionRows: {} };
  const name = draft.name.trim();
  if (name === "") errors.name = "Nama grup pilihan wajib diisi.";
  else if (name.length > MODIFIER_NAME_MAX) errors.name = `Nama grup pilihan maksimal ${MODIFIER_NAME_MAX} karakter.`;
  else if (
    groups.some(
      (group) => group.id !== draft.id && normalizeModifierName(group.name) === normalizeModifierName(name),
    )
  ) {
    errors.name = "Nama grup pilihan sudah digunakan.";
  }

  const max = parseIntField(draft.maxSelect);
  const min = draft.required ? parseIntField(draft.minSelect) : 0;
  if (!Number.isInteger(max)) errors.maxSelect = "Maksimal pilihan harus berupa angka.";
  else if (max < 1) errors.maxSelect = "Maksimal pilihan minimal 1.";
  else if (max > MAX_SELECT_LIMIT) errors.maxSelect = `Maksimal pilihan tidak boleh lebih dari ${MAX_SELECT_LIMIT}.`;

  if (draft.required) {
    if (!Number.isInteger(min)) errors.minSelect = "Minimal pilihan harus berupa angka.";
    else if (min < 1) errors.minSelect = "Grup wajib minimal memilih 1.";
    else if (min > MAX_SELECT_LIMIT) errors.minSelect = `Minimal pilihan maksimal ${MAX_SELECT_LIMIT}.`;
    else if (Number.isInteger(max) && min > max) {
      errors.minSelect = "Minimal pilihan tidak boleh lebih dari maksimal pilihan.";
    } else if (min > draft.options.length) {
      errors.minSelect = `Minimal pilihan (${min}) tidak boleh lebih dari jumlah opsi (${draft.options.length}).`;
    }
  }

  if (draft.options.length === 0) errors.options = "Tambahkan minimal 1 opsi.";
  else if (draft.options.length > MAX_OPTIONS_PER_GROUP) {
    errors.options = `Satu grup maksimal memiliki ${MAX_OPTIONS_PER_GROUP} opsi.`;
  }

  const seen = new Set<string>();
  for (const option of draft.options) {
    const row: { name?: string; price?: string } = {};
    const optionName = option.name.trim();
    if (optionName === "") row.name = "Nama opsi wajib diisi.";
    else if (optionName.length > MODIFIER_NAME_MAX) row.name = `Nama opsi maksimal ${MODIFIER_NAME_MAX} karakter.`;
    else if (seen.has(normalizeModifierName(optionName))) row.name = "Nama opsi dalam satu grup tidak boleh sama.";
    seen.add(normalizeModifierName(optionName));

    const priceText = option.price.trim();
    const price = priceText === "" ? 0 : Number(priceText);
    if (!Number.isFinite(price)) row.price = "Harga opsi harus berupa angka.";
    else if (price < 0) row.price = "Harga opsi tidak boleh negatif.";
    else if (price > MODIFIER_PRICE_MAX) row.price = "Harga opsi terlalu besar.";
    else if (!Number.isInteger(price)) row.price = "Harga opsi harus Rupiah bulat.";

    if (row.name || row.price) errors.optionRows[option.id] = row;
  }

  const overLimit = products.filter(
    (product) =>
      draft.productIds.includes(product.id) &&
      !(product.modifierGroupIds ?? []).includes(draft.id) &&
      (product.modifierGroupIds ?? []).length >= MAX_GROUPS_PER_PRODUCT,
  );
  if (overLimit.length > 0) {
    errors.products = `${overLimit[0].name} sudah memiliki ${MAX_GROUPS_PER_PRODUCT} grup topping (batas maksimal).`;
  }

  const valid =
    !errors.name &&
    !errors.minSelect &&
    !errors.maxSelect &&
    !errors.options &&
    !errors.products &&
    Object.keys(errors.optionRows).length === 0;
  return { errors, valid };
}

/**
 * Kelola grup pilihan (topping) toko: daftar, urutan, buat/ubah/hapus, opsi, dan
 * produk yang memakai grup. Pola sama dengan Kelola Kategori (offline-first).
 */
export default function ModifierGroupManagerModal({
  groups,
  products,
  onSave,
  onMove,
  onDelete,
  onClose,
}: ModifierGroupManagerModalProps) {
  const online = useOnlineStatus();
  const dialogRef = useFocusTrap<HTMLDivElement>();
  const nameRef = useRef<HTMLInputElement>(null);
  const newButtonRef = useRef<HTMLButtonElement>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<DraftErrors | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ModifierGroup | null>(null);
  const [productQuery, setProductQuery] = useState("");
  const [status, setStatus] = useState("");

  const layerRef = useRef({ editing: false, confirming: false });
  layerRef.current = { editing: draft !== null, confirming: deleteTarget !== null };

  useEffect(() => {
    const releaseScrollLock = lockBodyScroll();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (layerRef.current.confirming) return;
      if (layerRef.current.editing) {
        setDraft(null);
        setErrors(null);
        return;
      }
      onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      releaseScrollLock();
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  useEffect(() => {
    window.setTimeout(() => {
      if (draft) nameRef.current?.focus();
      else newButtonRef.current?.focus();
    }, 0);
    // Fokus hanya saat berpindah tampilan (daftar ↔ editor).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft?.id]);

  // Setelah percobaan simpan pertama, pesan galat ikut diperbarui saat isian dibetulkan.
  const showingErrors = errors !== null;
  useEffect(() => {
    if (!draft || !showingErrors) return;
    setErrors(validateDraft(draft, groups, products).errors);
  }, [draft, showingErrors, groups, products]);

  const usage = (groupId: string) =>
    products.filter((product) => product.modifierGroupIds?.includes(groupId)).length;

  const sortedProducts = useMemo(() => [...products].sort(compareProductsByName), [products]);
  const visibleProducts = useMemo(() => {
    const keyword = normalizeKeyword(productQuery);
    return sortedProducts.filter((product) => matchesKeyword(product, keyword));
  }, [productQuery, sortedProducts]);

  const openEditor = (group: ModifierGroup | null) => {
    setDraft(draftFromGroup(group, products));
    setErrors(null);
    setProductQuery("");
  };

  const updateDraft = (patch: Partial<Draft>) => {
    setDraft((current) => (current ? { ...current, ...patch } : current));
  };

  const updateOption = (optionId: string, patch: Partial<DraftOption>) => {
    setDraft((current) =>
      current
        ? {
            ...current,
            options: current.options.map((option) => (option.id === optionId ? { ...option, ...patch } : option)),
          }
        : current,
    );
  };

  const moveOption = (index: number, direction: -1 | 1) => {
    setDraft((current) => {
      if (!current) return current;
      const target = index + direction;
      if (target < 0 || target >= current.options.length) return current;
      const options = [...current.options];
      [options[index], options[target]] = [options[target], options[index]];
      return { ...current, options };
    });
  };

  const handleSave = (event: FormEvent) => {
    event.preventDefault();
    if (!draft) return;
    const result = validateDraft(draft, groups, products);
    setErrors(result.errors);
    if (!result.valid) {
      window.setTimeout(() => {
        dialogRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      }, 0);
      return;
    }
    const max = parseIntField(draft.maxSelect);
    const min = draft.required ? parseIntField(draft.minSelect) : 0;
    const existing = groups.find((group) => group.id === draft.id);
    const group: Omit<ModifierGroup, "sortOrder"> & { sortOrder?: number } = {
      id: draft.id,
      name: draft.name.trim(),
      minSelect: min,
      maxSelect: max,
      // Grup baru: undefined → urutan terakhir (maxOrder + 1).
      sortOrder: existing?.sortOrder,
      options: draft.options.map((option, index) => ({
        id: option.id,
        name: option.name.trim(),
        price: option.price.trim() === "" ? 0 : Math.round(Number(option.price)),
        isAvailable: option.isAvailable,
        sortOrder: index + 1,
      })),
    };
    // Hanya opsi baru atau yang statusnya diubah di editor yang mengirim is_available;
    // opsi lain mempertahankan status terkini di server (mis. ditandai habis kasir lain).
    const availabilityChanged = draft.options
      .filter((option) => draft.initialAvailability[option.id] !== option.isAvailable)
      .map((option) => option.id);
    onSave(group, draft.productIds, availabilityChanged);
    setStatus(`Grup ${group.name} disimpan.`);
    setDraft(null);
    setErrors(null);
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    onDelete(deleteTarget.id);
    setStatus(`Grup ${deleteTarget.name} dihapus.`);
    setDeleteTarget(null);
  };

  const iconButton =
    "grid size-11 shrink-0 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-muted";
  const inputClass = (error?: string) =>
    [
      "h-11 w-full rounded-[6px] border bg-surface px-3 text-[15px] outline-none transition-colors placeholder:text-muted focus:border-brand focus-visible:outline-none",
      error ? "border-danger" : "border-line",
    ].join(" ");
  const fieldError = (id: string, message?: string) =>
    message ? (
      <p id={id} className="mt-1.5 text-[13px] font-medium text-danger">
        {message}
      </p>
    ) : null;

  const previewRule = (() => {
    if (!draft) return "";
    const max = parseIntField(draft.maxSelect);
    const min = draft.required ? parseIntField(draft.minSelect) : 0;
    if (!Number.isInteger(max) || max < 1 || !Number.isInteger(min)) return "";
    const preview: ModifierGroup = {
      id: draft.id,
      name: draft.name,
      minSelect: Math.min(min, max),
      maxSelect: max,
      sortOrder: 0,
      options: draft.options.map((option, index) => ({
        id: option.id,
        name: option.name,
        price: 0,
        isAvailable: true,
        sortOrder: index,
      })),
    };
    return `${draft.required ? "Wajib · " : "Opsional · "}${selectionRuleText(preview)}`;
  })();

  const deleteCount = deleteTarget ? usage(deleteTarget.id) : 0;

  return (
    <>
      <div
        className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4"
        role="presentation"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="modifier-manager-title"
          aria-describedby="modifier-manager-desc"
          className="flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col overflow-hidden rounded-[8px] border border-line bg-surface"
        >
          <div className="flex items-start justify-between gap-2 border-b border-line py-3 pl-2 pr-2">
            <div className="flex min-w-0 items-start gap-1">
              {draft ? (
                <button
                  type="button"
                  onClick={() => {
                    setDraft(null);
                    setErrors(null);
                  }}
                  className={iconButton}
                  aria-label="Kembali ke daftar grup"
                >
                  <ArrowLeft className="size-5" />
                </button>
              ) : (
                <span className="w-2" aria-hidden />
              )}
              <div className="min-w-0 pt-1">
                <h2 id="modifier-manager-title" className="text-[18px] font-bold leading-tight">
                  {draft ? (draft.isNew ? "Grup Topping Baru" : `Ubah ${draft.name || "grup"}`) : "Grup Topping"}
                </h2>
                <p id="modifier-manager-desc" className="mt-0.5 text-[13px] text-muted">
                  {draft
                    ? "Atur nama, aturan pilih, opsi, dan produk yang memakai grup ini."
                    : "Pilihan seperti level gula, level pedas, atau extra. Dipakai ulang di banyak produk."}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className={iconButton}
              aria-label="Tutup kelola grup topping"
            >
              <X className="size-5" />
            </button>
          </div>

          {draft ? (
            <form onSubmit={handleSave} noValidate className="flex min-h-0 flex-1 flex-col">
              <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-4 py-4">
                <label htmlFor="modifier-group-name" className="block text-[13px] font-semibold">
                  Nama grup
                </label>
                <input
                  ref={nameRef}
                  id="modifier-group-name"
                  value={draft.name}
                  onChange={(event) => updateDraft({ name: event.target.value })}
                  maxLength={MODIFIER_NAME_MAX}
                  placeholder="Contoh: Level Gula"
                  autoComplete="off"
                  aria-invalid={errors?.name ? true : undefined}
                  aria-describedby={errors?.name ? "modifier-group-name-error" : undefined}
                  className={`mt-1.5 ${inputClass(errors?.name)}`}
                />
                {fieldError("modifier-group-name-error", errors?.name)}

                <div className="mt-4 rounded-[6px] border border-line p-3">
                  <div className="flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p id="modifier-required-label" className="text-[15px] font-semibold">
                        Wajib dipilih
                      </p>
                      <p id="modifier-required-help" className="text-[13px] text-muted">
                        Kasir & pembeli harus memilih sebelum produk masuk pesanan.
                      </p>
                    </div>
                    <Switch
                      checked={draft.required}
                      onChange={(checked) =>
                        updateDraft({
                          required: checked,
                          minSelect: checked ? String(Math.max(1, parseIntField(draft.minSelect) || 1)) : "0",
                        })
                      }
                      aria-labelledby="modifier-required-label"
                      aria-describedby="modifier-required-help"
                    />
                  </div>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <label className="block">
                      <span className="block text-[13px] font-semibold">Maksimal pilihan</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={draft.maxSelect}
                        onChange={(event) => updateDraft({ maxSelect: event.target.value.replace(/\D/g, "") })}
                        aria-invalid={errors?.maxSelect ? true : undefined}
                        aria-describedby={errors?.maxSelect ? "modifier-max-error" : undefined}
                        className={`mt-1.5 ${inputClass(errors?.maxSelect)}`}
                      />
                      {fieldError("modifier-max-error", errors?.maxSelect)}
                    </label>
                    {draft.required && (
                      <label className="block">
                        <span className="block text-[13px] font-semibold">Minimal pilihan</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={draft.minSelect}
                          onChange={(event) => updateDraft({ minSelect: event.target.value.replace(/\D/g, "") })}
                          aria-invalid={errors?.minSelect ? true : undefined}
                          aria-describedby={errors?.minSelect ? "modifier-min-error" : undefined}
                          className={`mt-1.5 ${inputClass(errors?.minSelect)}`}
                        />
                        {fieldError("modifier-min-error", errors?.minSelect)}
                      </label>
                    )}
                  </div>
                  {previewRule && (
                    <p className="mt-2 text-[13px] text-muted">
                      Tampil di kasir: <span className="font-semibold text-foreground">{previewRule}</span>
                    </p>
                  )}
                </div>

                <div className="mt-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[15px] font-bold">Opsi</h3>
                    <span className="text-[13px] text-muted tabular">
                      {draft.options.length}/{MAX_OPTIONS_PER_GROUP}
                    </span>
                  </div>
                  {errors?.options && (
                    <p className="mt-1 text-[13px] font-medium text-danger" role="alert">
                      {errors.options}
                    </p>
                  )}
                  <ol className="mt-2 divide-y divide-line rounded-[6px] border border-line">
                    {draft.options.map((option, index) => {
                      const rowError = errors?.optionRows[option.id];
                      const nameId = `modifier-option-name-${option.id}`;
                      const priceId = `modifier-option-price-${option.id}`;
                      return (
                        <li key={option.id} className="px-3 py-2.5">
                          <div className="flex items-start gap-2">
                            <div className="min-w-0 flex-1">
                              <label htmlFor={nameId} className="sr-only">
                                Nama opsi {index + 1}
                              </label>
                              <input
                                id={nameId}
                                value={option.name}
                                onChange={(event) => updateOption(option.id, { name: event.target.value })}
                                maxLength={MODIFIER_NAME_MAX}
                                placeholder={`Opsi ${index + 1}, mis. Less Sugar`}
                                autoComplete="off"
                                aria-invalid={rowError?.name ? true : undefined}
                                aria-describedby={rowError?.name ? `${nameId}-error` : undefined}
                                className={inputClass(rowError?.name)}
                              />
                              {fieldError(`${nameId}-error`, rowError?.name)}
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                updateDraft({ options: draft.options.filter((item) => item.id !== option.id) })
                              }
                              className="grid size-11 shrink-0 place-items-center rounded-[6px] text-muted transition-colors hover:bg-danger-soft hover:text-danger"
                              aria-label={`Hapus opsi ${option.name || index + 1}`}
                            >
                              <Trash2 className="size-4" />
                            </button>
                          </div>
                          <div className="mt-2 flex flex-wrap items-start gap-2">
                            <div className="w-36">
                              <label htmlFor={priceId} className="sr-only">
                                Harga tambahan opsi {option.name || index + 1}
                              </label>
                              <div className="relative">
                                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[14px] font-semibold text-muted">
                                  +Rp
                                </span>
                                <input
                                  id={priceId}
                                  type="text"
                                  inputMode="numeric"
                                  value={option.price}
                                  onChange={(event) =>
                                    updateOption(option.id, { price: event.target.value.replace(/[^\d]/g, "") })
                                  }
                                  aria-invalid={rowError?.price ? true : undefined}
                                  aria-describedby={rowError?.price ? `${priceId}-error` : undefined}
                                  className={`${inputClass(rowError?.price)} pl-11 tabular`}
                                />
                              </div>
                              {fieldError(`${priceId}-error`, rowError?.price)}
                            </div>
                            <div className="flex items-center gap-1">
                              <Switch
                                checked={option.isAvailable}
                                onChange={(checked) => updateOption(option.id, { isAvailable: checked })}
                                aria-label={`${option.name || `Opsi ${index + 1}`} tersedia`}
                              />
                              <span className={`text-[13px] font-semibold ${option.isAvailable ? "text-muted" : "text-danger"}`}>
                                {option.isAvailable ? "Tersedia" : "Habis"}
                              </span>
                            </div>
                            <div className="ml-auto flex">
                              <button
                                type="button"
                                onClick={() => moveOption(index, -1)}
                                disabled={index === 0}
                                className={iconButton}
                                aria-label={`Naikkan opsi ${option.name || index + 1}`}
                              >
                                <ArrowUp className="size-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveOption(index, 1)}
                                disabled={index === draft.options.length - 1}
                                className={iconButton}
                                aria-label={`Turunkan opsi ${option.name || index + 1}`}
                              >
                                <ArrowDown className="size-4" />
                              </button>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                  <button
                    type="button"
                    onClick={() => {
                      const option = newOption();
                      updateDraft({ options: [...draft.options, option] });
                      window.setTimeout(
                        () => document.getElementById(`modifier-option-name-${option.id}`)?.focus(),
                        0,
                      );
                    }}
                    disabled={draft.options.length >= MAX_OPTIONS_PER_GROUP}
                    className="mt-2 inline-flex h-11 items-center gap-1.5 rounded-[6px] px-2 text-[14px] font-semibold text-brand hover:bg-brand-soft disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Plus className="size-4" strokeWidth={2.4} aria-hidden />
                    Tambah opsi
                  </button>
                </div>

                <div className="mt-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[15px] font-bold">Dipakai di produk</h3>
                    <span className="text-[13px] text-muted tabular">
                      {formatNumber(draft.productIds.length)} dipilih
                    </span>
                  </div>
                  {errors?.products && (
                    <p className="mt-1 text-[13px] font-medium text-danger" role="alert">
                      {errors.products}
                    </p>
                  )}
                  <div className="mt-2 flex h-11 items-center rounded-[6px] border border-line focus-within:border-brand">
                    <Search className="ml-3 size-4 shrink-0 text-muted" aria-hidden />
                    <input
                      value={productQuery}
                      onChange={(event) => setProductQuery(event.target.value)}
                      placeholder="Cari produk"
                      aria-label="Cari produk untuk grup ini"
                      className="h-full min-w-0 flex-1 bg-transparent px-2 text-[15px] outline-none focus-visible:outline-none"
                    />
                  </div>
                  <ul
                    aria-label="Produk yang memakai grup"
                    className="scrollbar-thin mt-2 max-h-64 divide-y divide-line overflow-y-auto rounded-[6px] border border-line"
                  >
                    {visibleProducts.length === 0 ? (
                      <li className="px-3 py-4 text-center text-[13px] text-muted">
                        {products.length === 0 ? "Belum ada produk." : "Produk tidak ditemukan."}
                      </li>
                    ) : (
                      visibleProducts.map((product) => {
                        const checked = draft.productIds.includes(product.id);
                        return (
                          <li key={product.id}>
                            <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-1.5 hover:bg-surface-muted">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  updateDraft({
                                    productIds: checked
                                      ? draft.productIds.filter((id) => id !== product.id)
                                      : [...draft.productIds, product.id],
                                  })
                                }
                                className="size-[18px] shrink-0 accent-[var(--brand)]"
                              />
                              <span className="min-w-0 flex-1 truncate text-[15px]">{product.name}</span>
                              <span className="shrink-0 text-[13px] text-muted tabular">
                                {formatRupiah(product.price)}
                              </span>
                            </label>
                          </li>
                        );
                      })
                    )}
                  </ul>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-line px-4 py-3">
                <button
                  type="button"
                  onClick={() => {
                    setDraft(null);
                    setErrors(null);
                  }}
                  className="h-11 rounded-[6px] border border-line px-4 text-[15px] font-semibold hover:bg-surface-muted"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[15px] font-semibold text-on-brand transition-colors hover:bg-brand-strong"
                >
                  <Check className="size-4" strokeWidth={2.5} aria-hidden />
                  Simpan grup
                </button>
              </div>
            </form>
          ) : (
            <>
              <div className="border-b border-line px-4 py-3">
                <button
                  ref={newButtonRef}
                  type="button"
                  onClick={() => openEditor(null)}
                  className="inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[15px] font-semibold text-on-brand transition-colors hover:bg-brand-strong"
                >
                  <Plus className="size-4" strokeWidth={2.2} aria-hidden />
                  Grup baru
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto">
                {groups.length === 0 ? (
                  <div className="px-6 py-10 text-center">
                    <ListChecks className="mx-auto size-6 text-muted" aria-hidden />
                    <p className="mt-3 text-[16px] font-semibold">Belum ada grup topping</p>
                    <p className="mx-auto mt-1 max-w-xs text-[14px] leading-relaxed text-muted">
                      Buat grup seperti “Level Gula” atau “Extra”, lalu tempel ke produk. Kasir akan
                      diminta memilih saat produk ditambahkan.
                    </p>
                  </div>
                ) : (
                  <ol aria-label="Daftar grup topping" className="divide-y divide-line">
                    {groups.map((group, index) => {
                      const count = usage(group.id);
                      const soldOut = group.options.filter((option) => !option.isAvailable).length;
                      return (
                        <li key={group.id} className="flex items-center gap-1 px-4 py-2">
                          <div className="min-w-0 flex-1 pr-1">
                            <p className="truncate text-[15px] font-semibold">{group.name}</p>
                            <p className="text-[13px] text-muted tabular">
                              {isRequiredGroup(group) ? "Wajib" : "Opsional"} · {selectionRuleText(group)} ·{" "}
                              {group.options.length} opsi · {count === 0 ? "belum dipakai" : `${formatNumber(count)} produk`}
                              {soldOut > 0 && <span className="font-semibold text-danger"> · {soldOut} habis</span>}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => onMove(group.id, "up")}
                            disabled={index === 0}
                            className={iconButton}
                            aria-label={`Naikkan ${group.name}`}
                          >
                            <ArrowUp className="size-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onMove(group.id, "down")}
                            disabled={index === groups.length - 1}
                            className={iconButton}
                            aria-label={`Turunkan ${group.name}`}
                          >
                            <ArrowDown className="size-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditor(group)}
                            className={iconButton}
                            aria-label={`Ubah ${group.name}`}
                          >
                            <Pencil className="size-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(group)}
                            className="grid size-11 shrink-0 place-items-center rounded-[6px] text-muted transition-colors hover:bg-danger-soft hover:text-danger"
                            aria-label={`Hapus ${group.name}`}
                          >
                            <Trash2 className="size-4" />
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>
            </>
          )}

          <div className="border-t border-line px-4 py-2.5 text-[13px] leading-relaxed text-muted">
            {!online ? (
              <p className="flex items-start gap-1.5 text-warning">
                <WifiOff className="mt-0.5 size-4 shrink-0" aria-hidden />
                Offline: perubahan disimpan di perangkat dan dikirim otomatis saat online.
              </p>
            ) : (
              <p>Perubahan tersimpan di perangkat dan dikirim otomatis.</p>
            )}
          </div>

          <p className="sr-only" role="status" aria-live="polite">
            {status}
          </p>
        </div>
      </div>

      {deleteTarget && (
        <ConfirmDialog
          title={`Hapus grup ${deleteTarget.name}?`}
          message={
            deleteCount > 0
              ? `Grup ini akan dilepas dari ${formatNumber(deleteCount)} produk. Transaksi lama tetap menyimpan pilihannya.`
              : "Grup ini belum dipakai produk mana pun."
          }
          confirmLabel="Hapus grup"
          onConfirm={confirmDelete}
          onClose={() => setDeleteTarget(null)}
        />
      )}
    </>
  );
}
