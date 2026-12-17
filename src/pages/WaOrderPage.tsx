import { useMemo, useState } from "react";
import { ChevronRight, Info, MessageCircle, Settings2, ShoppingBag } from "lucide-react";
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
      figure: false,
    },
    {
      key: "total",
      label: "Total Pesanan",
      value: formatNumber(orders.length),
      helper: "dari katalog online",
      figure: false,
    },
    {
      key: "value",
      label: "Nilai Pesanan",
      value: formatRupiah(orderValue),
      helper: "tidak termasuk batal",
      figure: true,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold leading-tight tracking-tight">
            Pesanan Masuk
          </h1>
          <p className="mt-1 max-w-md text-[13px] text-muted">
            Pesanan dari katalog online langsung masuk ke daftar ini.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="inline-flex h-11 items-center gap-1.5 rounded-[6px] border border-line bg-surface px-3.5 text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
          >
            <Settings2 className="size-4" />
            Pengaturan
          </button>
          <Link
            to="/katalog"
            className="inline-flex h-11 items-center gap-1.5 rounded-[6px] border border-line bg-surface px-3.5 text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
          >
            <ShoppingBag className="size-4" />
            Lihat Katalog
          </Link>
        </div>
      </div>

      {!isActive && (
        <div className="flex flex-wrap items-start justify-between gap-2.5 rounded-[6px] border border-warning/55 bg-warning-soft px-3.5 py-3">
          <p className="flex items-start gap-2.5 text-[13px] leading-relaxed text-warning">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
            Katalog sedang nonaktif. Pembeli akan melihat halaman katalog tutup.
          </p>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="h-11 shrink-0 rounded-[6px] border border-warning/55 bg-warning px-3.5 text-[14px] font-semibold text-white transition-colors hover:bg-warning/90"
          >
            Buka pengaturan
          </button>
        </div>
      )}

      <section
        aria-label="Ringkasan pesanan"
        className="grid grid-cols-3 divide-x divide-line border-y border-line"
      >
        {stats.map((stat) => (
          <div key={stat.key} className="min-w-0 px-3 py-3">
            <p className="text-[13px] font-semibold text-muted">{stat.label}</p>
            <p
              className={[
                "mt-1 truncate text-[22px] font-bold leading-tight tabular",
                stat.figure ? "text-brand" : "text-foreground",
              ].join(" ")}
            >
              {stat.value}
            </p>
            <p className="mt-0.5 truncate text-[13px] text-muted">{stat.helper}</p>
          </div>
        ))}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 overflow-x-auto border-b border-line [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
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
                  "-mb-px inline-flex h-11 shrink-0 items-center gap-1.5 border-b-[3px] px-3 text-[15px] transition-colors",
                  active
                    ? "border-brand font-bold text-brand"
                    : "border-transparent font-medium text-muted hover:text-foreground",
                ].join(" ")}
              >
                {tab.label}
                <span className="text-[13px] font-medium text-muted tabular">
                  {formatNumber(count)}
                </span>
              </button>
            );
          })}
        </div>

        <p className="inline-flex items-center gap-1.5 text-[13px] text-muted">
          <MessageCircle className="size-4" aria-hidden />
          Diurutkan dari pesanan terbaru
        </p>
      </div>

      {filtered.length === 0 ? (
        <div className="border border-line bg-surface px-6 py-16 text-center">
          <ShoppingBag className="mx-auto size-6 text-muted" aria-hidden />
          <p className="mt-3 text-[16px] font-semibold">
            {orders.length === 0 ? "Belum ada pesanan masuk" : "Tidak ada pesanan di tab ini"}
          </p>
          <p className="mx-auto mt-1 max-w-sm text-[14px] leading-relaxed text-muted">
            {orders.length === 0
              ? "Bagikan link katalog ke pembeli. Pesanan yang dikirim akan muncul otomatis di sini."
              : "Coba pilih tab lain untuk melihat pesanan dengan status berbeda."}
          </p>
          {orders.length === 0 && (
            <Link
              to="/katalog"
              className="mt-5 inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[15px] font-semibold text-on-brand transition-colors hover:bg-brand-strong"
            >
              <ShoppingBag className="size-4" aria-hidden />
              Buka katalog
            </Link>
          )}
        </div>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {filtered.map((order) => (
            <OrderRow key={order.id} order={order} />
          ))}
        </ul>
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

function OrderRow({ order }: { order: CatalogOrder }) {
  return (
    <li>
      <Link
        to={`/wa-order/${order.id}`}
        className="flex min-h-[44px] items-center gap-3 px-4 py-2.5 transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-brand"
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-[6px] bg-brand-soft text-[12px] font-bold text-brand">
          {getInitials(order.buyerName)}
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-2">
            <span className="truncate text-[15px] font-semibold">{order.buyerName}</span>
            <OrderStatusBadge status={order.status} />
          </span>
          <span className="mt-0.5 flex items-center gap-x-1.5 text-[13px] text-muted">
            <span className="tabular">{formatDateTime(order.createdAt)}</span>
            <span className="size-1.5 rounded-full bg-line" aria-hidden />
            <span className="tabular">
              {formatNumber(order.items.reduce((sum, item) => sum + item.qty, 0))} item
            </span>
          </span>
        </span>

        <span className="flex shrink-0 items-center gap-1">
          <span className="text-right text-[15px] font-bold tabular">
            {formatRupiah(order.total)}
          </span>
          <ChevronRight className="size-4 text-muted/60" aria-hidden />
        </span>
      </Link>
    </li>
  );
}
