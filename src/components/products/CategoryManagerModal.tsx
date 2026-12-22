import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowDown, ArrowUp, Check, Pencil, Plus, Tags, Trash2, WifiOff, X } from "lucide-react";
import { CATEGORY_NAME_MAX, normalizeCategoryName, type CategoryOption } from "../../data/categories";
import type { InventoryProduct } from "../../data/inventory";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { isCategoryServerReady } from "../../lib/category-storage";
import { formatNumber } from "../../lib/format";
import { useOnlineStatus } from "../../lib/hooks";
import ConfirmDialog from "../ui/ConfirmDialog";

type CategoryManagerModalProps = {
  categories: CategoryOption[];
  products: InventoryProduct[];
  onSave: (name: string, categoryId?: string) => void;
  onMove: (categoryId: string, direction: "up" | "down") => void;
  onDelete: (categoryId: string) => void;
  onClose: () => void;
};

function validateName(
  value: string,
  categories: CategoryOption[],
  ignoreId?: string,
): string | null {
  const name = value.trim();
  if (name === "") return "Nama kategori wajib diisi.";
  if (name.length > CATEGORY_NAME_MAX) return `Nama kategori maksimal ${CATEGORY_NAME_MAX} karakter.`;
  const normalized = normalizeCategoryName(name);
  if (
    categories.some(
      (category) => category.id !== ignoreId && normalizeCategoryName(category.name) === normalized,
    )
  ) {
    return "Nama kategori sudah digunakan.";
  }
  return null;
}

export default function CategoryManagerModal({
  categories,
  products,
  onSave,
  onMove,
  onDelete,
  onClose,
}: CategoryManagerModalProps) {
  const online = useOnlineStatus();
  const serverReady = isCategoryServerReady();
  const dialogRef = useFocusTrap<HTMLDivElement>();
  const newNameRef = useRef<HTMLInputElement>(null);
  const editRef = useRef<HTMLInputElement>(null);
  const [newName, setNewName] = useState("");
  const [newError, setNewError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CategoryOption | null>(null);
  const [status, setStatus] = useState("");

  // Escape menutup lapisan teratas saja: konfirmasi hapus, lalu mode ganti nama, baru dialog.
  const layerRef = useRef({ editing: false, confirming: false });
  layerRef.current = { editing: editingId !== null, confirming: deleteTarget !== null };

  useEffect(() => {
    window.setTimeout(() => newNameRef.current?.focus(), 0);
  }, []);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (layerRef.current.confirming) return;
      if (layerRef.current.editing) {
        setEditingId(null);
        setEditError(null);
        return;
      }
      onClose();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  useEffect(() => {
    if (editingId) editRef.current?.select();
  }, [editingId]);

  const usage = (categoryId: string) =>
    products.filter((product) => product.categoryId === categoryId).length;

  const handleAdd = (event: FormEvent) => {
    event.preventDefault();
    const error = validateName(newName, categories);
    setNewError(error);
    if (error) {
      newNameRef.current?.focus();
      return;
    }
    const name = newName.trim();
    onSave(name);
    setNewName("");
    setStatus(`Kategori ${name} ditambahkan.`);
  };

  const startEdit = (category: CategoryOption) => {
    setEditingId(category.id);
    setEditName(category.name);
    setEditError(null);
  };

  const handleRename = (event: FormEvent) => {
    event.preventDefault();
    if (!editingId) return;
    const current = categories.find((category) => category.id === editingId);
    const error = validateName(editName, categories, editingId);
    setEditError(error);
    if (error) return;
    const name = editName.trim();
    if (current && current.name !== name) {
      onSave(name, editingId);
      setStatus(`Nama kategori diganti menjadi ${name}.`);
    }
    setEditingId(null);
  };

  const handleMove = (category: CategoryOption, direction: "up" | "down", index: number) => {
    onMove(category.id, direction);
    setStatus(`${category.name} dipindah ke urutan ${direction === "up" ? index : index + 2}.`);
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    onDelete(deleteTarget.id);
    setStatus(`Kategori ${deleteTarget.name} dihapus.`);
    setDeleteTarget(null);
  };

  const deleteCount = deleteTarget ? usage(deleteTarget.id) : 0;
  const iconButton =
    "grid size-11 shrink-0 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-muted";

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
          aria-labelledby="category-manager-title"
          aria-describedby="category-manager-desc"
          className="flex max-h-[calc(100dvh-2rem)] w-full max-w-md flex-col overflow-hidden rounded-[8px] border border-line bg-surface"
        >
          <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3.5">
            <div className="min-w-0">
              <h2 id="category-manager-title" className="text-[18px] font-bold leading-tight">
                Kategori Produk
              </h2>
              <p id="category-manager-desc" className="mt-0.5 text-[13px] text-muted">
                Urutan di sini menjadi urutan tab di layar Kasir.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="grid size-11 shrink-0 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
              aria-label="Tutup kelola kategori"
            >
              <X className="size-5" />
            </button>
          </div>

          <form onSubmit={handleAdd} noValidate className="border-b border-line px-4 py-3.5">
            <label htmlFor="category-new-name" className="block text-[13px] font-semibold">
              Kategori baru
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                ref={newNameRef}
                id="category-new-name"
                value={newName}
                onChange={(event) => {
                  setNewName(event.target.value);
                  if (newError) setNewError(null);
                }}
                maxLength={CATEGORY_NAME_MAX}
                placeholder="Contoh: Rokok"
                autoComplete="off"
                aria-invalid={newError ? true : undefined}
                aria-describedby={newError ? "category-new-error" : undefined}
                className={[
                  "h-11 min-w-0 flex-1 rounded-[6px] border bg-surface px-3 text-[15px] outline-none transition-colors placeholder:text-muted focus:border-brand focus-visible:outline-none",
                  newError ? "border-danger" : "border-line",
                ].join(" ")}
              />
              <button
                type="submit"
                className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[15px] font-semibold text-on-brand transition-colors hover:bg-brand-strong"
              >
                <Plus className="size-4" strokeWidth={2.2} aria-hidden />
                Tambah
              </button>
            </div>
            {newError && (
              <p id="category-new-error" className="mt-1.5 text-[13px] font-medium text-danger">
                {newError}
              </p>
            )}
          </form>

          <div className="min-h-0 flex-1 overflow-y-auto">
            {categories.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <Tags className="mx-auto size-6 text-muted" aria-hidden />
                <p className="mt-3 text-[16px] font-semibold">Belum ada kategori</p>
                <p className="mx-auto mt-1 max-w-xs text-[14px] leading-relaxed text-muted">
                  Kategori muncul sebagai tab di layar Kasir agar produk lebih cepat ditemukan.
                  Tambahkan kategori pertama di atas.
                </p>
              </div>
            ) : (
              <ol aria-label="Daftar kategori" className="divide-y divide-line">
                {categories.map((category, index) => {
                  const count = usage(category.id);
                  const editing = editingId === category.id;

                  return (
                    <li key={category.id} className="px-4 py-2">
                      {editing ? (
                        <form onSubmit={handleRename} noValidate className="py-1">
                          <label htmlFor={`category-edit-${category.id}`} className="sr-only">
                            Nama baru untuk {category.name}
                          </label>
                          <div className="flex gap-2">
                            <input
                              ref={editRef}
                              id={`category-edit-${category.id}`}
                              value={editName}
                              onChange={(event) => {
                                setEditName(event.target.value);
                                if (editError) setEditError(null);
                              }}
                              maxLength={CATEGORY_NAME_MAX}
                              autoComplete="off"
                              aria-invalid={editError ? true : undefined}
                              aria-describedby={editError ? "category-edit-error" : undefined}
                              className={[
                                "h-11 min-w-0 flex-1 rounded-[6px] border bg-surface px-3 text-[15px] outline-none transition-colors focus:border-brand focus-visible:outline-none",
                                editError ? "border-danger" : "border-line",
                              ].join(" ")}
                            />
                            <button
                              type="submit"
                              className="grid size-11 shrink-0 place-items-center rounded-[6px] bg-brand text-on-brand transition-colors hover:bg-brand-strong"
                              aria-label={`Simpan nama ${category.name}`}
                            >
                              <Check className="size-4" strokeWidth={2.5} />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(null);
                                setEditError(null);
                              }}
                              className="grid size-11 shrink-0 place-items-center rounded-[6px] border border-line text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
                              aria-label="Batal ganti nama"
                            >
                              <X className="size-4" />
                            </button>
                          </div>
                          {editError && (
                            <p id="category-edit-error" className="mt-1.5 text-[13px] font-medium text-danger">
                              {editError}
                            </p>
                          )}
                        </form>
                      ) : (
                        <div className="flex items-center gap-1">
                          <div className="min-w-0 flex-1 pr-1">
                            <p className="truncate text-[15px] font-semibold">{category.name}</p>
                            <p className="text-[13px] text-muted tabular">
                              {count === 0 ? "Belum ada produk" : `${formatNumber(count)} produk`}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleMove(category, "up", index)}
                            disabled={index === 0}
                            className={iconButton}
                            aria-label={`Naikkan ${category.name}`}
                          >
                            <ArrowUp className="size-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMove(category, "down", index)}
                            disabled={index === categories.length - 1}
                            className={iconButton}
                            aria-label={`Turunkan ${category.name}`}
                          >
                            <ArrowDown className="size-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => startEdit(category)}
                            className={iconButton}
                            aria-label={`Ganti nama ${category.name}`}
                          >
                            <Pencil className="size-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(category)}
                            className="grid size-11 shrink-0 place-items-center rounded-[6px] text-muted transition-colors hover:bg-danger-soft hover:text-danger"
                            aria-label={`Hapus ${category.name}`}
                          >
                            <Trash2 className="size-4" />
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </div>

          <div className="border-t border-line px-4 py-3 text-[13px] leading-relaxed text-muted">
            {!online ? (
              <p className="flex items-start gap-1.5 text-warning">
                <WifiOff className="mt-0.5 size-4 shrink-0" aria-hidden />
                Offline: perubahan disimpan di perangkat dan dikirim otomatis saat online.
              </p>
            ) : !serverReady ? (
              <p className="text-warning">
                Server belum siap menyimpan kategori. Perubahan menunggu di perangkat sampai server
                diperbarui.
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
          title={`Hapus kategori ${deleteTarget.name}?`}
          message={
            deleteCount > 0
              ? `${formatNumber(deleteCount)} produk di kategori ini akan menjadi tanpa kategori. Produknya tidak ikut terhapus.`
              : "Kategori ini belum dipakai produk mana pun."
          }
          confirmLabel="Hapus kategori"
          onConfirm={confirmDelete}
          onClose={() => setDeleteTarget(null)}
        />
      )}
    </>
  );
}
