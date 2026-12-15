import { useMemo, useState } from "react";
import { ArrowRight, ReceiptText, Sparkles } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { saveCart, type CartLine } from "../lib/cart";
import { formatDateTime, formatNumber, formatRupiah, getInitials } from "../lib/format";
import { loadInventoryProducts } from "../lib/inventory-storage";
import {
  loadOpenBills,
  setActiveOpenBill,
  type StoredOpenBill,
} from "../lib/open-bills";

/** Nama bill yang barusan dilanjutkan & jumlah baris yang tidak bisa ikut. */
export const RESUME_NOTICE_KEY = "kasirpro:open-bill:resume-notice";

export default function OpenBillPage() {
  const navigate = useNavigate();
  const [resumeError, setResumeError] = useState<string | null>(null);
  const bills = useMemo(
    () =>
      [...loadOpenBills()].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      ),
    [],
  );

  const totalItems = bills.reduce((total, bill) => total + bill.itemCount, 0);

  const resumeBill = (bill: StoredOpenBill) => {
    // F12: baca stok dari penyimpanan (bukan data statis), agar barang yang
    // sudah habis tidak ikut terjual dua kali.
    const products = loadInventoryProducts();
    let droppedCount = 0;

    const lines = bill.items.flatMap((item): CartLine[] => {
      const product = products.find((candidate) => candidate.id === item.productId);

      if (!product || product.stock <= 0) {
        droppedCount += 1;
        return [];
      }

      return [
        {
          product,
          qty: Math.min(Math.max(item.qty, 1), product.stock),
          ...(item.discount ? { discount: item.discount } : {}),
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
          <h1 className="text-[24px] font-semibold tracking-tight md:text-[28px]">Open Bill</h1>
          <p className="mt-0.5 text-[13px] text-muted md:text-[14px]">
            Tagihan yang belum dibayar — lanjutkan kapan saja tanpa mengetik ulang.
          </p>
        </div>

        <Link
          to="/"
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-line bg-surface px-3.5 text-[13px] font-semibold text-foreground transition-colors hover:border-brand/40 hover:text-brand"
        >
          <Sparkles className="size-4 text-brand" />
          Buat transaksi baru
        </Link>
      </div>

      {bills.length > 0 && (
        <div className="grid grid-cols-3 gap-2.5 sm:max-w-md">
          <div className="rounded-xl border border-line bg-surface px-3.5 py-3 card-shadow">
            <p className="text-[12px] font-medium text-muted">Tagihan tersimpan</p>
            <p className="mt-1 text-[22px] font-semibold leading-none tabular">{formatNumber(bills.length)}</p>
          </div>
          <div className="rounded-xl border border-line bg-surface px-3.5 py-3 card-shadow">
            <p className="text-[12px] font-medium text-muted">Jumlah barang</p>
            <p className="mt-1 text-[22px] font-semibold leading-none tabular">{formatNumber(totalItems)}</p>
          </div>
          <div className="rounded-xl border border-line bg-surface px-3.5 py-3 card-shadow">
            <p className="text-[12px] font-medium text-muted">Status</p>
            <p className="mt-0.5 inline-flex items-center gap-1 text-[12.5px] font-semibold text-warning">
              <span className="size-1.5 rounded-full bg-warning" />
              Belum dibayar
            </p>
          </div>
        </div>
      )}

      {bills.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface px-6 py-14 text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-brand-soft text-brand">
            <ReceiptText className="size-7" />
          </span>
          <h2 className="mt-4 text-[14px] font-medium">Belum ada Open Bill</h2>
          <p className="mx-auto mt-1 max-w-sm text-[12.5px] leading-relaxed text-muted">
            Simpan tagihan dari layar Kasir lewat tombol “Simpan Bill” supaya pesanan yang belum
            dibayar bisa dilanjutkan nanti.
          </p>
          <Link
            to="/"
            className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-brand px-4 text-[13px] font-semibold text-white shadow-lg shadow-brand/25 transition-colors hover:bg-brand-strong"
          >
            Buka Kasir
            <ArrowRight className="size-4" strokeWidth={2.5} />
          </Link>
        </div>
      ) : (
        <section aria-label="Daftar Open Bill">
          <div className="mb-2 flex items-center justify-between px-0.5">
            <h2 className="text-[14.5px] font-semibold">Daftar tagihan</h2>
            <span className="text-[12.5px] text-muted">Terbaru lebih dulu</span>
          </div>

          <ul className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {bills.map((bill) => {
              const displayName = bill.customerName.trim() || "Tanpa nama";

              return (
                <li
                  key={bill.id}
                  className="rounded-2xl border border-line bg-surface p-4 card-shadow transition-colors hover:border-brand/30"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      {bill.customerName.trim() ? (
                        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-soft text-[12.5px] font-semibold text-brand">
                          {getInitials(displayName)}
                        </span>
                      ) : (
                        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-surface-muted text-muted">
                          <ReceiptText className="size-5" />
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-medium">{displayName}</p>
                        <p className="truncate text-[12px] text-muted">
                          {formatDateTime(bill.createdAt)}
                        </p>
                      </div>
                    </div>

                    <span className="shrink-0 rounded-full border border-line bg-surface-muted px-2 py-0.5 text-[12px] font-semibold text-muted">
                      {formatNumber(bill.itemCount)} item
                    </span>
                  </div>

                  <div className="mt-3 flex items-end justify-between gap-2 border-t border-dashed border-line pt-2.5">
                    <div>
                      <p className="text-[12px] font-medium text-muted">Total tagihan</p>
                      <p className="text-base font-semibold text-brand tabular">
                        {formatRupiah(bill.total)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => resumeBill(bill)}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-3.5 text-[13px] font-semibold text-white shadow-sm shadow-brand/25 transition-colors hover:bg-brand-strong"
                    >
                      Lanjutkan
                      <ArrowRight className="size-3.5" strokeWidth={2.5} />
                    </button>
                  </div>

                  {resumeError === bill.id && (
                    <p className="mt-2 text-[12px] font-medium text-danger">
                      Produk pada tagihan ini sudah tidak tersedia.
                    </p>
                  )}
                </li>
              );
            })}
          </ul>

          <p className="mt-3 text-center text-[12px] text-muted">
            Tagihan tersimpan di perangkat ini dan tetap bisa dibuka saat offline.
          </p>
        </section>
      )}
    </div>
  );
}
