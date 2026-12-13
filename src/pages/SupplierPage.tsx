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
} from "lucide-react";
import { Link } from "react-router-dom";
import SupplierFormModal from "../components/products/SupplierFormModal";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import Toast from "../components/ui/Toast";
import type { Supplier } from "../data/suppliers";
import { useSuppliers, type SupplierFormValues } from "../hooks/useSuppliers";
import { formatNumber, getInitials } from "../lib/format";

type SupplierToast = {
  tone: "success" | "error";
  message: string;
};

export default function SupplierPage() {
  const { suppliers, saveSupplier, deleteSupplier } = useSuppliers();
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
      iconClass: "bg-brand-soft text-brand",
    },
    {
      key: "contact",
      label: "Ada Kontak",
      value: formatNumber(withContact),
      helper: "siap dihubungi",
      icon: UserCheck,
      iconClass: "bg-success-soft text-success",
    },
    {
      key: "no-contact",
      label: "Tanpa Kontak",
      value: formatNumber(withoutContact),
      helper: "lengkapi kontaknya",
      icon: UserX,
      iconClass: "bg-warning-soft text-warning",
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

  const confirmDelete = () => {
    if (!deleteTarget) return;

    deleteSupplier(deleteTarget.id);
    setToast({ tone: "success", message: "Supplier dihapus." });
    setDeleteTarget(null);
  };

  return (
    <div className="flex flex-col gap-4">
      <Link
        to="/produk"
        className="inline-flex w-fit items-center gap-1.5 text-[12px] font-medium text-muted transition-colors hover:text-brand"
      >
        <ArrowLeft className="size-3.5" />
        Produk &amp; Stok
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight md:text-[26px]">Data Supplier</h1>
          <p className="mt-0.5 text-[12px] text-muted md:text-[13px]">
            Simpan kontak dan catatan pemasok supaya mudah tahu harus kulakan ke mana.
          </p>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand px-4 text-[12px] font-semibold text-white shadow-sm shadow-brand/25 transition-colors hover:bg-brand-strong"
        >
          <Plus className="size-4" strokeWidth={2.2} />
          Tambah Supplier
        </button>
      </div>

      <section aria-label="Ringkasan supplier" className="grid gap-2.5 sm:grid-cols-3">
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <div
              key={stat.key}
              className="rounded-2xl border border-line bg-surface p-4 card-shadow"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="pt-0.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                  {stat.label}
                </p>
                <span
                  className={[
                    "grid size-9 shrink-0 place-items-center rounded-lg",
                    stat.iconClass,
                  ].join(" ")}
                >
                  <Icon className="size-[17px]" strokeWidth={1.9} />
                </span>
              </div>
              <p className="mt-2 text-[24px] font-semibold leading-tight tracking-tight tabular md:text-[27px]">
                {stat.value}
              </p>
              <p className="mt-1 text-[11px] text-muted">{stat.helper}</p>
            </div>
          );
        })}
      </section>

      <section
        aria-label="Daftar supplier"
        className="overflow-hidden rounded-2xl border border-line bg-surface card-shadow"
      >
        <div className="flex flex-col gap-2 border-b border-line px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[13.5px] font-semibold">Daftar Supplier</h2>
            <p className="text-[11px] text-muted">
              {filtered.length} dari {suppliers.length} supplier
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari supplier…"
              className="h-9 w-full rounded-lg border border-line bg-surface-muted pl-9 pr-3 text-[12px] outline-none transition-colors placeholder:text-muted focus:border-brand/40 focus:bg-surface focus:ring-2 focus:ring-brand/10"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <span className="mx-auto grid size-12 place-items-center rounded-xl bg-surface-muted text-muted">
              <Truck className="size-6" />
            </span>
            <p className="mt-3 text-[13px] font-medium">
              {keyword !== "" ? "Supplier tidak ditemukan" : "Belum ada supplier"}
            </p>
            <p className="mx-auto mt-1 max-w-sm text-[11.5px] leading-relaxed text-muted">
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
                  <tr className="border-b border-line bg-surface-muted/60 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-muted">
                    <th className="px-4 py-2.5 font-semibold">Supplier</th>
                    <th className="px-3 py-2.5 font-semibold">Kontak</th>
                    <th className="px-3 py-2.5 font-semibold">Catatan</th>
                    <th className="px-3 py-2.5 font-semibold">Tipe</th>
                    <th className="w-24 px-4 py-2.5 text-right font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filtered.map((supplier) => (
                    <tr key={supplier.id} className="transition-colors hover:bg-surface-muted/50">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-soft text-[10px] font-semibold text-brand">
                            {getInitials(supplier.name)}
                          </span>
                          <span className="text-[12.5px] font-medium">{supplier.name}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        {supplier.contact ? (
                          <span className="inline-flex items-center gap-1.5 text-[11.5px] text-muted">
                            <Phone className="size-3.5" />
                            {supplier.contact}
                          </span>
                        ) : (
                          <span className="text-[11.5px] text-muted">—</span>
                        )}
                      </td>
                      <td className="max-w-72 px-3 py-3">
                        <p className="truncate text-[11.5px] text-muted">
                          {supplier.notes || "—"}
                        </p>
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={[
                            "inline-flex rounded-full px-2 py-0.5 text-[10.5px] font-medium",
                            supplier.isDefault
                              ? "bg-brand-soft text-brand"
                              : "bg-surface-muted text-muted",
                          ].join(" ")}
                        >
                          {supplier.isDefault ? "Bawaan" : "Custom"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(supplier)}
                            className="grid size-7 place-items-center rounded-lg text-muted transition-colors hover:bg-brand-soft hover:text-brand"
                            aria-label={`Ubah supplier ${supplier.name}`}
                            title="Ubah supplier"
                          >
                            <Pencil className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(supplier)}
                            className="grid size-7 place-items-center rounded-lg text-muted transition-colors hover:bg-danger-soft hover:text-danger"
                            aria-label={`Hapus supplier ${supplier.name}`}
                            title="Hapus supplier"
                          >
                            <Trash2 className="size-3.5" />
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
                <li key={supplier.id} className="px-4 py-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-soft text-[10px] font-semibold text-brand">
                        {getInitials(supplier.name)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[12.5px] font-medium">{supplier.name}</p>
                        <p className="mt-0.5 flex items-center gap-1 text-[10.5px] text-muted">
                          <Phone className="size-3" />
                          {supplier.contact || "Kontak belum diisi"}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(supplier)}
                        className="grid size-7 place-items-center rounded-lg text-muted transition-colors hover:bg-brand-soft hover:text-brand"
                        aria-label={`Ubah supplier ${supplier.name}`}
                      >
                        <Pencil className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(supplier)}
                        className="grid size-7 place-items-center rounded-lg text-muted transition-colors hover:bg-danger-soft hover:text-danger"
                        aria-label={`Hapus supplier ${supplier.name}`}
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </div>
                  {supplier.notes && (
                    <p className="mt-2 line-clamp-2 text-[10.5px] leading-relaxed text-muted">
                      {supplier.notes}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-[10.5px] text-muted">
          <span>Supplier bisa ditautkan ke produk.</span>
          <span>Perubahan tersimpan di perangkat</span>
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
