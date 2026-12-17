import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Lock,
  MessageCircle,
  Send,
  ShoppingBag,
} from "lucide-react";
import { Link } from "react-router-dom";
import WhatsAppMessagePreview from "../components/catalog/WhatsAppMessagePreview";
import Toast from "../components/ui/Toast";
import {
  catalogWhatsAppUrl,
  resolveCatalogWhatsAppNumber,
} from "../data/catalog-settings";
import type { CatalogOrderItem } from "../data/catalog-orders";
import { storeProfile } from "../data/mock";
import { useCatalogCart } from "../hooks/useCatalogCart";
import { useCatalogSettings } from "../hooks/useCatalogSettings";
import { useInventory } from "../hooks/useInventory";
import { addCatalogOrder } from "../lib/catalog-orders";
import { copyToClipboard } from "../lib/clipboard";
import { formatRupiah } from "../lib/format";
import { useTheme } from "../lib/hooks";
import {
  buildWhatsAppOrderParts,
  buildWhatsAppOrderUrls,
  type WhatsAppOrderItem,
  type WhatsAppOrderInput,
} from "../lib/whatsapp-message";

type FormErrors = Partial<Record<"buyerName" | "buyerPhone", string>>;

type SentOrder = {
  buyerName: string;
  buyerPhone: string;
  items: WhatsAppOrderItem[];
  total: number;
  parts: string[];
};

export default function CatalogCheckoutPage() {
  useTheme();

  const { products } = useInventory();
  const { settings, isActive } = useCatalogSettings();
  const { lines, itemCount, subtotal, clear } = useCatalogCart(products);
  const destinationPhone = resolveCatalogWhatsAppNumber(settings);
  const [buyerName, setBuyerName] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [sent, setSent] = useState<SentOrder | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [previewAt] = useState(() => new Date().toISOString());

  useEffect(() => {
    if (!toast) return;

    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();

    const nextErrors: FormErrors = {};
    const digits = buyerPhone.replace(/\D/g, "");

    if (buyerName.trim() === "") {
      nextErrors.buyerName = "Nama pembeli wajib diisi.";
    }

    if (digits === "") {
      nextErrors.buyerPhone = "Nomor WhatsApp wajib diisi.";
    } else if (digits.length < 9 || digits.length > 15) {
      nextErrors.buyerPhone = "Nomor WhatsApp tidak valid.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const orderItems: CatalogOrderItem[] = lines.map((line) => ({
      productId: line.product.id,
      name: line.product.name,
      emoji: line.product.emoji,
      unit: line.product.unit,
      unitPrice: line.product.price,
      qty: line.qty,
      subtotal: line.product.price * line.qty,
    }));

    const items: WhatsAppOrderItem[] = orderItems.map((item) => ({
      name: item.name,
      qty: item.qty,
      subtotal: item.subtotal,
    }));

    const input: WhatsAppOrderInput = {
      storeName: storeProfile.name,
      createdAt: new Date().toISOString(),
      buyerName: buyerName.trim(),
      buyerPhone: buyerPhone.trim(),
      items,
      total: subtotal,
      notes: notes.trim() || null,
      catalog: {
        active: true,
        url: `${window.location.origin}/katalog`,
      },
    };

    const parts = buildWhatsAppOrderParts(input, destinationPhone);
    const urls = buildWhatsAppOrderUrls(destinationPhone, input);

    urls.forEach((url, index) => {
      window.setTimeout(() => {
        window.open(url, "_blank", "noopener,noreferrer");
      }, index * 300);
    });

    addCatalogOrder({
      buyerName: buyerName.trim(),
      buyerPhone: buyerPhone.trim(),
      items: orderItems,
      total: subtotal,
      notes: notes.trim() || null,
      source: "whatsapp",
    });

    setSent({
      buyerName: buyerName.trim(),
      buyerPhone: buyerPhone.trim(),
      items,
      total: subtotal,
      parts,
    });
    clear();
  };

  const copyParts = async () => {
    if (!sent) return;

    try {
      await copyToClipboard(sent.parts.join("\n\n"));
      setToast("Pesan pesanan disalin.");
    } catch {
      setToast("Pesan gagal disalin. Coba lagi.");
    }
  };

  const previewItems: WhatsAppOrderItem[] = lines.map((line) => ({
    name: line.product.name,
    qty: line.qty,
    subtotal: line.product.price * line.qty,
  }));
  const previewPartsCount =
    previewItems.length === 0
      ? 1
      : buildWhatsAppOrderParts(
          {
            storeName: storeProfile.name,
            createdAt: previewAt,
            buyerName: buyerName.trim() || "Nama pembeli",
            buyerPhone: buyerPhone.trim() || null,
            items: previewItems,
            total: subtotal,
            notes: notes.trim() || null,
            catalog: {
              active: true,
              url: `${window.location.origin}/katalog`,
            },
          },
          destinationPhone,
        ).length;

  if (sent) {
    return (
      <div className="min-h-dvh bg-background">
        <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6">
          <div className="border border-line bg-surface p-6 text-center sm:p-8">
            <span className="mx-auto grid size-16 place-items-center rounded-full bg-success-soft text-success">
              <CheckCircle2 className="size-8" />
            </span>
            <h1 className="mt-4 text-[22px] font-bold tracking-tight">
              Pesanan sudah dikirim
            </h1>
            <p className="mx-auto mt-1 max-w-md text-[14px] leading-relaxed text-muted">
              Pesanan atas nama {sent.buyerName} sudah diteruskan ke WhatsApp {storeProfile.name}.
              Pemilik toko akan menghubungi nomor {sent.buyerPhone}.
            </p>

            <div className="mt-5 border border-line bg-surface p-4 text-left">
              <div className="flex items-center justify-between gap-3 text-[13px] text-muted">
                <span>{itemCountLabel(sent.items)}</span>
                <span className="garis-dua text-[22px] font-bold leading-none tabular">
                  {formatRupiah(sent.total)}
                </span>
              </div>
              {sent.parts.length > 1 && (
                <p className="mt-2 text-[13px] text-muted">
                  Pesan dipecah menjadi {sent.parts.length} bagian karena terlalu panjang.
                </p>
              )}
            </div>

            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={copyParts}
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-[6px] border border-line bg-surface px-4 text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
              >
                <Copy className="size-4" />
                Salin pesan
              </button>
              <Link
                to="/katalog"
                className="inline-flex h-14 items-center justify-center gap-2 rounded-[6px] bg-brand px-5 text-[15px] font-bold text-on-brand transition-colors hover:bg-brand-strong"
              >
                <ShoppingBag className="size-[18px]" strokeWidth={2.2} />
                Kembali ke katalog
              </Link>
            </div>
          </div>

          {toast && <Toast message={toast} />}
        </div>
      </div>
    );
  }

  if (!isActive) {
    return (
      <div className="min-h-dvh bg-background">
        <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6">
          <div className="border border-line bg-surface px-6 py-14 text-center">
            <p className="text-[16px] font-semibold">Katalog sedang tutup</p>
            <p className="mx-auto mt-1 max-w-sm text-[14px] leading-relaxed text-muted">
              Toko belum menerima pesanan online saat ini. Hubungi toko melalui WhatsApp
              untuk memesan langsung.
            </p>
            <a
              href={catalogWhatsAppUrl(
                settings,
                `Halo ${storeProfile.name}, saya ingin memesan.`,
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 inline-flex h-14 items-center gap-2 rounded-[6px] bg-brand px-5 text-[15px] font-bold text-on-brand transition-colors hover:bg-brand-strong"
            >
              <MessageCircle className="size-[18px]" strokeWidth={2.2} />
              Hubungi Toko
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <div className="min-h-dvh bg-background">
        <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6">
          <Link
            to="/katalog"
            className="inline-flex h-11 items-center gap-1.5 text-[14px] font-semibold text-muted hover:text-brand"
          >
            <ArrowLeft className="size-4" />
            Katalog
          </Link>

          <div className="mt-5 grid place-items-center border border-dashed border-line bg-surface px-6 py-16 text-center">
            <p className="text-[16px] font-semibold">Belum ada pesanan</p>
            <p className="mx-auto mt-1 max-w-sm text-[14px] leading-relaxed text-muted">
              Pilih produk di katalog terlebih dahulu sebelum mengisi data pembeli.
            </p>
            <Link
              to="/katalog"
              className="mt-5 inline-flex h-14 items-center gap-2 rounded-[6px] bg-brand px-5 text-[15px] font-bold text-on-brand transition-colors hover:bg-brand-strong"
            >
              Buka katalog
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-background">
      <div className="mx-auto w-full max-w-4xl px-4 py-4 sm:px-6 sm:py-6">
        <Link
          to="/katalog/keranjang"
          className="inline-flex h-11 items-center gap-1.5 text-[14px] font-semibold text-muted transition-colors hover:text-brand"
        >
          <ArrowLeft className="size-4" />
          Keranjang
        </Link>

        <div className="mt-2 border-b border-line pb-4">
          <h1 className="text-[22px] font-bold tracking-tight">Data Pesanan</h1>
          <p className="mt-0.5 text-[13px] text-muted">
            Lengkapi data pembeli lalu kirim pesanan ke WhatsApp toko.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="mt-5 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]"
        >
          <section className="border border-line bg-surface p-4 sm:p-5">
            <h2 className="text-[16px] font-bold">Data Pembeli</h2>

            <label htmlFor="buyer-name" className="mt-4 block text-[13px] font-semibold text-muted">
              Nama pembeli
            </label>
            <input
              id="buyer-name"
              value={buyerName}
              onChange={(event) => setBuyerName(event.target.value)}
              maxLength={100}
              placeholder="Contoh: Bu Sari"
              className={`mt-1 h-11 w-full rounded-[6px] border bg-surface px-3 text-[15px] outline-none transition-colors focus:border-brand ${
                errors.buyerName
                  ? "border-danger"
                  : "border-line"
              }`}
            />
            {errors.buyerName && (
              <p className="mt-1 text-[13px] font-semibold text-danger">{errors.buyerName}</p>
            )}

            <label htmlFor="buyer-phone" className="mt-3 block text-[13px] font-semibold text-muted">
              Nomor WhatsApp
            </label>
            <input
              id="buyer-phone"
              type="tel"
              inputMode="tel"
              value={buyerPhone}
              onChange={(event) => setBuyerPhone(event.target.value)}
              maxLength={20}
              placeholder="Contoh: 0812-3456-7890"
              className={`mt-1 h-11 w-full rounded-[6px] border bg-surface px-3 text-[15px] outline-none transition-colors focus:border-brand ${
                errors.buyerPhone
                  ? "border-danger"
                  : "border-line"
              }`}
            />
            {errors.buyerPhone && (
              <p className="mt-1 text-[13px] font-semibold text-danger">{errors.buyerPhone}</p>
            )}

            <label htmlFor="order-notes" className="mt-3 block text-[13px] font-semibold text-muted">
              Catatan <span className="font-normal">(opsional)</span>
            </label>
            <textarea
              id="order-notes"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              rows={3}
              maxLength={300}
              placeholder="Contoh: Tanpa gula, ambil sore."
              className="mt-1 w-full resize-none rounded-[6px] border border-line bg-surface px-3 py-2 text-[15px] outline-none transition-colors placeholder:text-muted focus:border-brand"
            />

            <div className="mt-3 flex items-center gap-1.5 text-[13px] text-muted">
              <Lock className="size-3.5" />
              Pesanan dikirim melalui WhatsApp toko.
            </div>
          </section>

          <aside className="border border-line bg-surface p-4">
            <h2 className="text-[16px] font-bold">Ringkasan Pesanan</h2>

            <ul className="mt-3 space-y-2">
              {lines.map(({ product, qty }) => (
                <li key={product.id} className="flex items-start justify-between gap-2 text-[13px]">
                  <span className="min-w-0 text-muted">
                    <span className="block truncate font-semibold text-foreground">
                      {product.name}
                    </span>
                    {qty} × {formatRupiah(product.price)}
                  </span>
                  <span className="shrink-0 font-semibold tabular">
                    {formatRupiah(product.price * qty)}
                  </span>
                </li>
              ))}
            </ul>

            <div className="mt-3 flex items-end justify-between border-t border-line pt-3">
              <span className="text-[16px] font-semibold">Total ({itemCount} item)</span>
              <span className="garis-dua text-[clamp(2rem,3.4vw,2.5rem)] font-bold leading-none tabular">
                {formatRupiah(subtotal)}
              </span>
            </div>

            <button
              type="submit"
              className="mt-4 inline-flex h-14 w-full items-center justify-center gap-2 rounded-[6px] bg-brand px-5 text-[16px] font-bold text-on-brand transition-colors hover:bg-brand-strong"
            >
              <Send className="size-[18px]" strokeWidth={2.2} />
              Kirim Pesanan via WhatsApp
            </button>

            <p className="mt-2 text-center text-[12px] leading-relaxed text-muted">
              Total dihitung otomatis sebelum pesanan dikirim.
            </p>
          </aside>
        </form>

        <div className="mt-4">
          <WhatsAppMessagePreview
            storeName={storeProfile.name}
            buyerName={buyerName}
            buyerPhone={buyerPhone}
            items={previewItems}
            total={subtotal}
            notes={notes}
            createdAt={previewAt}
            destinationPhone={destinationPhone}
            partsCount={previewPartsCount}
          />
        </div>
      </div>

      {toast && <Toast message={toast} />}
    </div>
  );
}

function itemCountLabel(items: WhatsAppOrderItem[]): string {
  const total = items.reduce((sum, item) => sum + item.qty, 0);
  return `${total} item dipesan`;
}
