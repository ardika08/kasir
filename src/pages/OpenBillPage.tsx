import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Plus } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import SyncStatusBadge from "../components/transactions/SyncStatusBadge";
import { normalizeQty, saveCart, type CartLine } from "../lib/cart";
import { formatDateTime, formatNumber, formatRupiah } from "../lib/format";
import { loadInventoryProducts, subscribeInventoryProducts } from "../lib/inventory-storage";
import { modifiersInlineLabel } from "../lib/modifiers";
import {
  loadOpenBills,
  setActiveOpenBill,
  subscribeOpenBills,
  type StoredOpenBill,
} from "../lib/open-bills";
import { translateSyncError } from "../lib/sync-errors";

/** Nama bill yang barusan dilanjutkan & jumlah baris yang tidak bisa ikut. */
export const RESUME_NOTICE_KEY = "kasirpro:open-bill:resume-notice";

function sortedOpenBills(): StoredOpenBill[] {
  return [...loadOpenBills()].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
  );
}

export default function OpenBillPage() {
  const navigate = useNavigate();
  const [resumeError, setResumeError] = useState<string | null>(null);
  const [bills, setBills] = useState<StoredOpenBill[]>(() => sortedOpenBills());

  useEffect(
    () =>
      subscribeOpenBills(() => {
        setBills(sortedOpenBills());
      }),
    [],
  );

  const totalItems = bills.reduce((total, bill) => total + bill.itemCount, 0);

  // Nama produk untuk ringkasan isi bill (termasuk topping per baris).
  const [inventoryVersion, setInventoryVersion] = useState(0);
  useEffect(() => subscribeInventoryProducts(() => setInventoryVersion((v) => v + 1)), []);
  const productNames = useMemo(
    () => new Map(loadInventoryProducts().map((product) => [product.id, product.name])),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [inventoryVersion],
  );
  const billSummary = (bill: StoredOpenBill) =>
    bill.items
      .map((item) => {
        const name = productNames.get(item.productId) ?? "Produk";
        const toppings = modifiersInlineLabel(item.modifiers);
        return `${name} ×${formatNumber(item.qty, 2)}${toppings ? ` (${toppings})` : ""}`;
      })
      .join(" · ");

  const resumeBill = (bill: StoredOpenBill) => {
    // F12: baca stok dari penyimpanan (bukan data statis), agar barang yang
    // sudah habis tidak ikut terjual dua kali.
    const products = loadInventoryProducts();
    let droppedCount = 0;
    // Stok dicek terhadap total qty produk yang sama di semua baris (beda topping).
    const used = new Map<string, number>();

    const lines = bill.items.flatMap((item): CartLine[] => {
      const product = products.find((candidate) => candidate.id === item.productId);

      if (!product || product.stock <= 0) {
        droppedCount += 1;
        return [];
      }

      const remaining = product.stock - (used.get(product.id) ?? 0);
      const qty = normalizeQty(Math.min(item.qty, remaining), product.unit);
      if (qty <= 0) {
        droppedCount += 1;
        return [];
      }
      used.set(product.id, (used.get(product.id) ?? 0) + qty);

      return [
        {
          // Harga dasar snapshot bill (bukan harga katalog terkini) agar total
          // lokal sama dengan server; bill lama tanpa harga memakai harga produk.
          ...(item.price !== undefined && Number.isFinite(item.price)
            ? { product: { ...product, price: item.price }, priceLocked: true }
            : { product }),
          qty,
          ...(item.discount ? { discount: item.discount } : {}),
          // Snapshot topping dipertahankan utuh walau opsinya sudah diubah/habis.
          ...(item.modifiers && item.modifiers.length > 0 ? { modifiers: item.modifiers } : {}),
        },
      ];
    });

    if (lines.length === 0) {
      setResumeError(bill.id);
      return;
    }

    if (droppedCount > 0) {
      sessionStorage.setItem(RESUME_NOTICE_KEY, String(droppedCount));
    }

    saveCart(lines, bill.orderDiscount);
    setActiveOpenBill(bill.id);
    navigate("/");
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight">Open Bill</h1>
          <p className="mt-1 max-w-md text-[13px] leading-relaxed text-muted">
            Tagihan yang belum dibayar — lanjutkan kapan saja tanpa mengetik ulang.
          </p>
        </div>

        {bills.length > 0 && (
          <Link
            to="/"
            className="inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[15px] font-bold text-on-brand transition-colors hover:bg-brand-strong"
          >
            <Plus className="size-[18px]" strokeWidth={2.4} aria-hidden />
            Transaksi Baru
          </Link>
        )}
      </div>

      {bills.length > 0 && (
        <section
          aria-label="Ringkasan open bill"
          className="grid grid-cols-3 border border-line bg-surface"
        >
          <div className="min-w-0 border-r border-line px-4 py-3.5">
            <p className="text-[12px] font-bold text-muted">Tagihan tersimpan</p>
            <p className="mt-1 truncate text-[22px] font-bold leading-tight tabular">
              {formatNumber(bills.length)}
            </p>
          </div>
          <div className="min-w-0 border-r border-line px-4 py-3.5">
            <p className="text-[12px] font-bold text-muted">Jumlah barang</p>
            <p className="mt-1 truncate text-[22px] font-bold leading-tight tabular">
              {formatNumber(totalItems)}
            </p>
          </div>
          <div className="min-w-0 px-4 py-3.5">
            <p className="text-[12px] font-bold text-muted">Status</p>
            <p className="mt-1 text-[16px] font-bold leading-tight text-warning sm:text-[22px]">
              Belum dibayar
            </p>
          </div>
        </section>
      )}

      {bills.length === 0 ? (
        <div className="border border-line bg-surface px-6 py-16 text-center">
          <p className="text-[16px] font-semibold">Belum ada Open Bill</p>
          <p className="mx-auto mt-1 max-w-sm text-[14px] leading-relaxed text-muted">
            Simpan tagihan dari layar Kasir lewat tombol “Simpan Open Bill” supaya
            pesanan yang belum dibayar bisa dilanjutkan nanti.
          </p>
          <Link
            to="/"
            className="mt-5 inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[15px] font-bold text-on-brand transition-colors hover:bg-brand-strong"
          >
            <Plus className="size-[18px]" strokeWidth={2.4} aria-hidden />
            Buka Kasir
          </Link>
        </div>
      ) : (
        <section aria-label="Daftar Open Bill" className="border border-line bg-surface">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
            <div>
              <h2 className="text-[16px] font-bold leading-tight">Daftar tagihan</h2>
              <p className="mt-0.5 text-[13px] text-muted">
                {formatNumber(bills.length)} tagihan belum dibayar
              </p>
            </div>
            <span className="text-[13px] font-medium text-muted">Terbaru lebih dulu</span>
          </div>

          <ul className="divide-y divide-line">
            {bills.map((bill) => {
              const displayName = bill.customerName.trim() || "Tanpa nama";

              return (
                <li key={bill.id} className="flex min-h-[44px] items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold">{displayName}</p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <p className="text-[13px] text-muted">
                        {formatNumber(bill.itemCount)} barang · {formatDateTime(bill.createdAt)}
                      </p>
                      {bill.syncState && bill.syncState !== "synced" && (
                        <SyncStatusBadge state={bill.syncState} />
                      )}
                    </div>
                    {bill.items.length > 0 && (
                      <p className="mt-0.5 line-clamp-2 text-[13px] leading-snug text-foreground/85">
                        {billSummary(bill)}
                      </p>
                    )}
                    {bill.syncState === "failed" && bill.syncError && (
                      <p className="mt-0.5 text-[13px] font-semibold text-danger">
                        {translateSyncError(bill.syncError, "Open Bill")}
                      </p>
                    )}
                    {resumeError === bill.id && (
                      <p className="mt-0.5 text-[13px] font-semibold text-danger">
                        Produk pada tagihan ini sudah tidak tersedia.
                      </p>
                    )}
                  </div>

                  <span className="shrink-0 text-right text-[16px] font-bold tabular">
                    {formatRupiah(bill.total)}
                  </span>

                  <button
                    type="button"
                    onClick={() => resumeBill(bill)}
                    className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-[6px] bg-brand px-3.5 text-[15px] font-bold text-on-brand transition-colors hover:bg-brand-strong"
                  >
                    Lanjutkan
                    <ArrowRight className="size-[18px]" strokeWidth={2.4} aria-hidden />
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2.5 text-[13px] text-muted">
            <span>Menampilkan {formatNumber(bills.length)} tagihan</span>
            <span>Tagihan tersimpan &amp; tersinkron otomatis</span>
          </div>
        </section>
      )}
    </div>
  );
}
