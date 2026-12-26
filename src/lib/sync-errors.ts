/**
 * Terjemahkan pesan error sinkron menjadi bahasa Indonesia sederhana yang
 * bisa dipahami pemilik toko. Pesan validasi backend yang sudah Indonesia
 * dirapikan; pesan teknis berbahasa Inggris dipetakan ke penyebab umum.
 */
import type { SyncQueueItem, SyncQueueItemType } from "./sync-queue";

export type SyncErrorSubject =
  | "transaksi"
  | "Open Bill"
  | "produk"
  | "kategori"
  | "satuan"
  | "supplier"
  | "stok"
  | "grup pilihan";

const SUBJECT_BY_TYPE: Record<SyncQueueItemType, SyncErrorSubject> = {
  transaction: "transaksi",
  open_bill_upsert: "Open Bill",
  open_bill_delete: "Open Bill",
  category_upsert: "kategori",
  category_delete: "kategori",
  unit_upsert: "satuan",
  unit_delete: "satuan",
  supplier_upsert: "supplier",
  supplier_delete: "supplier",
  product_upsert: "produk",
  product_delete: "produk",
  stock_movement: "stok",
  modifier_group_upsert: "grup pilihan",
  modifier_group_delete: "grup pilihan",
};

const LABEL_BY_SUBJECT: Record<SyncErrorSubject, string> = {
  transaksi: "Transaksi",
  "Open Bill": "Open Bill",
  produk: "Produk",
  kategori: "Kategori",
  satuan: "Satuan",
  supplier: "Supplier",
  stok: "Stok",
  "grup pilihan": "Grup Topping",
};

const SUBJECT_ORDER: SyncErrorSubject[] = [
  "transaksi",
  "Open Bill",
  "produk",
  "kategori",
  "satuan",
  "supplier",
  "stok",
  "grup pilihan",
];

export function syncSubjectForItemType(type: SyncQueueItemType): SyncErrorSubject {
  return SUBJECT_BY_TYPE[type] ?? "transaksi";
}

export function syncDataTypeLabel(type: SyncQueueItemType): string {
  return LABEL_BY_SUBJECT[syncSubjectForItemType(type)];
}

/** Label jenis data yang gagal, unik dan berurutan (mis. "Produk & Satuan"). */
export function syncFailureLabels(items: SyncQueueItem[]): string[] {
  const subjects = new Set<SyncErrorSubject>();
  for (const item of items) {
    subjects.add(syncSubjectForItemType(item.type));
  }
  return SUBJECT_ORDER.filter((subject) => subjects.has(subject)).map(
    (subject) => LABEL_BY_SUBJECT[subject],
  );
}

const SUBJECT_FALLBACK: Record<SyncErrorSubject, string> = {
  transaksi: "Transaksi ditolak server. Periksa kembali data transaksi.",
  "Open Bill": "Open Bill ditolak server. Periksa kembali data Open Bill.",
  produk: "Produk ditolak server. Periksa kembali data produk.",
  kategori: "Kategori ditolak server. Periksa kembali nama kategori.",
  satuan: "Satuan ditolak server. Periksa kembali data satuan.",
  supplier: "Supplier ditolak server. Periksa kembali data supplier.",
  stok: "Pergerakan stok ditolak server. Periksa kembali jumlah stok.",
  "grup pilihan": "Grup topping ditolak server. Periksa kembali nama grup dan opsinya.",
};

const SUBJECT_INVALID_FALLBACK: Record<SyncErrorSubject, string> = {
  transaksi: "Data transaksi ditolak server. Periksa kembali isi transaksi.",
  "Open Bill": "Data Open Bill ditolak server. Periksa kembali isi Open Bill.",
  produk: "Data produk ditolak server. Periksa kembali isi produk.",
  kategori: "Data kategori ditolak server. Periksa kembali nama kategori.",
  satuan: "Data satuan ditolak server. Periksa kembali nama dan singkatannya.",
  supplier: "Data supplier ditolak server. Periksa kembali data supplier.",
  stok: "Pergerakan stok ditolak server. Periksa kembali jumlah stok.",
  "grup pilihan": "Data grup topping ditolak server. Periksa kembali nama grup dan opsinya.",
};

const SUBJECT_INCOMPLETE_FALLBACK: Record<SyncErrorSubject, string> = {
  transaksi: "Data transaksi belum lengkap atau formatnya tidak sesuai.",
  "Open Bill": "Data Open Bill belum lengkap atau formatnya tidak sesuai.",
  produk: "Data produk belum lengkap atau formatnya tidak sesuai.",
  kategori: "Data kategori belum lengkap atau formatnya tidak sesuai.",
  satuan: "Data satuan belum lengkap atau formatnya tidak sesuai.",
  supplier: "Data supplier belum lengkap atau formatnya tidak sesuai.",
  stok: "Data pergerakan stok belum lengkap atau formatnya tidak sesuai.",
  "grup pilihan": "Data grup topping belum lengkap atau formatnya tidak sesuai.",
};

export function translateSyncError(
  raw: string | undefined | null,
  subject: SyncErrorSubject = "transaksi",
): string {
  const message = (raw ?? "").trim();

  if (!message) {
    return SUBJECT_FALLBACK[subject];
  }

  const normalized = message.toLowerCase();

  if (
    normalized.includes("pecahan") ||
    normalized.includes("harus bilangan bulat") ||
    normalized.includes("must be an integer") ||
    normalized.includes("integer")
  ) {
    return "Jumlah barang pecahan tidak didukung produk bersatuan bulat. Periksa kembali jumlahnya.";
  }

  if (
    normalized.includes("stok") &&
    (normalized.includes("tidak mencukupi") || normalized.includes("kurang") || normalized.includes("insufficient"))
  ) {
    return "Stok produk di toko tidak mencukupi. Perbarui stok lalu kirim ulang.";
  }

  if (normalized.includes("produk") && normalized.includes("tidak ditemukan")) {
    return subject === "Open Bill"
      ? "Produk sudah tidak tersedia di toko. Hapus Open Bill ini bila memang tidak dipakai."
      : "Produk sudah tidak tersedia di toko. Hapus transaksi ini bila memang tidak dipakai.";
  }

  if (normalized.includes("product") && (normalized.includes("not found") || normalized.includes("does not exist"))) {
    return "Produk sudah tidak tersedia di toko.";
  }

  if (
    normalized.includes("maksimal 3 angka") ||
    normalized.includes("minimal 0,001") ||
    normalized.includes("harus berupa angka") ||
    normalized.includes("must be a number") ||
    normalized.includes("numeric")
  ) {
    return "Jumlah barang tidak valid. Gunakan angka lebih dari 0 dengan maksimal 3 angka desimal.";
  }

  if (
    normalized.includes("diskon") ||
    normalized.includes("discount")
  ) {
    return subject === "Open Bill"
      ? "Diskon tidak valid untuk Open Bill ini."
      : "Diskon tidak valid untuk transaksi ini.";
  }

  if (
    normalized.includes("pembayaran") ||
    normalized.includes("payment")
  ) {
    return "Nominal pembayaran tidak sesuai dengan total transaksi.";
  }

  if (
    normalized.includes("wajib") ||
    normalized.includes("is required") ||
    normalized.includes("required") ||
    normalized.includes("the given data was invalid")
  ) {
    return SUBJECT_INCOMPLETE_FALLBACK[subject];
  }

  if (normalized.includes("tidak boleh") || normalized.includes("not valid") || normalized.includes("invalid")) {
    return SUBJECT_INVALID_FALLBACK[subject];
  }

  // Supplier/satuan masih dipakai produk: pesan backend sudah jelas, pertahankan.
  if (normalized.includes("masih dipakai")) {
    return message.length > 160 ? `${message.slice(0, 157)}...` : message;
  }

  // Pesan dari backend sudah berbahasa Indonesia dan cukup jelas.
  return message.length > 160 ? `${message.slice(0, 157)}...` : message;
}
