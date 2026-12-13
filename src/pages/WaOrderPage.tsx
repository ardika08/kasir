import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  ChevronRight,
  Clock3,
  Inbox,
  Info,
  MessageCircle,
  Settings2,
  ShoppingBag,
  Wallet,
} from "lucide-react";
import { Link } from "react-router-dom";
import CatalogSettingsModal from "../components/wa-order/CatalogSettingsModal";
import OrderStatusBadge from "../components/wa-order/OrderStatusBadge";
import Toast from "../components/ui/Toast";
import type { CatalogSettings } from "../data/catalog-settings";
import type { CatalogOrder, CatalogOrderStatus } from "../data/catalog-orders";
import { useCatalogOrders } from "../hooks/useCatalogOrders";
import { useCatalogSettings } from "../hooks/useCatalogSettings";
import { formatDateTime, formatNumber, formatRupiah, getInitials } from "../lib/format";

type StatusFilter = "all" | CatalogOrderStatus;

const statusTabs: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "Semua" },
  { value: "new", label: "Baru" },
  { value: "completed", label: "Selesai" },
];

export default function WaOrderPage() {
  const { orders } = useCatalogOrders();
  const { settings, setSettings, isActive } = useCatalogSettings();
  const [status, setStatus] = useState<StatusFilter>("all");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;

    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleSaveSettings = (next: CatalogSettings) => {
    setSettings(next);
    setSettingsOpen(false);
    setToast("Pengaturan katalog disimpan.");
  };

  const sortedOrders = useMemo(
    () =>
      [...orders].sort((a, b) => {
        if (a.status === "new" && b.status !== "new") return -1;
        if (a.status !== "new" && b.status === "new") return 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }),
    [orders],
  );

  const counts = useMemo(() => {
    const result: Record<CatalogOrderStatus, number> = {
      new: 0,
      completed: 0,
      cancelled: 0,
    };

    orders.forEach((order) => {
      result[order.status] += 1;
    });

    return result;
  }, [orders]);

  const filtered =
    status === "all"
      ? sortedOrders
      : sortedOrders.filter((order) => order.status === status);

  const newOrders = counts.new;
  const orderValue = orders
    .filter((order) => order.status !== "cancelled")
    .reduce((total, order) => total + order.total, 0);

  const stats = [
    {
      key: "new",
      label: "Pesanan Baru",
      value: formatNumber(newOrders),
      helper: "menunggu diproses",
      icon: MessageCircle,
      iconClass: "bg-warning-soft text-warning",
    },
    {
      key: "total",
      label: "Total Pesanan",
      value: formatNumber(orders.length),
      helper: "dari katalog online",
      icon: ShoppingBag,
      iconClass: "bg-brand-soft text-brand",
    },
    {
      key: "value",
      label: "Nilai Pesanan",
      value: formatRupiah(orderValue),
      helper: "tidak termasuk batal",
      icon: Wallet,
      iconClass: "bg-success-soft text-success",
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight md:text-[26px]">
            Pesanan Masuk
          </h1>
          <div className="mt-0.5 flex flex-wrap items-center gap-2">
            <p className="text-[12px] text-muted md:text-[13px]">
              Pesanan dari katalog online langsung masuk ke daftar ini.
            </p>
            <span
              className={[
                "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold",
                isActive
                  ? "bg-success-soft text-success"
                  : "bg-warning-soft text-warning",
              ].join(" ")}
            >
              <span
                className={`size-1.5 rounded-full ${isActive ? "bg-success" : "bg-warning"}`}
                aria-hidden="true"
              />
              Katalog {isActive ? "aktif" : "nonaktif"}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 text-[12px] font-semibold text-muted shadow-sm transition-colors hover:bg-surface-muted hover:text-foreground"
          >
            <Settings2 className="size-4" />
            Pengaturan
          </button>
          <Link
            to="/katalog"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-line bg-surface px-4 text-[12px] font-semibold text-muted shadow-sm transition-colors hover:bg-surface-muted hover:text-foreground"
          >
            <ArrowUpRight className="size-4" />
            Lihat Katalog
          </Link>
        </div>
      </div>

      {!isActive && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning/20 bg-warning-soft px-3 py-2.5">
          <p className="flex items-start gap-2 text-[11px] leading-relaxed text-warning">
            <Info className="mt-0.5 size-3.5 shrink-0" />
            Katalog sedang nonaktif. Pembeli akan melihat halaman katalog tutup.
          </p>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="inline-flex h-7 items-center gap-1 rounded-md bg-warning px-2 text-[10.5px] font-semibold text-white transition-opacity hover:opacity-90"
          >
            <Settings2 className="size-3" />
            Buka pengaturan
          </button>
        </div>
      )}

      <section
        aria-label="Ringkasan pesanan"
        className="grid grid-cols-3 gap-2.5 lg:gap-3"
      >
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <div
              key={stat.key}
              className="rounded-2xl border border-line bg-surface p-2.5 card-shadow sm:p-3.5 lg:p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="pt-0.5 text-[9px] font-semibold uppercase tracking-[0.06em] text-muted sm:text-[10px] lg:text-[10.5px]">
                  {stat.label}
                </p>
                <span
                  className={`grid size-6 shrink-0 place-items-center rounded-md sm:size-8 sm:rounded-lg lg:size-9 ${stat.iconClass}`}
                >
                  <Icon className="size-3 sm:size-4" />
                </span>
              </div>
              <p className="mt-1.5 truncate text-[15px] font-semibold leading-none tracking-tight tabular sm:text-[22px] lg:text-[26px]">
                {stat.value}
              </p>
              <p className="mt-1 truncate text-[9px] text-muted sm:text-[10.5px]">
                {stat.helper}
              </p>
            </div>
          );
        })}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {statusTabs.map((tab) => {
            const count = tab.value === "all" ? orders.length : counts[tab.value];
            const active = status === tab.value;

            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => setStatus(tab.value)}
                aria-pressed={active}
                className={[
                  "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-medium transition-colors",
                  active
                    ? "border-brand bg-brand-soft text-brand"
                    : "border-line bg-surface text-muted hover:bg-surface-muted hover:text-foreground",
                ].join(" ")}
              >
                {tab.label}
                <span
                  className={[
                    "rounded px-1 text-[10px] font-semibold tabular",
                    active ? "bg-brand/10 text-brand" : "bg-surface-muted text-muted",
                  ].join(" ")}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <p className="inline-flex items-center gap-1 text-[11px] text-muted">
          <Clock3 className="size-3.5" />
          Diurutkan dari pesanan terbaru
        </p>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface px-6 py-16 text-center card-shadow">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-surface-muted text-muted">
            <Inbox className="size-7" />
          </span>
          <p className="mt-3 text-[13px] font-medium">
            {orders.length === 0 ? "Belum ada pesanan masuk" : "Tidak ada pesanan di tab ini"}
          </p>
          <p className="mx-auto mt-1 max-w-sm text-[11.5px] leading-relaxed text-muted">
            {orders.length === 0
              ? "Bagikan link katalog ke pembeli. Pesanan yang dikirim akan muncul otomatis di sini."
              : "Coba pilih tab lain untuk melihat pesanan dengan status berbeda."}
          </p>
          {orders.length === 0 && (
            <Link
              to="/katalog"
              className="mt-5 inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand px-4 text-[12px] font-semibold text-white shadow-sm shadow-brand/25 transition-colors hover:bg-brand-strong"
            >
              <ShoppingBag className="size-4" />
              Buka katalog
            </Link>
          )}
        </div>
      ) : (
        <section aria-label="Daftar pesanan masuk" className="flex flex-col gap-2.5">
          {filtered.map((order) => (
            <OrderCard key={order.id} order={order} />
          ))}
        </section>
      )}

      {settingsOpen && (
        <CatalogSettingsModal
          settings={settings}
          onSave={handleSaveSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {toast && <Toast message={toast} />}
    </div>
  );
}

function OrderCard({ order }: { order: CatalogOrder }) {
  return (
    <article className="rounded-2xl border border-line bg-surface p-4 card-shadow">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-[11px] font-semibold text-brand">
            {getInitials(order.buyerName)}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold">{order.buyerName}</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[10.5px] text-muted">
              <span>{order.buyerPhone}</span>
              <span aria-hidden="true">·</span>
              <span>{formatDateTime(order.createdAt)}</span>
            </p>
          </div>
        </div>

        <OrderStatusBadge status={order.status} />
      </div>

      <ul className="mt-3 space-y-1 rounded-xl bg-surface-muted/70 px-3 py-2.5">
        {order.items.map((item) => (
          <li
            key={`${order.id}-${item.productId}`}
            className="flex items-start justify-between gap-3 text-[11.5px]"
          >
            <span className="min-w-0 text-muted">
              <span className="mr-1" aria-hidden="true">
                {item.emoji}
              </span>
              <span className="font-medium text-foreground">{item.name}</span>
              <span className="text-muted">
                {" "}
                × {item.qty} {item.unit}
              </span>
            </span>
            <span className="shrink-0 font-medium tabular">{formatRupiah(item.subtotal)}</span>
          </li>
        ))}
      </ul>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-2">
        <p className="min-w-0 text-[10.5px] leading-relaxed text-muted">
          {order.notes ? (
            <>
              <span className="font-medium text-foreground">Catatan:</span> {order.notes}
            </>
          ) : (
            "Tanpa catatan"
          )}
        </p>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <p className="text-[10px] uppercase tracking-[0.06em] text-muted">Total</p>
            <p className="text-[16px] font-semibold leading-tight text-brand tabular">
              {formatRupiah(order.total)}
            </p>
          </div>
          <Link
            to={`/wa-order/${order.id}`}
            className="inline-flex h-8 items-center gap-0.5 rounded-lg border border-line bg-surface px-2.5 text-[11px] font-medium text-muted transition-colors hover:border-brand/30 hover:text-brand"
          >
            Detail
            <ChevronRight className="size-3.5" />
          </Link>
        </div>
      </div>
    </article>
  );
}
