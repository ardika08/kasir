import { useEffect, useState, type FormEvent } from "react";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { Check, Ruler, X } from "lucide-react";
import type { UnitOption } from "../../data/units";
import type { UnitFormValues } from "../../hooks/useUnits";

type UnitFormModalProps = {
  unit: UnitOption | null;
  existingUnits: UnitOption[];
  usageCount: number;
  onSave: (values: UnitFormValues) => void;
  onClose: () => void;
};

type FormErrors = Partial<Record<"name" | "abbreviation", string>>;

export default function UnitFormModal({
  unit,
  existingUnits,
  usageCount,
  onSave,
  onClose,
}: UnitFormModalProps) {
  const [name, setName] = useState(unit?.name ?? "");
  const [abbreviation, setAbbreviation] = useState(unit?.abbreviation ?? "");
  const [errors, setErrors] = useState<FormErrors>({});

  const abbreviationLocked = Boolean(unit && usageCount > 0);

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

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const nextErrors: FormErrors = {};
    const normalizedName = name.trim().toLowerCase();
    const normalizedAbbreviation = abbreviation.trim().toLowerCase();

    if (normalizedName === "") {
      nextErrors.name = "Nama satuan wajib diisi.";
    } else if (normalizedName.length > 40) {
      nextErrors.name = "Nama satuan maksimal 40 karakter.";
    } else if (
      existingUnits.some(
        (item) => item.id !== unit?.id && item.name.trim().toLowerCase() === normalizedName,
      )
    ) {
      nextErrors.name = "Nama satuan sudah digunakan.";
    }

    if (!abbreviationLocked) {
      if (normalizedAbbreviation === "") {
        nextErrors.abbreviation = "Singkatan wajib diisi.";
      } else if (normalizedAbbreviation.length > 10) {
        nextErrors.abbreviation = "Singkatan maksimal 10 karakter.";
      } else if (!/^[a-z0-9]+$/.test(normalizedAbbreviation)) {
        nextErrors.abbreviation = "Singkatan hanya boleh huruf dan angka, tanpa spasi.";
      } else if (
        existingUnits.some(
          (item) =>
            item.id !== unit?.id &&
            item.abbreviation.trim().toLowerCase() === normalizedAbbreviation,
        )
      ) {
        nextErrors.abbreviation = "Singkatan satuan sudah digunakan.";
      }
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    onSave({
      name: name.trim(),
      abbreviation: abbreviationLocked ? unit?.abbreviation ?? "" : abbreviation.trim(),
    });
  };

  const inputClass = (error?: string) =>
    [
      "h-10 w-full rounded-lg border bg-surface-muted px-3 text-[12.5px] outline-none transition-colors focus:bg-surface focus:ring-2",
      error
        ? "border-danger focus:border-danger focus:ring-danger/10"
        : "border-line focus:border-brand focus:ring-brand/10",
    ].join(" ");

  const dialogRef = useFocusTrap<HTMLFormElement>();

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-slate-950/40 p-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="unit-form-title"
        onSubmit={handleSubmit}
        className="w-full max-w-sm overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-10 place-items-center rounded-lg bg-brand-soft text-brand">
              <Ruler className="size-5" />
            </span>
            <div>
              <h2 id="unit-form-title" className="text-[14px] font-semibold leading-tight">
                {unit ? "Ubah Satuan" : "Tambah Satuan"}
              </h2>
              <p className="text-[11px] text-muted">Satuan dipakai berulang di banyak produk.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            aria-label="Tutup form satuan"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="p-4">
          <label htmlFor="unit-name" className="text-[11px] font-semibold text-muted">
            Nama satuan
          </label>
          <input
            id="unit-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={40}
            placeholder="Contoh: Kilogram"
            className={`mt-1 ${inputClass(errors.name)}`}
          />
          {errors.name && (
            <p className="mt-1 text-[10.5px] font-medium text-danger">{errors.name}</p>
          )}

          <label htmlFor="unit-abbreviation" className="mt-3 block text-[11px] font-semibold text-muted">
            Singkatan
          </label>
          <input
            id="unit-abbreviation"
            value={abbreviation}
            onChange={(event) => setAbbreviation(event.target.value)}
            maxLength={10}
            disabled={abbreviationLocked}
            placeholder="Contoh: kg"
            className={`mt-1 ${inputClass(errors.abbreviation)} disabled:cursor-not-allowed disabled:opacity-60`}
          />
          {errors.abbreviation && (
            <p className="mt-1 text-[10.5px] font-medium text-danger">{errors.abbreviation}</p>
          )}
          <p className="mt-1 text-[10.5px] text-muted">
            {abbreviationLocked
              ? `Singkatan tidak dapat diubah karena dipakai oleh ${usageCount} produk.`
              : "Gunakan huruf/angka tanpa spasi, misalnya pcs, kg, atau liter."}
          </p>

          <div className="mt-4 rounded-xl border border-dashed border-line bg-surface-muted/60 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted">
              Pratinjau
            </p>
            <p className="mt-1 text-[13px] font-medium">
              1 {name.trim() || "satuan"}{" "}
              <span className="text-muted">({abbreviation.trim() || "…"})</span>
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-line px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-lg border border-line px-3.5 text-[11px] font-medium text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
          >
            Batal
          </button>
          <button
            type="submit"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-4 text-[11px] font-semibold text-white shadow-sm shadow-brand/25 transition-colors hover:bg-brand-strong"
          >
            <Check className="size-3.5" strokeWidth={2.5} />
            {unit ? "Simpan Perubahan" : "Tambah Satuan"}
          </button>
        </div>
      </form>
    </div>
  );
}
