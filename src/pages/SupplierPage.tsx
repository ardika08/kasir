import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Phone,
  Pencil,
  Plus,
  Search,
  Trash2,
  Truck,
  UserCheck,
  UserX,
  X,
} from "lucide-react";
import { Link } from "react-router-dom";
import SupplierFormModal from "../components/products/SupplierFormModal";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import Toast from "../components/ui/Toast";
import type { Supplier } from "../data/suppliers";
import { useInventory } from "../hooks/useInventory";
import { useSuppliers, type SupplierFormValues } from "../hooks/useSuppliers";
import { formatNumber, getInitials } from "../lib/format";

type SupplierToast = {
  tone: "success" | "error";
  message: string;
};

export default function SupplierPage() {
  const { suppliers, saveSupplier, deleteSupplier } = useSuppliers();
  const { products } = useInventory();
  const [query, setQuery] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Supplier | null>(null);
  const [toast, setToast] = useState<SupplierToast | null>(null);

  useEffect(() => {
    if (!toast) return;

    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const keyword = query.trim().toLowerCase();

  const filtered = useMemo(
    () =>
      suppliers.filter((supplier) => {
        if (keyword === "") return true;
        return (
          supplier.name.toLowerCase().includes(keyword) ||
          supplier.contact.toLowerCase().includes(keyword) ||
          supplier.notes.toLowerCase().includes(keyword)
        );
      }),
    [keyword, suppliers],
  );

  const withContact = suppliers.filter((supplier) => supplier.contact.trim() !== "").length;
  const withoutContact = suppliers.length - withContact;

  const stats = [
    {
      key: "total",
      label: "Total Supplier",
      value: formatNumber(suppliers.length),
      helper: "pemasok terdaftar",
      icon: Truck,
    },
    {
      key: "contact",
      label: "Ada Kontak",
      value: formatNumber(withContact),
      helper: "siap dihubungi",
      icon: UserCheck,
    },
    {
      key: "no-contact",
      label: "Tanpa Kontak",
      value: formatNumber(withoutContact),
      helper: "lengkapi kontaknya",
      icon: UserX,
    },
  ];

  const openAdd = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (supplier: Supplier) => {
    setEditing(supplier);
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditing(null);
  };

  const handleSave = (values: SupplierFormValues) => {
    saveSupplier(values, editing?.id);
    closeForm();
    setToast({
      tone: "success",
      message: editing ? "Supplier diperbarui." : "Supplier ditambahkan.",
    });
  };

  const supplierUsageCount = (supplier: Supplier) =>
    products.filter(
      (product) =>
        product.supplierId === supplier.id ||
        (!product.supplierId &&
          product.supplierName !== null &&
          product.supplierName.trim().toLowerCase() === supplier.name.trim().toLowerCase()),
    ).length;

  const requestDelete = (supplier: Supplier) => {
    const count = supplierUsageCount(supplier);
    if (count > 0) {
      setToast({
        tone: "error",
        message: `Supplier "${supplier.name}" masih dipakai oleh ${formatNumber(count)} produk dan tidak bisa dihapus.`,
      });
      return;
    }
    setDeleteTarget(supplier);
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;

    deleteSupplier(deleteTarget.id);
    setToast({ tone: "success", message: "Supplier dihapus." });
    setDeleteTarget(null);
  };

  return (
    <div className="flex flex-col gap-6">
      <Link
        to="/produk"
        className="inline-flex w-fit items-center gap-1.5 text-[14px] font-semibold text-muted transition-colors hover:text-brand"
      >
        <ArrowLeft className="size-4" />
        Produk &amp; Stok
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold leading-tight tracking-tight">Data Supplier</h1>
          <p className="mt-1 max-w-md text-[14px] text-muted">
            Simpan kontak dan catatan pemasok supaya mudah tahu harus kulakan ke mana.
          </p>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[15px] font-semibold text-on-brand transition-colors hover:bg-brand-strong"
        >
          <Plus className="size-4" strokeWidth={2.2} />
          Tambah Supplier
        </button>
      </div>

      <section
        aria-label="Ringkasan supplier"
        className="grid grid-cols-3 divide-x divide-line border-y border-line"
      >
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <div key={stat.key} className="min-w-0 px-3 py-3 sm:px-4">
              <p className="flex items-center gap-1.5 text-[13px] font-semibold text-muted">
                <Icon className="size-4 shrink-0" aria-hidden />
                {stat.label}
              </p>
              <p className="mt-1 text-[22px] font-bold leading-tight tabular">{stat.value}</p>
              <p className="mt-0.5 truncate text-[13px] text-muted">{stat.helper}</p>
            </div>
          );
        })}
      </section>

      <section
        aria-label="Daftar supplier"
        className="flex flex-col border-t border-line"
      >
        <div className="flex flex-col gap-3 border-b border-line py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[15px] font-semibold">Daftar Supplier</h2>
            <p className="mt-0.5 text-[13px] text-muted">
              {filtered.length} dari {suppliers.length} supplier
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari supplier…"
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
        </div>

        {filtered.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <Truck className="mx-auto size-6 text-muted" aria-hidden />
            <p className="mt-3 text-[16px] font-semibold">
              {keyword !== "" ? "Supplier tidak ditemukan" : "Belum ada supplier"}
            </p>
            <p className="mx-auto mt-1 max-w-sm text-[14px] leading-relaxed text-muted">
              {keyword !== ""
                ? "Coba kata kunci lain atau kosongkan pencarian."
                : "Tambahkan supplier agar produk bisa ditautkan ke pemasoknya."}
            </p>
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[700px] text-left">
                <thead>
                  <tr className="border-b border-line text-[13px] font-semibold text-muted">
                    <th className="px-4 py-2.5 font-semibold">Supplier</th>
                    <th className="px-3 py-2.5 font-semibold">Kontak</th>
                    <th className="px-3 py-2.5 font-semibold">Catatan</th>
                    <th className="px-3 py-2.5 font-semibold">Tipe</th>
                    <th className="w-24 px-4 py-2.5 text-right font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filtered.map((supplier) => (
                    <tr key={supplier.id} className="transition-colors hover:bg-surface-muted/60">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <span className="grid size-9 shrink-0 place-items-center rounded-[6px] bg-brand-soft text-[13px] font-bold text-brand">
                            {getInitials(supplier.name)}
                          </span>
                          <span className="text-[15px] font-semibold">{supplier.name}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        {supplier.contact ? (
                          <span className="inline-flex items-center gap-1.5 text-[14px] text-muted">
                            <Phone className="size-3.5" />
                            {supplier.contact}
                          </span>
                        ) : (
                          <span className="text-[14px] text-muted">—</span>
                        )}
                      </td>
                      <td className="max-w-72 px-3 py-2.5">
                        <p className="truncate text-[14px] text-muted">
                          {supplier.notes || "—"}
                        </p>
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={[
                            "text-[13px] font-semibold",
                            supplier.isDefault ? "text-brand" : "text-muted",
                          ].join(" ")}
                        >
                          {supplier.isDefault ? "Bawaan" : "Custom"}
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(supplier)}
                            className="grid size-11 place-items-center rounded-[6px] text-muted transition-colors hover:bg-brand-soft hover:text-brand"
                            aria-label={`Ubah supplier ${supplier.name}`}
                            title="Ubah supplier"
                          >
                            <Pencil className="size-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => requestDelete(supplier)}
                            className="grid size-11 place-items-center rounded-[6px] text-muted transition-colors hover:bg-danger-soft hover:text-danger"
                            aria-label={`Hapus supplier ${supplier.name}`}
                            title="Hapus supplier"
                          >
                            <Trash2 className="size-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="divide-y divide-line sm:hidden">
              {filtered.map((supplier) => (
                <li key={supplier.id} className="px-4 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="grid size-9 shrink-0 place-items-center rounded-[6px] bg-brand-soft text-[13px] font-bold text-brand">
                        {getInitials(supplier.name)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[15px] font-semibold">{supplier.name}</p>
                        <p className="mt-0.5 flex items-center gap-1 text-[13px] text-muted">
                          <Phone className="size-3" />
                          {supplier.contact || "Kontak belum diisi"}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(supplier)}
                        className="grid size-11 place-items-center rounded-[6px] text-muted transition-colors hover:bg-brand-soft hover:text-brand"
                        aria-label={`Ubah supplier ${supplier.name}`}
                      >
                        <Pencil className="size-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => requestDelete(supplier)}
                        className="grid size-11 place-items-center rounded-[6px] text-muted transition-colors hover:bg-danger-soft hover:text-danger"
                        aria-label={`Hapus supplier ${supplier.name}`}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                  </div>
                  {supplier.notes && (
                    <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-muted">
                      {supplier.notes}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-[13px] text-muted">
          <span>Supplier yang dipakai produk tidak bisa dihapus.</span>
          <span>Perubahan tersimpan di perangkat & dikirim otomatis</span>
        </div>
      </section>

      {formOpen && (
        <SupplierFormModal
          key={editing?.id ?? "new"}
          supplier={editing}
          existingSuppliers={suppliers}
          onSave={handleSave}
          onClose={closeForm}
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          title="Hapus Supplier"
          message={`Hapus supplier "${deleteTarget.name}"? Data pemasok ini akan hilang dari daftar.`}
          confirmLabel="Hapus Supplier"
          onConfirm={confirmDelete}
          onClose={() => setDeleteTarget(null)}
        />
      )}

      {toast && <Toast tone={toast.tone} message={toast.message} />}
    </div>
  );
}
