/**
 * Terjemahkan pesan error sinkron menjadi bahasa Indonesia sederhana yang
 * bisa dipahami pemilik toko. Pesan validasi backend yang sudah Indonesia
 * dirapikan; pesan teknis berbahasa Inggris dipetakan ke penyebab umum.
 */
export function translateSyncError(
  raw: string | undefined | null,
  subject: "transaksi" | "Open Bill" = "transaksi",
): string {
  const message = (raw ?? "").trim();

  if (!message) {
    return subject === "Open Bill"
      ? "Open Bill ditolak server. Periksa kembali data Open Bill."
      : "Transaksi ditolak server. Periksa kembali data transaksi.";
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
    return subject === "Open Bill"
      ? "Data Open Bill belum lengkap atau formatnya tidak sesuai."
      : "Data transaksi belum lengkap atau formatnya tidak sesuai.";
  }

  if (normalized.includes("tidak boleh") || normalized.includes("not valid") || normalized.includes("invalid")) {
    return subject === "Open Bill"
      ? "Data Open Bill ditolak server. Periksa kembali isi Open Bill."
      : "Data transaksi ditolak server. Periksa kembali isi transaksi.";
  }

  // Pesan dari backend sudah berbahasa Indonesia dan cukup jelas.
  return message.length > 160 ? `${message.slice(0, 157)}...` : message;
}
