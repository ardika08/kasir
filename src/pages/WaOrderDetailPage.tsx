import { useEffect, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  MessageCircle,
  Package,
  ShoppingCart,
  StickyNote,
} from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import OrderStatusBadge from "../components/wa-order/OrderStatusBadge";
import Toast from "../components/ui/Toast";
import { mockProducts } from "../data/mock";
import { useCatalogOrders } from "../hooks/useCatalogOrders";
import { loadCartState, saveCart } from "../lib/cart";
import { updateCatalogOrderStatus } from "../lib/catalog-orders";
import { formatDateTime, formatNumber, formatRupiah, getInitials } from "../lib/format";

function toWhatsAppNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "");

  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  if (digits.startsWith("62")) return digits;
  return digits;
}

export default function WaOrderDetailPage() {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const { orders, setOrders } = useCatalogOrders();
  const [toast, setToast] = useState<string | null>(null);

  const order = orders.find((item) => item.id === orderId);

  useEffect(() => {
    if (!toast) return;

    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  if (!order) {
    return (
      <div className="flex flex-col gap-4">
        <Link
          to="/wa-order"
          className="inline-flex w-fit items-center gap-1.5 text-[14px] font-medium text-muted transition-colors hover:text-brand"
        >
          <ArrowLeft className="size-4" />
          Pesanan Masuk
        </Link>

        <div className="border border-line bg-surface px-6 py-16 text-center">
          <Package className="mx-auto size-6 text-muted" aria-hidden />
          <p className="mt-3 text-[16px] font-semibold">Pesanan tidak ditemukan</p>
          <p className="mx-auto mt-1 max-w-sm text-[14px] leading-relaxed text-muted">
            Pesanan ini mungkin sudah dihapus atau tautannya tidak valid.
          </p>
          <Link
            to="/wa-order"
            className="mt-5 inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[15px] font-semibold text-on-brand transition-colors hover:bg-brand-strong"
          >
            <ArrowLeft className="size-4" aria-hidden />
            Kembali ke Pesanan
          </Link>
        </div>
      </div>
    );
  }

  const itemCount = order.items.reduce((total, item) => total + item.qty, 0);
  const isCompleted = order.status === "completed";
  const waNumber = toWhatsAppNumber(order.buyerPhone);

  const processOrder = () => {
    if (isCompleted) return;

    const productMap = new Map(mockProducts.map((product) => [product.id, product]));
    const existing = loadCartState(mockProducts);
    const merged = new Map(
      existing.lines.map((line) => [line.product.id, { ...line }]),
    );
    let addedQuantity = 0;

    order.items.forEach((item) => {
      const product = productMap.get(item.productId);
      if (!product || product.stock <= 0) return;

      const previousQty = merged.get(product.id)?.qty ?? 0;
      const qty = Math.min(previousQty + item.qty, product.stock);
      if (qty <= 0) return;

      merged.set(product.id, { product, qty });
      addedQuantity += qty;
    });

    if (addedQuantity === 0) {
      setToast("Produk pesanan tidak tersedia di kasir.");
      return;
    }

    saveCart([...merged.values()], existing.orderDiscount);
    setOrders(updateCatalogOrderStatus(order.id, "completed"));
    navigate("/");
  };

  return (
    <div className="flex flex-col gap-4">
      <Link
        to="/wa-order"
        className="inline-flex w-fit items-center gap-1.5 text-[14px] font-medium text-muted transition-colors hover:text-brand"
      >
        <ArrowLeft className="size-4" />
        Pesanan Masuk
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[22px] font-bold leading-tight tracking-tight">
              Detail Pesanan
            </h1>
            <OrderStatusBadge status={order.status} />
          </div>
          <p className="mt-1 text-[13px] text-muted">
            <span className="font-semibold text-foreground">{order.buyerName}</span>
            <span className="mx-1.5 text-line">·</span>
            Diterima {formatDateTime(order.createdAt)}
          </p>
        </div>

        <Link
          to="/wa-order"
          className="inline-flex h-11 items-center gap-1.5 rounded-[6px] border border-line px-4 text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Kembali
        </Link>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <section aria-label="Rincian pesanan" className="border border-line bg-surface">
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
              <div>
                <h2 className="text-[16px] font-bold leading-tight">Rincian Pesanan</h2>
                <p className="mt-0.5 text-[13px] text-muted">
                  {formatNumber(itemCount)} item · {order.items.length} produk
                </p>
              </div>
              <Package className="size-5 text-brand" aria-hidden />
            </div>

            <ul className="divide-y divide-line">
              {order.items.map((item) => (
                <li
                  key={`${order.id}-${item.productId}`}
                  className="flex items-start justify-between gap-3 px-4 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-[15px] font-semibold leading-snug">{item.name}</p>
                    <p className="mt-0.5 text-[13px] text-muted tabular">
                      {item.qty} {item.unit} × {formatRupiah(item.unitPrice)}
                    </p>
                  </div>
                  <p className="shrink-0 text-[15px] font-bold tabular">
                    {formatRupiah(item.subtotal)}
                  </p>
                </li>
              ))}
            </ul>

            <div className="flex items-end justify-between gap-3 border-t border-line px-4 pt-2 pb-6">
              <span className="pb-2 text-[16px] font-semibold">Total Pesanan</span>
              <span className="garis-dua text-[22px] font-bold leading-none tabular">
                {formatRupiah(order.total)}
              </span>
            </div>
          </section>

          <section aria-label="Catatan pesanan" className="border border-line bg-surface px-4 py-3">
            <h2 className="flex items-center gap-1.5 text-[13px] font-semibold">
              <StickyNote className="size-4 text-muted" aria-hidden />
              Catatan Pembeli
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-foreground">
              {order.notes || "Tidak ada catatan untuk pesanan ini."}
            </p>
          </section>
        </div>

        <div className="flex flex-col gap-4">
          <section aria-label="Data pembeli" className="border border-line bg-surface px-4 py-3">
            <h2 className="text-[13px] font-semibold">Data Pembeli</h2>
            <div className="mt-3 flex items-center gap-2.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-[6px] bg-brand-soft text-[13px] font-bold text-brand">
                {getInitials(order.buyerName)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[15px] font-semibold">{order.buyerName}</p>
                <p className="text-[13px] tabular text-muted">{order.buyerPhone}</p>
              </div>
            </div>

            <a
              href={`https://wa.me/${waNumber}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-[6px] border border-line bg-surface text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
            >
              <MessageCircle className="size-4" aria-hidden />
              Hubungi Pembeli
            </a>
          </section>

          <section aria-label="Aksi pesanan" className="border border-line bg-surface px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <span className="text-[13px] text-muted">Total dibayar</span>
              <span className="text-[18px] font-bold leading-tight tabular">
                {formatRupiah(order.total)}
              </span>
            </div>

            {isCompleted ? (
              <div className="mt-4 flex h-11 items-center justify-center gap-1.5 rounded-[6px] border border-success/30 bg-success-soft text-[14px] font-semibold text-success">
                <CheckCircle2 className="size-4" aria-hidden />
                Pesanan sudah diproses
              </div>
            ) : (
              <button
                type="button"
                onClick={processOrder}
                className="mt-4 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-[6px] bg-brand px-4 text-[15px] font-semibold text-on-brand transition-colors hover:bg-brand-strong"
              >
                <ShoppingCart className="size-4" aria-hidden />
                Proses ke Kasir
              </button>
            )}

            <p className="mt-2 text-center text-[13px] leading-relaxed text-muted">
              {isCompleted
                ? "Item pesanan sudah dimasukkan ke keranjang kasir."
                : "Item pesanan masuk ke keranjang kasir dan pesanan ditandai selesai."}
            </p>
          </section>
        </div>
      </div>

      {toast && <Toast message={toast} />}
    </div>
  );
}
