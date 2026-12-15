import { useEffect, useState, type FormEvent } from "react";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { Check, Phone, Truck, X } from "lucide-react";
import type { Supplier } from "../../data/suppliers";
import type { SupplierFormValues } from "../../hooks/useSuppliers";

type SupplierFormModalProps = {
  supplier: Supplier | null;
  existingSuppliers: Supplier[];
  onSave: (values: SupplierFormValues) => void;
  onClose: () => void;
};

type FormErrors = Partial<Record<"name" | "contact" | "notes", string>>;

export default function SupplierFormModal({
  supplier,
  existingSuppliers,
  onSave,
  onClose,
}: SupplierFormModalProps) {
  const [name, setName] = useState(supplier?.name ?? "");
  const [contact, setContact] = useState(supplier?.contact ?? "");
  const [notes, setNotes] = useState(supplier?.notes ?? "");
  const [errors, setErrors] = useState<FormErrors>({});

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

    if (normalizedName === "") {
      nextErrors.name = "Nama supplier wajib diisi.";
    } else if (normalizedName.length > 100) {
      nextErrors.name = "Nama supplier maksimal 100 karakter.";
    } else if (
      existingSuppliers.some(
        (item) => item.id !== supplier?.id && item.name.trim().toLowerCase() === normalizedName,
      )
    ) {
      nextErrors.name = "Nama supplier sudah digunakan.";
    }

    if (contact.trim().length > 40) {
      nextErrors.contact = "Kontak maksimal 40 karakter.";
    }

    if (notes.trim().length > 300) {
      nextErrors.notes = "Catatan maksimal 300 karakter.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    onSave({ name: name.trim(), contact: contact.trim(), notes: notes.trim() });
  };

  const inputClass = (error?: string) =>
    [
      "w-full rounded-lg border bg-surface-muted px-3 text-[12.5px] outline-none transition-colors focus:bg-surface focus:ring-2",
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
        aria-labelledby="supplier-form-title"
        onSubmit={handleSubmit}
        className="w-full max-w-md overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <span className="grid size-10 place-items-center rounded-lg bg-brand-soft text-brand">
              <Truck className="size-5" />
            </span>
            <div>
              <h2 id="supplier-form-title" className="text-[14px] font-semibold leading-tight">
                {supplier ? "Ubah Supplier" : "Tambah Supplier"}
              </h2>
              <p className="text-[11px] text-muted">
                Simpan kontak pemasok untuk memudahkan kulakan.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            aria-label="Tutup form supplier"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="p-4">
          <label htmlFor="supplier-name" className="text-[11px] font-semibold text-muted">
            Nama supplier
          </label>
          <input
            id="supplier-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={100}
            placeholder="Contoh: CV Sumber Pangan"
            className={`mt-1 h-10 ${inputClass(errors.name)}`}
          />
          {errors.name && (
            <p className="mt-1 text-[10.5px] font-medium text-danger">{errors.name}</p>
          )}

          <label htmlFor="supplier-contact" className="mt-3 block text-[11px] font-semibold text-muted">
            Kontak (telepon/WA)
          </label>
          <div className="relative mt-1">
            <Phone className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted" />
            <input
              id="supplier-contact"
              value={contact}
              onChange={(event) => setContact(event.target.value)}
              maxLength={40}
              placeholder="Contoh: 0812-3456-7890"
              className={`h-10 pl-9 ${inputClass(errors.contact)}`}
            />
          </div>
          {errors.contact && (
            <p className="mt-1 text-[10.5px] font-medium text-danger">{errors.contact}</p>
          )}

          <label htmlFor="supplier-notes" className="mt-3 block text-[11px] font-semibold text-muted">
            Catatan
          </label>
          <textarea
            id="supplier-notes"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            maxLength={300}
            rows={3}
            placeholder="Contoh: Sayur, telur, dan sembako harian."
            className={`mt-1 resize-none py-2 ${inputClass(errors.notes)}`}
          />
          {errors.notes && (
            <p className="mt-1 text-[10.5px] font-medium text-danger">{errors.notes}</p>
          )}
          <p className="mt-1 text-right text-[10px] text-muted">{notes.length}/300</p>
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
            {supplier ? "Simpan Perubahan" : "Tambah Supplier"}
          </button>
        </div>
      </form>
    </div>
  );
}
