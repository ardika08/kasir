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
  TriangleAlert,
  Truck,
  WifiOff,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import ProductFormModal from "../components/products/ProductFormModal";
import Toast from "../components/ui/Toast";
import {
  getCategoryName,
  productStockStatus,
  type InventoryProduct,
} from "../data/inventory";
import { useInventory, type ProductFormValues } from "../hooks/useInventory";
import { useSuppliers } from "../hooks/useSuppliers";
import { useSyncQueue } from "../hooks/useSyncQueue";
import { useOnlineStatus } from "../lib/hooks";
import { formatNumber, formatRupiah } from "../lib/format";

type ActiveFilter = "all" | "active" | "inactive" | "low";

const filterOptions: { id: ActiveFilter; label: string }[] = [
  { id: "all", label: "Semua" },
  { id: "active", label: "Aktif" },
  { id: "inactive", label: "Nonaktif" },
  { id: "low", label: "Stok menipis" },
];

const stockBarMax = 50;

function StockCell({ product }: { product: InventoryProduct }) {
  const status = productStockStatus(product);
  const width = Math.min(100, Math.round((Math.max(0, product.stock) / stockBarMax) * 100));

  return (
    <div className="min-w-24">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-semibold tabular">{formatNumber(product.stock)}</span>
        {status === "out" && (
          <span className="rounded-full bg-danger-soft px-1.5 py-0.5 text-[10px] font-medium text-danger">
            Habis
          </span>
        )}
        {status === "low" && (
          <span className="rounded-full bg-warning-soft px-1.5 py-0.5 text-[10px] font-medium text-warning">
            Menipis
          </span>
        )}
      </div>
      <div className="mt-1 h-1 overflow-hidden rounded-full bg-surface-muted">
        <div
          className={[
            "h-full rounded-full",
            status === "out" ? "bg-danger" : status === "low" ? "bg-warning" : "bg-success",
          ].join(" ")}
          style={{ width: `${status === "out" ? 0 : Math.max(4, width)}%` }}
        />
      </div>
    </div>
  );
}

function StatusPill({ active }: { active: boolean }) {
  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-medium",
        active ? "bg-success-soft text-success" : "bg-surface-muted text-muted",
      ].join(" ")}
    >
      <span className={["size-1.5 rounded-full", active ? "bg-success" : "bg-muted"].join(" ")} />
      {active ? "Aktif" : "Nonaktif"}
    </span>
  );
}

export default function ProdukPage() {
  const { products, saveProduct, deleteProduct } = useInventory();
  const { suppliers } = useSuppliers();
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

  const baseFiltered = useMemo(
    () =>
      products.filter((product) => {
        if (keyword === "") return true;

        return (
          product.name.toLowerCase().includes(keyword) ||
          product.sku.toLowerCase().includes(keyword) ||
          product.barcode.toLowerCase().includes(keyword) ||
          getCategoryName(product.categoryId).toLowerCase().includes(keyword) ||
          supplierNameFor(product).toLowerCase().includes(keyword)
        );
      }),
    [keyword, products, suppliers],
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
      iconClass: "bg-brand-soft text-brand",
    },
    {
      key: "value",
      label: "Nilai Stok",
      value: formatRupiah(inventoryValue),
      helper: "harga beli × stok",
      icon: Coins,
      iconClass: "bg-success-soft text-success",
    },
    {
      key: "low",
      label: "Stok Menipis",
      value: formatNumber(lowStock),
      helper: "perlu segera kulakan",
      icon: TriangleAlert,
      iconClass: "bg-warning-soft text-warning",
    },
    {
      key: "out",
      label: "Stok Habis",
      value: formatNumber(outOfStock),
      helper: "tidak bisa dijual",
      icon: PackageX,
      iconClass: "bg-danger-soft text-danger",
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight md:text-[26px]">
            Produk &amp; Stok
          </h1>
          <p className="mt-0.5 text-[12px] text-muted md:text-[13px]">
            Kelola barang dagangan, harga jual, satuan, dan sisa stok dalam satu tempat.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/produk/satuan"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 text-[12px] font-medium text-foreground card-shadow transition-colors hover:border-brand/30 hover:text-brand"
          >
            <Ruler className="size-4" />
            Master Satuan
          </Link>
          <Link
            to="/produk/supplier"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 text-[12px] font-medium text-foreground card-shadow transition-colors hover:border-brand/30 hover:text-brand"
          >
            <Truck className="size-4" />
            Supplier
          </Link>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand px-4 text-[12px] font-semibold text-white shadow-sm shadow-brand/25 transition-colors hover:bg-brand-strong"
          >
            <Plus className="size-4" strokeWidth={2.2} />
            Tambah Produk
          </button>
        </div>
      </div>

      {!online && (
        <div className="flex items-start gap-2.5 rounded-xl border border-warning/30 bg-warning-soft px-3.5 py-2.5">
          <WifiOff className="mt-0.5 size-4 shrink-0 text-warning" />
          <div>
            <p className="text-[11.5px] font-semibold text-warning">Mode offline</p>
            <p className="mt-0.5 text-[10.5px] leading-relaxed text-warning/90">
              Produk dan stok tetap bisa dikelola, perubahan disimpan di perangkat
              {pendingCount > 0 ? ` · ${pendingCount} transaksi menunggu sinkronisasi.` : "."}
            </p>
          </div>
        </div>
      )}

      <div className="flex w-full items-center gap-0.5 overflow-x-auto rounded-xl border border-line bg-surface p-1 card-shadow">
        {filterOptions.map((option) => {
          const active = filter === option.id;

          return (
            <button
              key={option.id}
              type="button"
              onClick={() => setFilter(option.id)}
              aria-pressed={active}
              className={[
                "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[12px] transition-colors sm:px-3",
                active
                  ? "bg-brand-soft font-semibold text-brand"
                  : "font-medium text-muted hover:bg-surface-muted hover:text-foreground",
              ].join(" ")}
            >
              {option.label}
              <span
                className={[
                  "rounded px-1 py-px text-[10.5px] font-medium tabular",
                  active ? "bg-brand/10 text-brand" : "bg-surface-muted text-muted",
                ].join(" ")}
              >
                {formatNumber(counts[option.id])}
              </span>
            </button>
          );
        })}
      </div>

      <section
        aria-label="Ringkasan produk"
        className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-3"
      >
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <div
              key={stat.key}
              className="rounded-2xl border border-line bg-surface p-3.5 card-shadow lg:p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="pt-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-muted lg:text-[10.5px]">
                  {stat.label}
                </p>
                <span
                  className={[
                    "grid size-8 shrink-0 place-items-center rounded-lg lg:size-9",
                    stat.iconClass,
                  ].join(" ")}
                >
                  <Icon className="size-4 lg:size-[17px]" strokeWidth={1.9} />
                </span>
              </div>
              <p className="mt-2 truncate text-[21px] font-semibold leading-tight tracking-tight tabular lg:text-[27px]">
                {stat.value}
              </p>
              <p className="mt-1 truncate text-[10.5px] text-muted lg:text-[11px]">
                {stat.helper}
              </p>
            </div>
          );
        })}
      </section>

      {(lowStock > 0 || outOfStock > 0) && (
        <div className="flex flex-wrap items-start justify-between gap-2.5 rounded-xl border border-warning/30 bg-warning-soft px-3.5 py-2.5">
          <div className="flex items-start gap-2.5">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" />
            <div>
              <p className="text-[11.5px] font-semibold text-warning">Perlu perhatian stok</p>
              <p className="mt-0.5 text-[10.5px] leading-relaxed text-warning/90">
                {formatNumber(lowStock)} produk menipis · {formatNumber(outOfStock)} produk habis.
                Segera tambah stok agar tidak kehabisan.
              </p>
            </div>
          </div>

          {filter !== "low" && lowStock > 0 && (
            <button
              type="button"
              onClick={() => setFilter("low")}
              className="shrink-0 rounded-lg bg-warning px-2.5 py-1 text-[10.5px] font-semibold text-white transition-colors hover:bg-warning/90"
            >
              Lihat stok menipis
            </button>
          )}
        </div>
      )}

      <section
        aria-label="Daftar produk"
        className="overflow-hidden rounded-2xl border border-line bg-surface card-shadow"
      >
        <div className="flex flex-col gap-2 border-b border-line px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[13.5px] font-semibold">Katalog Produk</h2>
            <p className="text-[11px] text-muted">
              {filtered.length} dari {products.length} produk
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-0 flex-1 sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
              <input
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Cari nama, SKU, supplier…"
                className="h-9 w-full rounded-lg border border-line bg-surface-muted pl-9 pr-8 text-[12px] outline-none transition-colors placeholder:text-muted focus:border-brand/40 focus:bg-surface focus:ring-2 focus:ring-brand/10"
              />
              {query !== "" && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="absolute right-1.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
                  aria-label="Hapus pencarian"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>

            <span className="rounded-lg border border-line bg-surface-muted px-2.5 py-1 text-[11px] font-medium text-muted">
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
          <div className="px-6 py-14 text-center">
            <span className="mx-auto grid size-12 place-items-center rounded-xl bg-surface-muted text-muted">
              <Package className="size-6" />
            </span>
            <p className="mt-3 text-[13px] font-medium">
              {keyword !== ""
                ? "Produk tidak ditemukan"
                : filter === "low"
                  ? "Tidak ada stok menipis"
                  : filter === "inactive"
                    ? "Tidak ada produk nonaktif"
                    : "Belum ada produk"}
            </p>
            <p className="mx-auto mt-1 max-w-sm text-[11.5px] leading-relaxed text-muted">
              {keyword !== ""
                ? "Coba kata kunci lain, atau kosongkan pencarian untuk melihat semua produk."
                : filter === "low"
                  ? "Semua produk memiliki stok di atas batas minimumnya."
                  : filter === "inactive"
                    ? "Semua produk saat ini aktif dan bisa dipilih di kasir."
                    : "Produk yang ditambahkan akan muncul di sini dan siap dipilih di layar Kasir."}
            </p>
            {products.length === 0 && (
              <button
                type="button"
                onClick={openAdd}
                className="mt-5 inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand px-4 text-[12px] font-semibold text-white shadow-sm shadow-brand/25 transition-colors hover:bg-brand-strong"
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
                  <tr className="border-b border-line bg-surface-muted/60 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                    <th className="px-4 py-2.5 font-semibold">Produk</th>
                    <th className="px-3 py-2.5 font-semibold">Kategori</th>
                    <th className="px-3 py-2.5 font-semibold">Supplier</th>
                    <th className="px-3 py-2.5 font-semibold">Harga Jual</th>
                    <th className="px-3 py-2.5 font-semibold">Stok</th>
                    <th className="px-3 py-2.5 font-semibold">Terjual</th>
                    <th className="px-3 py-2.5 font-semibold">Satuan</th>
                    <th className="px-3 py-2.5 font-semibold">Status</th>
                    <th className="w-8 px-2 py-2.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filtered.map((product) => (
                    <tr
                      key={product.id}
                      onClick={() => openEdit(product)}
                      className="cursor-pointer transition-colors hover:bg-surface-muted/50"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-lg bg-surface-muted text-lg">
                            {product.imageUrl ? (
                              <img
                                src={product.imageUrl}
                                alt={product.name}
                                className="size-full object-contain"
                              />
                            ) : (
                              product.emoji
                            )}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-[12.5px] font-medium">{product.name}</p>
                            <p className="mt-0.5 text-[10.5px] text-muted tabular">
                              {product.sku}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <span className="rounded-md bg-surface-muted px-2 py-0.5 text-[10.5px] font-medium text-muted">
                          {getCategoryName(product.categoryId)}
                        </span>
                      </td>
                      <td className="max-w-44 px-3 py-3">
                        <p className="truncate text-[11.5px] text-muted">
                          {supplierNameFor(product)}
                        </p>
                      </td>
                      <td className="px-3 py-3 text-[12px] font-semibold tabular">
                        {formatRupiah(product.price)}
                      </td>
                      <td className="px-3 py-3">
                        <StockCell product={product} />
                      </td>
                      <td className="px-3 py-3 text-[11.5px] text-muted tabular">
                        {formatNumber(product.sold30d)}
                      </td>
                      <td className="px-3 py-3 text-[11.5px] text-muted">{product.unit}</td>
                      <td className="px-3 py-3">
                        <StatusPill active={product.isActive} />
                      </td>
                      <td className="px-2 py-3">
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            openEdit(product);
                          }}
                          className="grid size-7 place-items-center rounded-lg text-muted transition-colors hover:bg-brand-soft hover:text-brand"
                          aria-label={`Ubah ${product.name}`}
                        >
                          <Pencil className="size-3.5" />
                        </button>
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
                    className="w-full px-4 py-3.5 text-left transition-colors active:bg-surface-muted/60"
                  >
                  <div className="flex items-start gap-2.5">
                    <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg bg-surface-muted text-xl">
                      {product.imageUrl ? (
                        <img
                          src={product.imageUrl}
                          alt={product.name}
                          className="size-full object-contain"
                        />
                      ) : (
                        product.emoji
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-[12.5px] font-medium">{product.name}</p>
                          <p className="mt-0.5 text-[10.5px] text-muted tabular">
                            {product.sku} · {product.unit}
                          </p>
                        </div>
                        <StatusPill active={product.isActive} />
                      </div>

                      <div className="mt-2.5 flex items-end justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="text-[12px] font-semibold tabular">
                            {formatRupiah(product.price)}
                          </p>
                          <div className="mt-1.5 flex items-center gap-2">
                            <StockCell product={product} />
                            <span className="shrink-0 text-[10.5px] text-muted">
                              {getCategoryName(product.categoryId)}
                            </span>
                          </div>
                        </div>
                        <span className="shrink-0 text-[10.5px] text-muted tabular">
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

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-[10.5px] text-muted">
          <span>
            Menampilkan {filtered.length} dari {products.length} produk
          </span>
          <span>Perubahan tersimpan di perangkat</span>
        </div>
      </section>

      {formOpen && (
        <ProductFormModal
          key={editing?.id ?? "new"}
          product={editing}
          onSave={handleSave}
          onDelete={editing ? handleDelete : undefined}
          onClose={closeForm}
        />
      )}

      {toast && <Toast message={toast} />}
    </div>
  );
}
