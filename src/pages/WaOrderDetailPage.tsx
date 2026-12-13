import { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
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
          className="inline-flex w-fit items-center gap-1.5 text-[12px] font-medium text-muted transition-colors hover:text-brand"
        >
          <ArrowLeft className="size-3.5" />
          Pesanan Masuk
        </Link>

        <div className="rounded-2xl border border-line bg-surface px-6 py-16 text-center card-shadow">
          <span className="mx-auto grid size-12 place-items-center rounded-xl bg-surface-muted text-muted">
            <Package className="size-6" />
          </span>
          <p className="mt-3 text-[13px] font-medium">Pesanan tidak ditemukan</p>
          <p className="mx-auto mt-1 max-w-sm text-[11.5px] leading-relaxed text-muted">
            Pesanan ini mungkin sudah dihapus atau tautannya tidak valid.
          </p>
          <Link
            to="/wa-order"
            className="mt-5 inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand px-3.5 text-[11.5px] font-semibold text-white shadow-sm shadow-brand/25 transition-colors hover:bg-brand-strong"
          >
            <ArrowLeft className="size-3.5" />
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
        className="inline-flex w-fit items-center gap-1.5 text-[12px] font-medium text-muted transition-colors hover:text-brand"
      >
        <ArrowLeft className="size-3.5" />
        Pesanan Masuk
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[22px] font-semibold tracking-tight md:text-[26px]">
              Detail Pesanan
            </h1>
            <OrderStatusBadge status={order.status} />
          </div>
          <p className="mt-1 text-[12px] text-muted md:text-[13px]">
            <span className="font-semibold text-foreground">{order.buyerName}</span>
            <span className="mx-1.5 text-line">·</span>
            Diterima {formatDateTime(order.createdAt)}
          </p>
        </div>

        <Link
          to="/wa-order"
          className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 text-[12px] font-medium text-foreground card-shadow transition-colors hover:border-brand/30 hover:text-brand"
        >
          <ArrowLeft className="size-4" />
          Kembali
        </Link>
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <section
            aria-label="Rincian pesanan"
            className="overflow-hidden rounded-2xl border border-line bg-surface card-shadow"
          >
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3.5">
              <div>
                <h2 className="text-[13.5px] font-semibold">Rincian Pesanan</h2>
                <p className="text-[11px] text-muted">
                  {formatNumber(itemCount)} item · {order.items.length} produk
                </p>
              </div>
              <span className="grid size-8 place-items-center rounded-lg bg-brand-soft text-brand">
                <Package className="size-4" />
              </span>
            </div>

            <ul className="divide-y divide-line">
              {order.items.map((item) => (
                <li key={`${order.id}-${item.productId}`} className="px-4 py-3.5">
                  <div className="flex items-start gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-surface-muted text-xl">
                      {item.emoji}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-[12.5px] font-medium">{item.name}</p>
                          <p className="mt-0.5 text-[10.5px] text-muted">
                            {item.qty} {item.unit} × {formatRupiah(item.unitPrice)}
                          </p>
                        </div>
                        <p className="shrink-0 text-[12.5px] font-semibold tabular">
                          {formatRupiah(item.subtotal)}
                        </p>
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            <div className="flex items-center justify-between border-t border-line bg-surface-muted/50 px-4 py-3.5">
              <span className="text-[12px] font-medium text-muted">Total Pesanan</span>
              <span className="text-[20px] font-semibold leading-none text-brand tabular">
                {formatRupiah(order.total)}
              </span>
            </div>
          </section>

          <section
            aria-label="Catatan pesanan"
            className="rounded-2xl border border-line bg-surface p-4 card-shadow"
          >
            <div className="flex items-center gap-2">
              <span className="grid size-8 place-items-center rounded-lg bg-surface-muted text-muted">
                <StickyNote className="size-4" />
              </span>
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">
                Catatan Pembeli
              </p>
            </div>
            <p className="mt-2.5 text-[12px] leading-relaxed text-foreground">
              {order.notes || "Tidak ada catatan untuk pesanan ini."}
            </p>
          </section>
        </div>

        <div className="flex flex-col gap-4">
          <section
            aria-label="Data pembeli"
            className="rounded-2xl border border-line bg-surface p-4 card-shadow"
          >
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">
              Data Pembeli
            </p>
            <div className="mt-3 flex items-center gap-2.5">
              <span className="grid size-10 place-items-center rounded-lg bg-brand-soft text-[12px] font-semibold text-brand">
                {getInitials(order.buyerName)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-[13px] font-semibold">{order.buyerName}</p>
                <p className="text-[11px] text-muted">{order.buyerPhone}</p>
              </div>
            </div>

            <a
              href={`https://wa.me/${waNumber}`}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-line bg-surface text-[11.5px] font-medium text-foreground transition-colors hover:border-brand/30 hover:text-brand"
            >
              <MessageCircle className="size-3.5" />
              Hubungi Pembeli
            </a>
          </section>

          <section
            aria-label="Aksi pesanan"
            className="rounded-2xl border border-line bg-surface p-4 card-shadow"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11.5px] text-muted">Total dibayar</span>
              <span className="text-[20px] font-semibold leading-none text-brand tabular">
                {formatRupiah(order.total)}
              </span>
            </div>

            {isCompleted ? (
              <div className="mt-4 flex h-11 items-center justify-center gap-1.5 rounded-lg bg-success-soft text-[12.5px] font-semibold text-success">
                <CheckCircle2 className="size-4" />
                Pesanan sudah diproses
              </div>
            ) : (
              <button
                type="button"
                onClick={processOrder}
                className="mt-4 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-lg bg-brand px-4 text-[12.5px] font-semibold text-white shadow-sm shadow-brand/25 transition-colors hover:bg-brand-strong"
              >
                <ShoppingCart className="size-4" />
                Proses ke Kasir
                <ArrowRight className="size-4" />
              </button>
            )}

            <p className="mt-2 text-center text-[10px] leading-relaxed text-muted">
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
