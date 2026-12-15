import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { Check, ImagePlus, Trash2, X } from "lucide-react";
import Switch from "../ui/Switch";
import type { InventoryProduct } from "../../data/inventory";
import { categories } from "../../data/mock";
import type { ProductFormValues } from "../../hooks/useInventory";
import { useUnits } from "../../hooks/useUnits";
import { useSuppliers } from "../../hooks/useSuppliers";

type ProductFormModalProps = {
  product: InventoryProduct | null;
  onSave: (values: ProductFormValues) => void;
  onDelete?: () => void;
  onClose: () => void;
};

type FormErrors = Partial<
  Record<"name" | "price" | "costPrice" | "stock" | "minStock" | "sku" | "barcode", string>
>;

const categoryOptions = categories.filter((category) => category.id !== "all");

export default function ProductFormModal({
  product,
  onSave,
  onDelete,
  onClose,
}: ProductFormModalProps) {
  const [name, setName] = useState(product?.name ?? "");
  const [sku, setSku] = useState(product?.sku ?? "");
  const [barcode, setBarcode] = useState(product?.barcode ?? "");
  const [categoryId, setCategoryId] = useState(product?.categoryId ?? categoryOptions[0]?.id ?? "makanan");
  const [unit, setUnit] = useState(product?.unit ?? "pcs");
  const [price, setPrice] = useState(product ? String(product.price) : "");
  const [costPrice, setCostPrice] = useState(product ? String(product.costPrice) : "");
  const [stock, setStock] = useState(product ? String(product.stock) : "0");
  const [minStock, setMinStock] = useState(product ? String(product.minStock) : "10");
  const [isActive, setIsActive] = useState(product?.isActive ?? true);
  const emoji = product?.emoji ?? "📦";
  const [imageUrl, setImageUrl] = useState<string | undefined>(product?.imageUrl);
  const [errors, setErrors] = useState<FormErrors>({});
  const [imageError, setImageError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const { units } = useUnits();
  const { suppliers } = useSuppliers();
  const [supplierId, setSupplierId] = useState(
    product?.supplierId ?? suppliers.find((supplier) => supplier.name === product?.supplierName)?.id ?? "",
  );
  const fileRef = useRef<HTMLInputElement>(null);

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

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setImageError(null);

    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setImageError("Format foto harus PNG, JPG, atau WEBP.");
      return;
    }

    if (file.size > 1024 * 1024) {
      setImageError("Ukuran foto maksimal 1 MB.");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") setImageUrl(reader.result);
    };
    reader.onerror = () => setImageError("Foto gagal dibaca. Coba lagi.");
    reader.readAsDataURL(file);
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

    if (!Number.isFinite(stockValue) || stockValue < 0 || !Number.isInteger(stockValue)) {
      nextErrors.stock = "Stok harus berupa bilangan bulat 0 atau lebih.";
    }

    if (
      !Number.isFinite(minStockValue) ||
      minStockValue < 0 ||
      !Number.isInteger(minStockValue)
    ) {
      nextErrors.minStock = "Stok minimum harus berupa bilangan bulat 0 atau lebih.";
    }

    if (sku.trim().length > 64) nextErrors.sku = "SKU maksimal 64 karakter.";
    if (barcode.trim().length > 64) nextErrors.barcode = "Barcode maksimal 64 karakter.";

    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) return;

    onSave({
      name: name.trim(),
      sku: sku.trim(),
      barcode: barcode.trim(),
      categoryId,
      unit,
      price: priceValue,
      costPrice: costValue,
      stock: stockValue,
      minStock: minStockValue,
      isActive,
      emoji,
      imageUrl,
      supplierId: supplierId || null,
      supplierName: suppliers.find((supplier) => supplier.id === supplierId)?.name ?? null,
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
                ? "Perbarui informasi produk dan stoknya."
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
              aria-label="Tambah foto"
              className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-[6px] border border-line bg-surface-muted"
            >
              {imageUrl ? (
                <img
                  src={imageUrl}
                  alt={name || "Foto produk"}
                  className="size-full object-contain"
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
                  className="inline-flex h-10 items-center gap-1.5 rounded-[6px] border border-line bg-surface px-2.5 text-[14px] font-semibold text-muted transition-colors hover:border-brand/30 hover:text-brand"
                >
                  <ImagePlus className="size-4" />
                  Unggah foto
                </button>
                {imageUrl && (
                  <button
                    type="button"
                    onClick={() => setImageUrl(undefined)}
                    className="h-10 text-[14px] font-semibold text-danger hover:underline"
                  >
                    Hapus foto
                  </button>
                )}
                <span className="text-[13px] text-muted">PNG/JPG/WEBP · maks 1 MB</span>
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFile}
                className="hidden"
              />
              {imageError && (
                <p className="mt-1.5 text-[13px] font-medium text-danger">{imageError}</p>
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
                value={unit}
                onChange={(event) => setUnit(event.target.value)}
                className={`mt-1.5 ${inputClass()}`}
              >
                {units.map((item) => (
                  <option key={item.id} value={item.abbreviation}>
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
            <label className="block">
              <span className={labelClass}>{product ? "Stok saat ini" : "Stok awal"}</span>
              <input
                type="number"
                min={0}
                value={stock}
                onChange={(event) => setStock(event.target.value)}
                className={`mt-1.5 ${inputClass(errors.stock)}`}
              />
              {fieldError(errors.stock)}
            </label>

            <label className="block">
              <span className={labelClass}>Batas stok minimum</span>
              <input
                type="number"
                min={0}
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
