import { useEffect, useMemo, useState } from "react";
import {
  Coins,
  Package,
  PackagePlus,
  PackageX,
  Pencil,
  Plus,
  Ruler,
  Search,
  Tags,
  TriangleAlert,
  Truck,
  WifiOff,
  X,
  ListChecks,
} from "lucide-react";
import { Link } from "react-router-dom";
import CategoryManagerModal from "../components/products/CategoryManagerModal";
import ModifierGroupManagerModal from "../components/products/ModifierGroupManagerModal";
import ProductFormModal from "../components/products/ProductFormModal";
import ProductPhoto from "../components/products/ProductPhoto";
import Toast from "../components/ui/Toast";
import { categoryNameFor } from "../data/categories";
import { productStockStatus, type InventoryProduct } from "../data/inventory";
import { useCategories } from "../hooks/useCategories";
import { useModifierGroups } from "../hooks/useModifierGroups";
import { useInventory, type ProductFormValues } from "../hooks/useInventory";
import { useSuppliers } from "../hooks/useSuppliers";
import { useSyncQueue } from "../hooks/useSyncQueue";
import { useCurrentUser } from "../context/CurrentUserContext";
import { useOnlineStatus } from "../lib/hooks";
import { formatNumber, formatRupiah } from "../lib/format";

type ActiveFilter = "all" | "active" | "inactive" | "low";

const filterOptions: { id: ActiveFilter; label: string }[] = [
  { id: "all", label: "Semua" },
  { id: "active", label: "Aktif" },
  { id: "inactive", label: "Nonaktif" },
  { id: "low", label: "Stok menipis" },
];

function StockLabel({ product }: { product: InventoryProduct }) {
  const status = productStockStatus(product);
  return (
    <span className="inline-flex items-baseline gap-1.5">
      <span className="text-[15px] font-bold tabular">{formatNumber(product.stock, 3)}</span>
      {status === "out" && <span className="text-[13px] font-semibold text-danger">Habis</span>}
      {status === "low" && <span className="text-[13px] font-semibold text-warning">Menipis</span>}
    </span>
  );
}

function StatusText({ active }: { active: boolean }) {
  return active ? (
    <span className="text-[13px] font-semibold text-success">Aktif</span>
  ) : (
    <span className="text-[13px] font-medium text-muted">Nonaktif</span>
  );
}

export default function ProdukPage() {
  const { role } = useCurrentUser();
  const canManage = role === "owner" || role === "admin" || role === "warehouse";
  const { products, saveProduct, deleteProduct, updateProductPhoto } = useInventory();
  const { suppliers } = useSuppliers();
  const { categories, saveCategory, moveCategory, deleteCategory } = useCategories();
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const { groups: modifierGroups, saveGroup, moveGroup, deleteGroup } = useModifierGroups();
  const [modifierGroupsOpen, setModifierGroupsOpen] = useState(false);
  const [filter, setFilter] = useState<ActiveFilter>("all");
  const [query, setQuery] = useState("");
  const online = useOnlineStatus();
  const { pendingCount } = useSyncQueue();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<InventoryProduct | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;

    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const supplierNameFor = (product: InventoryProduct) =>
    suppliers.find((supplier) => supplier.id === product.supplierId)?.name ??
    product.supplierName ??
    "—";

  const openAdd = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (product: InventoryProduct) => {
    if (!canManage) return;
    setEditing(product);
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditing(null);
  };

  const handleSave = (values: ProductFormValues) => {
    saveProduct(values, editing?.id);
    closeForm();
    setToast(editing ? "Perubahan produk disimpan." : "Produk baru ditambahkan.");
  };

  const handleDelete = () => {
    if (!editing) return;

    deleteProduct(editing.id);
    closeForm();
    setToast("Produk dihapus.");
  };

  const keyword = query.trim().toLowerCase();
  const categoryName = (product: InventoryProduct) =>
    categoryNameFor(product.categoryId, categories);
  // Filter kategori yang sudah dihapus kembali ke "Semua kategori".
  const activeCategoryFilter =
    categoryFilter === "all" ||
    categoryFilter === "none" ||
    categories.some((category) => category.id === categoryFilter)
      ? categoryFilter
      : "all";

  const baseFiltered = useMemo(
    () =>
      products.filter((product) => {
        const known = categories.some((category) => category.id === product.categoryId);
        if (activeCategoryFilter === "none" && known) return false;
        if (
          activeCategoryFilter !== "all" &&
          activeCategoryFilter !== "none" &&
          product.categoryId !== activeCategoryFilter
        ) {
          return false;
        }

        if (keyword === "") return true;

        return (
          product.name.toLowerCase().includes(keyword) ||
          product.sku.toLowerCase().includes(keyword) ||
          product.barcode.toLowerCase().includes(keyword) ||
          categoryNameFor(product.categoryId, categories).toLowerCase().includes(keyword) ||
          supplierNameFor(product).toLowerCase().includes(keyword)
        );
      }),
    [activeCategoryFilter, categories, keyword, products, suppliers],
  );

  const counts = useMemo<Record<ActiveFilter, number>>(() => {
    const result: Record<ActiveFilter, number> = {
      all: baseFiltered.length,
      active: 0,
      inactive: 0,
      low: 0,
    };

    baseFiltered.forEach((product) => {
      if (product.isActive) result.active += 1;
      else result.inactive += 1;
      if (productStockStatus(product) === "low") result.low += 1;
    });

    return result;
  }, [baseFiltered]);

  const filtered = useMemo(
    () =>
      baseFiltered.filter((product) => {
        if (filter === "active") return product.isActive;
        if (filter === "inactive") return !product.isActive;
        if (filter === "low") return productStockStatus(product) === "low";
        return true;
      }),
    [baseFiltered, filter],
  );

  const inventoryValue = products.reduce(
    (total, product) => total + product.stock * product.costPrice,
    0,
  );
  const lowStock = products.filter(
    (product) => productStockStatus(product) === "low",
  ).length;
  const outOfStock = products.filter(
    (product) => productStockStatus(product) === "out",
  ).length;

  const stats = [
    {
      key: "total",
      label: "Total Produk",
      value: formatNumber(products.length),
      helper: "di katalog toko",
      icon: Package,
    },
    {
      key: "value",
      label: "Nilai Stok",
      value: formatRupiah(inventoryValue),
      helper: "harga beli × stok",
      icon: Coins,
    },
    {
      key: "low",
      label: "Stok Menipis",
      value: formatNumber(lowStock),
      helper: "perlu segera kulakan",
      icon: TriangleAlert,
    },
    {
      key: "out",
      label: "Stok Habis",
      value: formatNumber(outOfStock),
      helper: "tidak bisa dijual",
      icon: PackageX,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold leading-tight tracking-tight">
            Produk &amp; Stok
          </h1>
          <p className="mt-1 max-w-md text-[14px] text-muted">
            Kelola barang dagangan, harga jual, satuan, dan sisa stok dalam satu tempat.
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/produk/satuan"
              className="inline-flex h-11 items-center gap-1.5 rounded-[6px] border border-line bg-surface px-3.5 text-[15px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
            >
              <Ruler className="size-4" />
              Master Satuan
            </Link>
            <Link
              to="/produk/supplier"
              className="inline-flex h-11 items-center gap-1.5 rounded-[6px] border border-line bg-surface px-3.5 text-[15px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
            >
              <Truck className="size-4" />
              Supplier
            </Link>
            <button
              type="button"
              onClick={() => setModifierGroupsOpen(true)}
              aria-haspopup="dialog"
              className="inline-flex h-11 items-center gap-1.5 rounded-[6px] border border-line bg-surface px-3.5 text-[15px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
            >
              <ListChecks className="size-4" />
              Grup Topping
              {modifierGroups.length > 0 && (
                <span className="text-[13px] font-medium text-muted tabular">{modifierGroups.length}</span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setCategoriesOpen(true)}
              aria-haspopup="dialog"
              className="inline-flex h-11 items-center gap-1.5 rounded-[6px] border border-line bg-surface px-3.5 text-[15px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
            >
              <Tags className="size-4" />
              Kategori
              {categories.length > 0 && (
                <span className="text-[13px] font-medium text-muted tabular">
                  {formatNumber(categories.length)}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[15px] font-semibold text-on-brand transition-colors hover:bg-brand-strong"
            >
              <Plus className="size-4" strokeWidth={2.2} />
              Tambah Produk
            </button>
          </div>
        )}
      </div>

      {!online && (
        <div className="flex items-start gap-2.5 rounded-[6px] border border-warning/55 bg-warning-soft px-3.5 py-3">
          <WifiOff className="mt-0.5 size-4 shrink-0 text-warning" />
          <div>
            <p className="text-[14px] font-semibold text-warning">Mode offline</p>
            <p className="mt-0.5 text-[13px] leading-relaxed text-warning/90">
              Produk dan stok tetap bisa {canManage ? "dikelola" : "dilihat"}, perubahan disimpan di perangkat
              {pendingCount > 0 ? ` · ${pendingCount} perubahan menunggu sinkronisasi.` : "."}
            </p>
          </div>
        </div>
      )}

      <div className="flex w-full items-center gap-1 overflow-x-auto border-b border-line [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {filterOptions.map((option) => {
          const active = filter === option.id;

          return (
            <button
              key={option.id}
              type="button"
              onClick={() => setFilter(option.id)}
              aria-pressed={active}
              className={[
                "-mb-px inline-flex h-11 shrink-0 items-center gap-1.5 border-b-[3px] px-3 text-[15px] transition-colors",
                active
                  ? "border-brand font-bold text-brand"
                  : "border-transparent font-medium text-muted hover:text-foreground",
              ].join(" ")}
            >
              {option.label}
              <span className="text-[13px] font-medium text-muted tabular">
                {formatNumber(counts[option.id])}
              </span>
            </button>
          );
        })}
      </div>

      <section
        aria-label="Ringkasan stok"
        className="grid grid-cols-2 divide-x divide-y divide-line border-y border-line sm:grid-cols-4"
      >
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <div key={stat.key} className="min-w-0 px-3 py-3">
              <p className="flex items-center gap-1.5 text-[13px] font-semibold text-muted">
                <Icon className="size-4 shrink-0" aria-hidden />
                {stat.label}
              </p>
              <p className="mt-1 truncate text-[22px] font-bold leading-tight tabular">
                {stat.value}
              </p>
              <p className="mt-0.5 truncate text-[13px] text-muted">{stat.helper}</p>
            </div>
          );
        })}
      </section>

      {(lowStock > 0 || outOfStock > 0) && (
        <div className="flex flex-wrap items-start justify-between gap-2.5 rounded-[6px] border border-warning/55 bg-warning-soft px-3.5 py-3">
          <div className="flex items-start gap-2.5">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" />
            <div>
              <p className="text-[14px] font-semibold text-warning">Perlu perhatian stok</p>
              <p className="mt-0.5 text-[13px] leading-relaxed text-warning/90">
                {formatNumber(lowStock)} produk menipis · {formatNumber(outOfStock)} produk habis.
                Segera tambah stok agar tidak kehabisan.
              </p>
            </div>
          </div>

          {filter !== "low" && lowStock > 0 && (
            <button
              type="button"
              onClick={() => setFilter("low")}
              className="h-11 shrink-0 rounded-[6px] border border-warning/55 bg-warning px-3.5 text-[14px] font-semibold text-white transition-colors hover:bg-warning/90"
            >
              Lihat stok menipis
            </button>
          )}
        </div>
      )}

      <section
        aria-label="Daftar produk"
        className="flex flex-col border-t border-line"
      >
        <div className="flex flex-col gap-3 border-b border-line py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[15px] font-semibold">Katalog Produk</h2>
            <p className="mt-0.5 text-[13px] text-muted">
              {filtered.length} dari {products.length} produk
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-0 flex-1 sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <input
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Cari nama, SKU, supplier…"
                className="h-12 w-full rounded-[6px] border-[1.5px] border-foreground/80 bg-surface pl-9 pr-8 text-[15px] outline-none placeholder:text-muted focus:border-brand focus-visible:outline-none"
              />
              {query !== "" && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="absolute right-1 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
                  aria-label="Hapus pencarian"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>

            {categories.length > 0 && (
              <label className="relative">
                <span className="sr-only">Filter kategori</span>
                <select
                  value={activeCategoryFilter}
                  onChange={(event) => setCategoryFilter(event.target.value)}
                  className="h-12 max-w-48 rounded-[6px] border border-line bg-surface px-3 text-[15px] outline-none transition-colors focus:border-brand focus-visible:outline-none"
                >
                  <option value="all">Semua kategori</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                  <option value="none">Tanpa kategori</option>
                </select>
              </label>
            )}

            <span className="text-[13px] font-medium text-muted">
              {filter === "active"
                ? "Hanya aktif"
                : filter === "inactive"
                  ? "Hanya nonaktif"
                  : filter === "low"
                    ? "Stok menipis"
                    : "Semua produk"}
            </span>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <Package className="mx-auto size-6 text-muted" aria-hidden />
            <p className="mt-3 text-[16px] font-semibold">
              {keyword !== ""
                ? "Produk tidak ditemukan"
                : filter === "low"
                  ? "Tidak ada stok menipis"
                  : filter === "inactive"
                    ? "Tidak ada produk nonaktif"
                    : "Belum ada produk"}
            </p>
            <p className="mx-auto mt-1 max-w-sm text-[14px] leading-relaxed text-muted">
              {keyword !== ""
                ? "Coba kata kunci lain, atau kosongkan pencarian untuk melihat semua produk."
                : filter === "low"
                  ? "Semua produk memiliki stok di atas batas minimumnya."
                  : filter === "inactive"
                    ? "Semua produk saat ini aktif dan bisa dipilih di kasir."
                    : "Produk yang ditambahkan akan muncul di sini dan siap dipilih di layar Kasir."}
            </p>
            {products.length === 0 && canManage && (
              <button
                type="button"
                onClick={openAdd}
                className="mt-5 inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[15px] font-semibold text-on-brand transition-colors hover:bg-brand-strong"
              >
                <PackagePlus className="size-4" />
                Tambah Produk
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[980px] text-left">
                <thead>
                  <tr className="border-b border-line text-[13px] font-semibold text-muted">
                    <th className="px-4 py-2.5 font-semibold">Produk</th>
                    <th className="px-3 py-2.5 font-semibold">Kategori</th>
                    <th className="px-3 py-2.5 font-semibold">Supplier</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Harga Jual</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Stok</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Terjual</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Satuan</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Status</th>
                    <th className="w-8 px-2 py-2.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filtered.map((product) => (
                    <tr
                      key={product.id}
                      onClick={() => openEdit(product)}
                      className={[
                        "transition-colors",
                        canManage ? "cursor-pointer hover:bg-surface-muted/60" : "",
                      ].join(" ")}
                    >
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <ProductPhoto
                            src={product.imageUrl}
                            alt={`Foto ${product.name}`}
                            className="size-9 rounded-[6px] border border-line"
                            imageClassName="object-contain"
                            loading="lazy"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-[15px] font-semibold">{product.name}</p>
                            <p className="text-[13px] text-muted tabular">{product.sku}</p>
                          </div>
                        </div>
                      </td>
                      <td className="max-w-32 px-3 py-2.5">
                        <p className="truncate text-[14px] text-muted">
                          {categoryName(product)}
                        </p>
                      </td>
                      <td className="max-w-44 px-3 py-2.5">
                        <p className="truncate text-[14px] text-muted">
                          {supplierNameFor(product)}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-right text-[15px] font-bold tabular text-brand">
                        {formatRupiah(product.price)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <StockLabel product={product} />
                      </td>
                      <td className="px-3 py-2.5 text-right text-[14px] text-muted tabular">
                        {formatNumber(product.sold30d)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-[14px] text-muted">{product.unit}</td>
                      <td className="px-3 py-2.5 text-right">
                        <StatusText active={product.isActive} />
                      </td>
                      <td className="px-2 py-2.5">
                        {canManage && (
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              openEdit(product);
                            }}
                            className="grid size-11 place-items-center rounded-[6px] text-muted transition-colors hover:bg-brand-soft hover:text-brand"
                            aria-label={`Ubah ${product.name}`}
                          >
                            <Pencil className="size-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="divide-y divide-line md:hidden">
              {filtered.map((product) => (
                <li key={product.id}>
                  <button
                    type="button"
                    onClick={() => openEdit(product)}
                    disabled={!canManage}
                    className={[
                      "w-full px-4 py-3 text-left transition-colors",
                      canManage ? "active:bg-surface-muted/60" : "cursor-default",
                    ].join(" ")}
                  >
                    <div className="flex items-start gap-2.5">
                      <ProductPhoto
                        src={product.imageUrl}
                        alt={`Foto ${product.name}`}
                        className="size-10 rounded-[6px] border border-line"
                        imageClassName="object-contain"
                        loading="lazy"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-[15px] font-semibold">{product.name}</p>
                            <p className="mt-0.5 text-[13px] text-muted tabular">
                              {product.sku} · {product.unit}
                            </p>
                          </div>
                          <StatusText active={product.isActive} />
                        </div>

                        <div className="mt-2 flex items-end justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <p className="text-[15px] font-bold tabular text-brand">
                              {formatRupiah(product.price)}
                            </p>
                            <div className="mt-1.5 flex items-center gap-2">
                              <StockLabel product={product} />
                              <span className="shrink-0 text-[13px] text-muted">
                                {categoryName(product)}
                              </span>
                            </div>
                          </div>
                          <span className="shrink-0 text-[13px] text-muted tabular">
                            {formatNumber(product.sold30d)} terjual
                          </span>
                        </div>
                      </div>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-[13px] text-muted">
          <span>
            Menampilkan {filtered.length} dari {products.length} produk
          </span>
          <span>
            {canManage
              ? "Perubahan tersimpan di perangkat & dikirim otomatis"
              : "Hanya lihat katalog"}
          </span>
        </div>
      </section>

      {formOpen && (
        <ProductFormModal
          key={editing?.id ?? "new"}
          product={editing}
          onSave={handleSave}
          onDelete={editing ? handleDelete : undefined}
          onPhotoChange={updateProductPhoto}
          onClose={closeForm}
        />
      )}

      {categoriesOpen && canManage && (
        <CategoryManagerModal
          categories={categories}
          products={products}
          onSave={saveCategory}
          onMove={moveCategory}
          onDelete={deleteCategory}
          onClose={() => setCategoriesOpen(false)}
        />
      )}

      {modifierGroupsOpen && canManage && (
        <ModifierGroupManagerModal
          groups={modifierGroups}
          products={products}
          onSave={saveGroup}
          onMove={moveGroup}
          onDelete={deleteGroup}
          onClose={() => setModifierGroupsOpen(false)}
        />
      )}

      {toast && <Toast message={toast} />}
    </div>
  );
}