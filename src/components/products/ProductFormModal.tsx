import { lockBodyScroll } from "../../lib/scroll-lock";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { Check, ImagePlus, Loader2, Trash2, X } from "lucide-react";
import ProductPhoto from "./ProductPhoto";
import Switch from "../ui/Switch";
import type { InventoryProduct } from "../../data/inventory";
import { LEGACY_CATEGORY_NAMES, NO_CATEGORY } from "../../data/categories";
import { useCategories } from "../../hooks/useCategories";
import { useModifierGroups } from "../../hooks/useModifierGroups";
import { MAX_GROUPS_PER_PRODUCT } from "../../data/modifiers";
import { isRequiredGroup, selectionRuleText } from "../../lib/modifiers";
import type { ProductFormValues } from "../../hooks/useInventory";
import { useUnits } from "../../hooks/useUnits";
import { useSuppliers } from "../../hooks/useSuppliers";
import { ApiError, deleteProductPhoto, uploadProductPhoto } from "../../lib/api";
import { allowsDecimalQty } from "../../lib/cart";
import { resolveBackendProductId } from "../../lib/catalog";
import { formatNumber } from "../../lib/format";
import { useOnlineStatus } from "../../lib/hooks";

type ProductFormModalProps = {
  product: InventoryProduct | null;
  onSave: (values: ProductFormValues) => void;
  onDelete?: () => void;
  onPhotoChange?: (productId: string, imageUrl: string | undefined) => void;
  onClose: () => void;
};

type FormErrors = Partial<
  Record<
    "name" | "price" | "costPrice" | "stock" | "minStock" | "sku" | "barcode" | "movement" | "modifiers",
    string
  >
>;
type MovementMode = "" | "in" | "out" | "adjust";

function photoErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return "Foto gagal diproses. Coba lagi.";
  }

  if (error.kind === "validation") {
    return error.errors.photo?.[0] ?? error.message;
  }
  if (error.kind === "offline") {
    return "Perangkat sedang offline. Foto hanya bisa diubah saat online.";
  }
  if (error.kind === "forbidden") {
    return "Anda tidak memiliki izin untuk mengubah foto produk.";
  }
  if (error.kind === "unauthorized") {
    return "Sesi berakhir. Silakan masuk lagi.";
  }
  if (error.kind === "network" || error.kind === "timeout") {
    return "Server tidak dapat dijangkau. Coba lagi saat online.";
  }
  if (error.status === 404) {
    return "Produk belum tersinkron ke server. Sinkronkan produk dulu sebelum mengubah foto.";
  }
  return error.message || "Foto gagal diproses. Coba lagi.";
}

export default function ProductFormModal({
  product,
  onSave,
  onDelete,
  onPhotoChange,
  onClose,
}: ProductFormModalProps) {
  const { units } = useUnits();
  const { suppliers } = useSuppliers();
  const { categories } = useCategories();
  const { groups: modifierGroups } = useModifierGroups();
  const online = useOnlineStatus();
  // Urutan di produk = urutan grup di panel Pilih Topping kasir.
  // Id grup yang belum dikenal perangkat ini tetap disimpan (tidak dilepas diam-diam);
  // server melewati id grup milik toko yang sudah dihapus.
  const [modifierGroupIds, setModifierGroupIds] = useState<string[]>(() => product?.modifierGroupIds ?? []);
  const [initialModifierGroupIds] = useState<string[]>(() => product?.modifierGroupIds ?? []);
  const modifierGroupsChanged =
    modifierGroupIds.length !== initialModifierGroupIds.length ||
    modifierGroupIds.some((id, index) => id !== initialModifierGroupIds[index]);
  const knownGroupOrder = modifierGroupIds.filter((id) => modifierGroups.some((group) => group.id === id));

  const [name, setName] = useState(product?.name ?? "");
  const [sku, setSku] = useState(product?.sku ?? "");
  const [barcode, setBarcode] = useState(product?.barcode ?? "");
  // Produk baru mulai tanpa kategori; toko baru memang belum punya kategori.
  const [categoryId, setCategoryId] = useState(() => {
    const current = product?.categoryId ?? NO_CATEGORY;
    return current === "lainnya" || current === "all" ? NO_CATEGORY : current;
  });
  const [unitId, setUnitId] = useState(() => {
    if (product?.unitId && units.some((unit) => unit.id === product.unitId)) {
      return product.unitId;
    }
    const byAbbreviation = units.find((unit) => unit.abbreviation === product?.unit);
    return byAbbreviation?.id ?? units[0]?.id ?? "";
  });
  const [price, setPrice] = useState(product ? String(product.price) : "");
  const [costPrice, setCostPrice] = useState(product ? String(product.costPrice) : "");
  const [stock, setStock] = useState(product ? String(product.stock) : "0");
  const [minStock, setMinStock] = useState(product ? String(product.minStock) : "10");
  const [isActive, setIsActive] = useState(product?.isActive ?? true);
  const emoji = product?.emoji ?? "📦";
  const [imageUrl, setImageUrl] = useState<string | undefined>(product?.imageUrl);
  const [movementMode, setMovementMode] = useState<MovementMode>("");
  const [movementQty, setMovementQty] = useState("");
  const [movementNotes, setMovementNotes] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [imageError, setImageError] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [deletingPhoto, setDeletingPhoto] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [supplierId, setSupplierId] = useState(
    product?.supplierId ?? suppliers.find((supplier) => supplier.name === product?.supplierName)?.id ?? "",
  );
  const fileRef = useRef<HTMLInputElement>(null);

  const selectedUnit = units.find((unit) => unit.id === unitId);
  const unitAbbreviation = selectedUnit?.abbreviation ?? product?.unit ?? "";
  const unitAllowsDecimal = allowsDecimalQty(unitAbbreviation);
  // Id kategori lama (mis. "minuman") yang belum dipindah ke kategori toko tetap
  // terpilih apa adanya supaya tidak hilang diam-diam saat produk disimpan.
  const categoryOptions =
    categoryId === NO_CATEGORY || categories.some((category) => category.id === categoryId)
      ? categories
      : [...categories, { id: categoryId, name: LEGACY_CATEGORY_NAMES[categoryId] ?? categoryId, sortOrder: 0 }];

  useEffect(() => {
    const releaseScrollLock = lockBodyScroll();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      releaseScrollLock();
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  const photoBusy = uploadingPhoto || deletingPhoto;
  const canEditPhoto = Boolean(product) && online && !photoBusy;
  const photoHelper = !product
    ? "Simpan produk dulu, lalu buka Ubah untuk mengunggah foto."
    : !online
      ? "Unggah atau hapus foto memerlukan koneksi internet. Data produk lain tetap tersimpan."
      : "PNG/JPG/WEBP, maks 2 MB. Foto diperkecil dan dibersihkan otomatis oleh server.";

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setImageError(null);

    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setImageError("Format foto harus PNG, JPG, atau WEBP.");
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setImageError("Ukuran foto maksimal 2 MB.");
      return;
    }

    if (!product) {
      setImageError("Simpan produk dulu, lalu buka Ubah untuk mengunggah foto.");
      return;
    }

    if (!online) {
      setImageError("Perangkat sedang offline. Foto hanya bisa diubah saat online.");
      return;
    }

    setUploadingPhoto(true);
    try {
      const response = await uploadProductPhoto(resolveBackendProductId(product.id), file);
      const nextUrl = response.data.image_url ?? undefined;
      setImageUrl(nextUrl);
      onPhotoChange?.(product.id, nextUrl);
    } catch (error) {
      setImageError(photoErrorMessage(error));
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleDeletePhoto = async () => {
    if (!imageUrl || !product) return;

    setImageError(null);

    if (!online) {
      setImageError("Perangkat sedang offline. Hapus foto hanya bisa dilakukan saat online.");
      return;
    }

    setDeletingPhoto(true);
    try {
      const response = await deleteProductPhoto(resolveBackendProductId(product.id));
      const nextUrl = response.data.image_url ?? undefined;
      setImageUrl(nextUrl);
      onPhotoChange?.(product.id, nextUrl);
    } catch (error) {
      setImageError(photoErrorMessage(error));
    } finally {
      setDeletingPhoto(false);
    }
  };

  const numericValue = (value: string) => (value.trim() === "" ? Number.NaN : Number(value));

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const nextErrors: FormErrors = {};
    const priceValue = numericValue(price);
    const costValue = costPrice.trim() === "" ? 0 : numericValue(costPrice);
    const stockValue = stock.trim() === "" ? 0 : numericValue(stock);
    const minStockValue = minStock.trim() === "" ? 0 : numericValue(minStock);

    if (name.trim() === "") nextErrors.name = "Nama produk wajib diisi.";
    else if (name.trim().length > 160) nextErrors.name = "Nama produk maksimal 160 karakter.";

    if (!Number.isFinite(priceValue) || priceValue < 0) {
      nextErrors.price = "Harga jual wajib diisi dengan angka 0 atau lebih.";
    }

    if (!Number.isFinite(costValue) || costValue < 0) {
      nextErrors.costPrice = "Harga beli tidak boleh negatif.";
    }

    if (!product) {
      if (!Number.isFinite(stockValue) || stockValue < 0) {
        nextErrors.stock = "Stok harus berupa angka 0 atau lebih.";
      } else if (!unitAllowsDecimal && !Number.isInteger(stockValue)) {
        nextErrors.stock = "Stok harus berupa bilangan bulat 0 atau lebih.";
      } else if (unitAllowsDecimal && Math.round(stockValue * 1000) !== stockValue * 1000) {
        nextErrors.stock = "Stok maksimal 3 angka desimal.";
      }
    }

    if (
      !Number.isFinite(minStockValue) ||
      minStockValue < 0 ||
      !Number.isInteger(minStockValue)
    ) {
      nextErrors.minStock = "Stok minimum harus berupa bilangan bulat 0 atau lebih.";
    }

    if (modifierGroupIds.length > MAX_GROUPS_PER_PRODUCT) {
      nextErrors.modifiers = `Satu produk maksimal memiliki ${MAX_GROUPS_PER_PRODUCT} grup topping.`;
    }

    if (sku.trim().length > 64) nextErrors.sku = "SKU maksimal 64 karakter.";
    if (barcode.trim().length > 64) nextErrors.barcode = "Barcode maksimal 64 karakter.";

    let stockMovement: ProductFormValues["stockMovement"] = null;
    if (product && movementMode !== "") {
      const movementValue = movementQty.trim() === "" ? Number.NaN : Number(movementQty);
      if (!Number.isFinite(movementValue)) {
        nextErrors.movement = "Jumlah pergerakan stok wajib berupa angka.";
      } else if (!unitAllowsDecimal && !Number.isInteger(movementValue)) {
        nextErrors.movement = "Jumlah pergerakan stok harus bilangan bulat untuk satuan ini.";
      } else if (movementMode === "in" && movementValue <= 0) {
        nextErrors.movement = "Jumlah stok masuk harus lebih dari 0.";
      } else if (movementMode === "out" && movementValue <= 0) {
        nextErrors.movement = "Jumlah stok keluar harus lebih dari 0.";
      } else if (movementMode === "adjust" && Math.abs(movementValue) < 0.0005) {
        nextErrors.movement = "Selisih koreksi stok tidak boleh 0.";
      } else if (movementMode === "adjust" && product.stock + movementValue < 0) {
        nextErrors.movement = `Stok tidak mencukupi. Sisa stok saat ini ${formatNumber(product.stock, 3)}.`;
      } else if (movementMode === "out" && movementValue > product.stock) {
        nextErrors.movement = `Stok tidak mencukupi. Sisa stok saat ini ${formatNumber(product.stock, 3)}.`;
      } else if (Math.round(Math.abs(movementValue) * 1000) !== Math.abs(movementValue) * 1000) {
        nextErrors.movement = "Jumlah pergerakan stok maksimal 3 angka desimal.";
      } else if (movementMode === "in") {
        stockMovement = {
          type: "restock",
          quantity: Math.abs(movementValue),
          notes: movementNotes.trim() || undefined,
        };
      } else if (movementMode === "out") {
        stockMovement = {
          type: "adjustment",
          quantity: -Math.abs(movementValue),
          notes: movementNotes.trim() || undefined,
        };
      } else {
        stockMovement = {
          type: "adjustment",
          quantity: movementValue,
          notes: movementNotes.trim() || undefined,
        };
      }
    }

    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) return;

    onSave({
      name: name.trim(),
      sku: sku.trim(),
      barcode: barcode.trim(),
      categoryId,
      unitId,
      unit: unitAbbreviation,
      price: priceValue,
      costPrice: costValue,
      stock: product ? product.stock : stockValue,
      minStock: minStockValue,
      isActive,
      emoji,
      supplierId: supplierId || null,
      supplierName: suppliers.find((supplier) => supplier.id === supplierId)?.name ?? null,
      stockMovement,
      // Hanya bila grup diubah di form; absen = server tidak mengubah relasi grup
      // (edit harga/stok tidak menimpa pivot dengan daftar basi perangkat ini).
      ...(modifierGroupsChanged ? { modifierGroupIds } : {}),
    });
  };

  const inputClass = (error?: string) =>
    [
      "h-11 w-full rounded-[6px] border bg-surface px-3 text-[15px] outline-none transition-colors placeholder:text-muted focus:border-brand focus-visible:outline-none",
      error ? "border-danger" : "border-line",
    ].join(" ");

  const labelClass = "block text-[13px] font-semibold";

  const dialogRef = useFocusTrap<HTMLFormElement>();

  const fieldError = (message?: string) =>
    message ? <p className="mt-1.5 text-[13px] font-medium text-danger">{message}</p> : null;

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-form-title"
        onSubmit={handleSubmit}
        className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-[8px] border border-line bg-surface"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3.5">
          <div>
            <h2 id="product-form-title" className="text-[18px] font-bold leading-tight">
              {product ? "Ubah Produk" : "Tambah Produk"}
            </h2>
            <p className="mt-0.5 text-[13px] text-muted">
              {product
                ? "Perbarui informasi produk. Perubahan stok dicatat lewat pergerakan stok."
                : "Lengkapi data produk dagangan baru."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-11 shrink-0 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            aria-label="Tutup form produk"
          >
            <X className="size-5" />
          </button>
        </div>

        <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto p-5">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={!canEditPhoto}
              aria-label={imageUrl ? "Ganti foto produk" : "Tambah foto produk"}
              className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-[6px] border border-line bg-surface-muted transition-colors enabled:hover:border-brand/40 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {photoBusy ? (
                <span className="flex flex-col items-center gap-1 text-muted" role="status">
                  <Loader2 className="size-5 animate-spin" aria-hidden />
                  <span className="text-[12px] font-medium">
                    {uploadingPhoto ? "Mengunggah..." : "Menghapus..."}
                  </span>
                </span>
              ) : imageUrl ? (
                <ProductPhoto
                  src={imageUrl}
                  alt={`Foto ${name.trim() || "produk"}`}
                  className="size-full bg-surface-muted"
                  imageClassName="object-contain"
                  loading="lazy"
                  fallback={
                    <span className="flex flex-col items-center gap-1 text-muted">
                      <ImagePlus className="size-5" aria-hidden />
                      <span className="text-[13px] font-medium">Foto</span>
                    </span>
                  }
                />
              ) : (
                <span className="flex flex-col items-center gap-1 text-muted">
                  <ImagePlus className="size-5" aria-hidden />
                  <span className="text-[13px] font-medium">Foto</span>
                </span>
              )}
            </button>

            <div className="min-w-0 flex-1">
              <label htmlFor="product-name" className={labelClass}>
                Nama produk
              </label>
              <input
                id="product-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={160}
                placeholder="Contoh: Kopi Susu Gula Aren"
                className={`mt-1.5 ${inputClass(errors.name)}`}
              />
              {fieldError(errors.name)}

              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={!canEditPhoto}
                  className="inline-flex h-10 items-center gap-1.5 rounded-[6px] border border-line bg-surface px-2.5 text-[14px] font-semibold text-muted transition-colors enabled:hover:border-brand/30 enabled:hover:text-brand disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <ImagePlus className="size-4" />
                  Unggah foto
                </button>
                {imageUrl && product && (
                  <button
                    type="button"
                    onClick={() => void handleDeletePhoto()}
                    disabled={!canEditPhoto}
                    className="h-10 text-[14px] font-semibold text-danger hover:underline disabled:cursor-not-allowed disabled:opacity-50 disabled:no-underline"
                  >
                    Hapus foto
                  </button>
                )}
                <span className="text-[13px] text-muted">PNG/JPG/WEBP · maks 2 MB</span>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(event) => void handleFile(event)}
                className="hidden"
              />
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{photoHelper}</p>
              {imageError && (
                <p className="mt-1.5 text-[13px] font-medium text-danger" role="alert">
                  {imageError}
                </p>
              )}
            </div>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className={labelClass}>Kategori</span>
              <select
                value={categoryId}
                onChange={(event) => setCategoryId(event.target.value)}
                className={`mt-1.5 ${inputClass()}`}
              >
                <option value={NO_CATEGORY}>Tanpa kategori</option>
                {categoryOptions.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className={labelClass}>Satuan</span>
              <select
                value={unitId}
                onChange={(event) => setUnitId(event.target.value)}
                className={`mt-1.5 ${inputClass()}`}
              >
                {units.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.abbreviation})
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="mt-4 block">
            <span className={labelClass}>Supplier (opsional)</span>
            <select
              value={supplierId}
              onChange={(event) => setSupplierId(event.target.value)}
              className={`mt-1.5 ${inputClass()}`}
            >
              <option value="">Tanpa supplier</option>
              {suppliers.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>
                  {supplier.name}
                </option>
              ))}
            </select>
            <p className="mt-1.5 text-[13px] text-muted">
              Tautkan produk ke pemasok agar mudah tahu harus kulakan ke mana.
            </p>
          </label>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className={labelClass}>Harga jual</span>
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[15px] font-semibold text-muted">
                  Rp
                </span>
                <input
                  type="number"
                  min={0}
                  value={price}
                  onChange={(event) => setPrice(event.target.value)}
                  placeholder="0"
                  className={`${inputClass(errors.price)} pl-9`}
                />
              </div>
              {fieldError(errors.price)}
            </label>

            <label className="block">
              <span className={labelClass}>Harga beli (modal)</span>
              <div className="relative mt-1.5">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[15px] font-semibold text-muted">
                  Rp
                </span>
                <input
                  type="number"
                  min={0}
                  value={costPrice}
                  onChange={(event) => setCostPrice(event.target.value)}
                  placeholder="0"
                  className={`${inputClass(errors.costPrice)} pl-9`}
                />
              </div>
              {fieldError(errors.costPrice)}
            </label>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {product ? (
              <div className="block">
                <span className={labelClass}>Stok saat ini</span>
                <div className="mt-1.5 flex h-11 items-center justify-between rounded-[6px] border border-line bg-surface-muted/60 px-3">
                  <span className="text-[15px] font-bold tabular">
                    {formatNumber(product.stock, 3)}
                  </span>
                  <span className="text-[13px] text-muted">{unitAbbreviation}</span>
                </div>
                <p className="mt-1.5 text-[13px] text-muted">
                  Stok tidak diedit langsung; gunakan pergerakan stok di bawah.
                </p>
              </div>
            ) : (
              <label className="block">
                <span className={labelClass}>Stok awal</span>
                <input
                  type="number"
                  min={0}
                  step={unitAllowsDecimal ? "0.001" : "1"}
                  value={stock}
                  onChange={(event) => setStock(event.target.value)}
                  className={`mt-1.5 ${inputClass(errors.stock)}`}
                />
                {fieldError(errors.stock)}
              </label>
            )}

            <label className="block">
              <span className={labelClass}>Batas stok minimum</span>
              <input
                type="number"
                min={0}
                step="1"
                value={minStock}
                onChange={(event) => setMinStock(event.target.value)}
                className={`mt-1.5 ${inputClass(errors.minStock)}`}
              />
              {fieldError(errors.minStock)}
              <p className="mt-1.5 text-[13px] text-muted">
                Muncul peringatan saat stok menyentuh batas ini.
              </p>
            </label>
          </div>

          {product && (
            <div className="mt-4 rounded-[6px] border border-line p-3">
              <p className="text-[14px] font-semibold">Pergerakan stok (opsional)</p>
              <p className="mt-0.5 text-[13px] leading-relaxed text-muted">
                Catat stok masuk, stok keluar, atau koreksi stok tanpa mengubah stok langsung.
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className={labelClass}>Jenis pergerakan</span>
                  <select
                    value={movementMode}
                    onChange={(event) => {
                      setMovementMode(event.target.value as MovementMode);
                      setMovementQty("");
                    }}
                    className={`mt-1.5 ${inputClass(errors.movement)}`}
                  >
                    <option value="">Tidak mengubah stok</option>
                    <option value="in">Stok masuk</option>
                    <option value="out">Stok keluar</option>
                    <option value="adjust">Koreksi stok (selisih)</option>
                  </select>
                </label>

                {movementMode !== "" && (
                  <label className="block">
                    <span className={labelClass}>
                      {movementMode === "in"
                        ? "Jumlah masuk"
                        : movementMode === "out"
                          ? "Jumlah keluar"
                          : "Selisih koreksi"}
                    </span>
                    <input
                      type="number"
                      step={unitAllowsDecimal ? "0.001" : "1"}
                      value={movementQty}
                      onChange={(event) => setMovementQty(event.target.value)}
                      placeholder={movementMode === "adjust" ? "Contoh: -2 atau 3" : "0"}
                      className={`mt-1.5 ${inputClass(errors.movement)}`}
                    />
                  </label>
                )}
              </div>
              {movementMode !== "" && (
                <label className="mt-3 block">
                  <span className={labelClass}>Catatan (opsional)</span>
                  <input
                    value={movementNotes}
                    onChange={(event) => setMovementNotes(event.target.value)}
                    maxLength={500}
                    placeholder="Contoh: kulakan mingguan"
                    className={`mt-1.5 ${inputClass()}`}
                  />
                </label>
              )}
              {movementMode === "adjust" && (
                <p className="mt-1.5 text-[13px] text-muted">
                  Gunakan angka negatif untuk mengurangi stok, positif untuk menambah.
                </p>
              )}
              {fieldError(errors.movement)}
            </div>
          )}

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className={labelClass}>SKU</span>
              <input
                value={sku}
                onChange={(event) => setSku(event.target.value)}
                maxLength={64}
                placeholder="Otomatis jika kosong"
                className={`mt-1.5 ${inputClass(errors.sku)}`}
              />
              {fieldError(errors.sku)}
            </label>

            <label className="block">
              <span className={labelClass}>Barcode</span>
              <input
                value={barcode}
                onChange={(event) => setBarcode(event.target.value)}
                maxLength={64}
                placeholder="Opsional"
                className={`mt-1.5 ${inputClass(errors.barcode)}`}
              />
              {fieldError(errors.barcode)}
            </label>
          </div>

          <fieldset className="mt-4 rounded-[6px] border border-line p-3">
            <legend className="px-1 text-[14px] font-semibold">Pilihan / topping (opsional)</legend>
            <p className="text-[13px] leading-relaxed text-muted">
              Kasir memilih topping saat produk ini ditambahkan. Urutan centang = urutan di layar Kasir.
            </p>
            {modifierGroups.length === 0 ? (
              <p className="mt-2 text-[13px] text-muted">
                Belum ada grup topping. Buat lewat tombol “Grup Topping” di halaman Produk.
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-line rounded-[6px] border border-line">
                {modifierGroups.map((group) => {
                  const position = knownGroupOrder.indexOf(group.id);
                  const checked = position !== -1;
                  return (
                    <li key={group.id}>
                      <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-1.5 hover:bg-surface-muted">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setModifierGroupIds((current) =>
                              current.includes(group.id)
                                ? current.filter((id) => id !== group.id)
                                : [...current, group.id],
                            )
                          }
                          className="size-[18px] shrink-0 accent-[var(--brand)]"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[15px] font-semibold leading-snug">{group.name}</span>
                          <span className="block text-[13px] text-muted">
                            {isRequiredGroup(group) ? "Wajib · " : "Opsional · "}
                            {selectionRuleText(group)} · {group.options.length} opsi
                          </span>
                        </span>
                        {checked && (
                          <span className="shrink-0 text-[13px] font-semibold text-brand tabular">
                            #{position + 1}
                          </span>
                        )}
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
            {fieldError(errors.modifiers)}
          </fieldset>

          <div
            className="mt-5 flex items-center gap-3 rounded-[6px] border border-line bg-surface-muted/60 px-3 py-2.5"
            onClick={() => setIsActive((current) => !current)}
          >
            <div>
              <p id="product-active-label" className="text-[15px] font-semibold">
                Produk aktif
              </p>
              <p id="product-active-helper" className="mt-0.5 text-[13px] text-muted">
                Produk nonaktif tidak muncul sebagai pilihan di kasir.
              </p>
            </div>
            <Switch
              checked={isActive}
              onChange={setIsActive}
              aria-labelledby="product-active-label"
              aria-describedby="product-active-helper"
              className="ml-auto"
            />
          </div>
        </div>

        <div className="border-t border-line px-4 py-3">
          {confirmDelete ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[14px] font-semibold text-danger">
                Hapus produk ini secara permanen?
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="h-11 rounded-[6px] border border-line px-4 text-[15px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={onDelete}
                  className="inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-danger px-4 text-[15px] font-semibold text-white transition-colors hover:bg-danger/90"
                >
                  <Trash2 className="size-4" />
                  Ya, hapus
                </button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-2">
              {product && onDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex h-11 items-center gap-1.5 rounded-[6px] px-2 text-[15px] font-semibold text-danger transition-colors hover:bg-danger-soft"
                >
                  <Trash2 className="size-4" />
                  Hapus
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-11 rounded-[6px] border border-line px-4 text-[15px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[15px] font-semibold text-on-brand transition-colors hover:bg-brand-strong"
                >
                  <Check className="size-4" strokeWidth={2.5} />
                  {product ? "Simpan Perubahan" : "Tambah Produk"}
                </button>
              </div>
            </div>
          )}
        </div>

      </form>
    </div>
  );
}
