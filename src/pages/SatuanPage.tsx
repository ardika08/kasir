import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  CircleSlash,
  Link2,
  Pencil,
  Plus,
  Ruler,
  Trash2,
} from "lucide-react";
import { Link } from "react-router-dom";
import UnitFormModal from "../components/products/UnitFormModal";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import Toast from "../components/ui/Toast";
import type { UnitOption } from "../data/units";
import { useInventory } from "../hooks/useInventory";
import { useUnits, type UnitFormValues } from "../hooks/useUnits";
import { formatNumber } from "../lib/format";

type UnitToast = {
  tone: "success" | "error";
  message: string;
};

export default function SatuanPage() {
  const { units, saveUnit, deleteUnit } = useUnits();
  const { products } = useInventory();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<UnitOption | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UnitOption | null>(null);
  const [toast, setToast] = useState<UnitToast | null>(null);

  useEffect(() => {
    if (!toast) return;

    const timer = window.setTimeout(() => setToast(null), 3800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const usage = useMemo(() => {
    const counts: Record<string, number> = {};

    products.forEach((product) => {
      const unit = product.unitId
        ? units.find((item) => item.id === product.unitId)
        : units.find(
            (item) => item.abbreviation.toLowerCase() === product.unit.toLowerCase(),
          );
      if (unit) counts[unit.id] = (counts[unit.id] ?? 0) + 1;
    });

    return counts;
  }, [products, units]);

  const usedCount = units.filter((unit) => (usage[unit.id] ?? 0) > 0).length;

  const stats = [
    {
      key: "total",
      label: "Total Satuan",
      value: formatNumber(units.length),
      helper: "tersedia untuk produk",
      icon: Ruler,
    },
    {
      key: "used",
      label: "Dipakai Produk",
      value: formatNumber(usedCount),
      helper: "tidak bisa dihapus",
      icon: Link2,
    },
    {
      key: "unused",
      label: "Belum Dipakai",
      value: formatNumber(units.length - usedCount),
      helper: "aman untuk dihapus",
      icon: CircleSlash,
    },
  ];

  const openAdd = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (unit: UnitOption) => {
    setEditing(unit);
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditing(null);
  };

  const handleSave = (values: UnitFormValues) => {
    saveUnit(values, editing?.id);
    closeForm();
    setToast({ tone: "success", message: editing ? "Satuan diperbarui." : "Satuan ditambahkan." });
  };

  const requestDelete = (unit: UnitOption) => {
    const count = usage[unit.id] ?? 0;

    if (count > 0) {
      setToast({
        tone: "error",
        message: `Satuan "${unit.name}" masih dipakai oleh ${formatNumber(count)} produk dan tidak bisa dihapus.`,
      });
      return;
    }

    setDeleteTarget(unit);
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;

    deleteUnit(deleteTarget.id);
    setToast({ tone: "success", message: "Satuan dihapus." });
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
          <h1 className="text-[22px] font-bold leading-tight tracking-tight">Master Satuan</h1>
          <p className="mt-1 max-w-md text-[14px] text-muted">
            Atur satuan seperti pcs, kg, atau liter agar hitungan jual sesuai cara dagang.
          </p>
        </div>

        <button
          type="button"
          onClick={openAdd}
          className="inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[15px] font-semibold text-on-brand transition-colors hover:bg-brand-strong"
        >
          <Plus className="size-4" strokeWidth={2.2} />
          Tambah Satuan
        </button>
      </div>

      <section
        aria-label="Ringkasan satuan"
        className="grid grid-cols-3 divide-x divide-line border-y border-line sm:border-b"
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
        aria-label="Daftar satuan"
        className="flex flex-col border-t border-line"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-3.5">
          <div>
            <h2 className="text-[15px] font-semibold">Daftar Satuan</h2>
            <p className="mt-0.5 text-[13px] text-muted">{units.length} satuan tersedia</p>
          </div>
          <span className="text-[13px] font-medium text-muted">
            Dipakai {usedCount} satuan
          </span>
        </div>

        {units.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <Ruler className="mx-auto size-6 text-muted" aria-hidden />
            <p className="mt-3 text-[16px] font-semibold">Belum ada satuan</p>
            <p className="mx-auto mt-1 max-w-sm text-[14px] leading-relaxed text-muted">
              Tambahkan satuan agar produk bisa dihitung sesuai cara dagang Anda.
            </p>
          </div>
        ) : (
          <>
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[640px] text-left">
                <thead>
                  <tr className="border-b border-line text-[13px] font-semibold text-muted">
                    <th className="px-4 py-2.5 font-semibold">Satuan</th>
                    <th className="px-3 py-2.5 font-semibold">Singkatan</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Dipakai</th>
                    <th className="px-3 py-2.5 font-semibold">Tipe</th>
                    <th className="w-24 px-4 py-2.5 text-right font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {units.map((unit) => {
                    const count = usage[unit.id] ?? 0;

                    return (
                      <tr key={unit.id} className="transition-colors hover:bg-surface-muted/60">
                        <td className="px-4 py-2.5">
                          <span className="text-[15px] font-semibold">{unit.name}</span>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="text-[14px] text-muted tabular">{unit.abbreviation}</span>
                        </td>
                        <td className="px-3 py-2.5 text-right text-[14px] text-muted tabular">
                          {count > 0 ? `${formatNumber(count)} produk` : "—"}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={[
                              "text-[13px] font-semibold",
                              unit.isDefault ? "text-brand" : "text-muted",
                            ].join(" ")}
                          >
                            {unit.isDefault ? "Bawaan" : "Custom"}
                          </span>
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(unit)}
                              className="grid size-11 place-items-center rounded-[6px] text-muted transition-colors hover:bg-brand-soft hover:text-brand"
                              aria-label={`Ubah satuan ${unit.name}`}
                              title="Ubah satuan"
                            >
                              <Pencil className="size-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => requestDelete(unit)}
                              className="grid size-11 place-items-center rounded-[6px] text-muted transition-colors hover:bg-danger-soft hover:text-danger"
                              aria-label={`Hapus satuan ${unit.name}`}
                              title="Hapus satuan"
                            >
                              <Trash2 className="size-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <ul className="divide-y divide-line sm:hidden">
              {units.map((unit) => {
                const count = usage[unit.id] ?? 0;

                return (
                  <li key={unit.id} className="px-4 py-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <div className="min-w-0">
                          <p className="truncate text-[15px] font-semibold">{unit.name}</p>
                          <p className="mt-0.5 text-[13px] text-muted tabular">
                            {unit.abbreviation} · {count > 0 ? `${count} produk` : "belum dipakai"}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(unit)}
                          className="grid size-11 place-items-center rounded-[6px] text-muted transition-colors hover:bg-brand-soft hover:text-brand"
                          aria-label={`Ubah satuan ${unit.name}`}
                        >
                          <Pencil className="size-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => requestDelete(unit)}
                          className="grid size-11 place-items-center rounded-[6px] text-muted transition-colors hover:bg-danger-soft hover:text-danger"
                          aria-label={`Hapus satuan ${unit.name}`}
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                    </div>
                    <span
                      className={[
                        "mt-1 inline-block text-[13px] font-semibold",
                        unit.isDefault ? "text-brand" : "text-muted",
                      ].join(" ")}
                    >
                      {unit.isDefault ? "Bawaan" : "Custom"}
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-[13px] text-muted">
          <span>Satuan yang dipakai produk tidak bisa dihapus.</span>
          <span>Perubahan tersimpan di perangkat & dikirim otomatis</span>
        </div>
      </section>

      {formOpen && (
        <UnitFormModal
          key={editing?.id ?? "new"}
          unit={editing}
          existingUnits={units}
          usageCount={editing ? usage[editing.id] ?? 0 : 0}
          onSave={handleSave}
          onClose={closeForm}
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          title="Hapus Satuan"
          message={`Hapus satuan "${deleteTarget.name}" (${deleteTarget.abbreviation})? Satuan ini belum dipakai produk, jadi aman dihapus.`}
          confirmLabel="Hapus Satuan"
          onConfirm={confirmDelete}
          onClose={() => setDeleteTarget(null)}
        />
      )}

      {toast && <Toast tone={toast.tone} message={toast.message} />}
    </div>
  );
}
