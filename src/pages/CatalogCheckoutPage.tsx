import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Lock,
  MessageCircle,
  Send,
  ShoppingBag,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";
import CatalogUnavailable from "../components/catalog/CatalogUnavailable";
import WhatsAppMessagePreview from "../components/catalog/WhatsAppMessagePreview";
import Toast from "../components/ui/Toast";
import { useCatalogCart } from "../hooks/useCatalogCart";
import { usePublicCatalog } from "../hooks/usePublicCatalog";
import { ApiError } from "../lib/api";
import { copyToClipboard } from "../lib/clipboard";
import { formatNumber, formatQty, formatRupiah } from "../lib/format";
import { useTheme } from "../lib/hooks";
import { catalogLineKey, catalogLineTotal } from "../lib/catalog-cart";
import { modifiersInlineLabel, modifiersLabel, modifiersTotal, sanitizeModifiers } from "../lib/modifiers";
import {
  catalogProductUnit,
  createPublicOrder,
  isValidIndonesianPhone,
} from "../lib/public-catalog-api";
import { createTransactionId } from "../lib/transaction-utils";
import {
  buildWhatsAppOrderParts,
  buildWhatsAppOrderUrl,
  type WhatsAppOrderItem,
  type WhatsAppOrderInput,
} from "../lib/whatsapp-message";

type FormErrors = Partial<Record<"buyerName" | "buyerPhone" | "form", string>>;

type SentOrder = {
  orderNumber: string;
  buyerName: string;
  buyerPhone: string;
  items: WhatsAppOrderItem[];
  total: number;
  parts: string[];
  urls: string[];
};

export default function CatalogCheckoutPage() {
  useTheme();
  const { slug } = useParams();
  const { state, reload } = usePublicCatalog(slug);
  const products = state.status === "ready" ? state.catalog.products : null;
  const { lines, unavailable, hydrated, itemCount, subtotal, clear } = useCatalogCart(
    slug ?? "",
    products,
  );
  const [buyerName, setBuyerName] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [lineErrors, setLineErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState<SentOrder | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [previewAt] = useState(() => new Date().toISOString());
  const pendingOrderIdRef = useRef<string | null>(null);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (!toast) return;

    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  if (sent) {
    return (
      <div className="min-h-dvh bg-background">
        <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6">
          <div className="border border-line bg-surface p-6 text-center sm:p-8">
            <span className="mx-auto grid size-16 place-items-center rounded-full bg-success-soft text-success">
              <CheckCircle2 className="size-8" />
            </span>
            <h1 className="mt-4 text-[22px] font-bold tracking-tight">
              Pesanan sudah diterima
            </h1>
            <p className="mx-auto mt-1 max-w-md text-[14px] leading-relaxed text-muted">
              Pesanan atas nama {sent.buyerName} sudah masuk ke toko. Nomor pesanan{" "}
              <span className="font-semibold text-foreground">{sent.orderNumber}</span>.
              Toko akan menghubungi nomor {sent.buyerPhone}.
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

            <p className="mx-auto mt-4 max-w-md text-[13px] leading-relaxed text-muted">
              Ingin mengirim salinan pesanan ke WhatsApp toko? Tekan tombol di bawah, atau
              salin pesannya.
            </p>

            <div className="mt-3 flex flex-col gap-2">
              {sent.urls.length > 0 && sent.urls[0] !== "" && (
                <a
                  href={sent.urls[0]}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-[6px] bg-brand px-5 text-[15px] font-bold text-on-brand transition-colors hover:bg-brand-strong"
                >
                  <MessageCircle className="size-[18px]" strokeWidth={2.2} />
                  Kirim Pesanan via WhatsApp
                </a>
              )}

              {sent.urls.length > 1 &&
                sent.urls.slice(1).map((url, index) => (
                  <a
                    key={url}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-[6px] border border-line bg-surface px-4 text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
                  >
                    <MessageCircle className="size-4" aria-hidden />
                    Buka bagian {index + 2} dari {sent.urls.length}
                  </a>
                ))}
            </div>

            <div className="mt-3 flex flex-col-reverse gap-2 sm:flex-row sm:justify-center">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await copyToClipboard(sent.parts.join("\n\n"));
                    setToast("Pesan pesanan disalin.");
                  } catch {
                    setToast("Pesan gagal disalin. Coba lagi.");
                  }
                }}
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-[6px] border border-line bg-surface px-4 text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
              >
                <Copy className="size-4" />
                Salin pesan
              </button>
              <Link
                to={`/katalog/${encodeURIComponent(slug ?? "")}`}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-[6px] border border-line bg-surface px-4 text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
              >
                <ShoppingBag className="size-4" strokeWidth={2.2} />
                Kembali ke katalog
              </Link>
            </div>
          </div>

          {toast && <Toast message={toast} />}
        </div>
      </div>
    );
  }

  if (state.status !== "ready") {
    return state.status === "error" ? (
      <CatalogUnavailable kind="error" message={state.message} onRetry={reload} />
    ) : (
      <CatalogUnavailable kind={state.status} />
    );
  }

  const { store } = state.catalog;
  const catalogPath = `/katalog/${encodeURIComponent(slug ?? store.catalog_slug)}`;
  const destinationPhone = store.whatsapp_number || store.phone || "";

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submittingRef.current) return;

    setLineErrors({});
    const nextErrors: FormErrors = {};
    const trimmedName = buyerName.trim();
    const trimmedPhone = buyerPhone.trim();

    if (trimmedName === "") {
      nextErrors.buyerName = "Nama pembeli wajib diisi.";
    }

    if (trimmedPhone === "") {
      nextErrors.buyerPhone = "Nomor WhatsApp wajib diisi.";
    } else if (!isValidIndonesianPhone(trimmedPhone)) {
      nextErrors.buyerPhone = "Nomor WhatsApp tidak valid. Gunakan format 08xxxxxxxxxx.";
    }

    if (lines.length === 0) {
      nextErrors.form = "Keranjang masih kosong.";
    }

    if (unavailable.length > 0) {
      nextErrors.form = "Ada produk di keranjang yang sudah habis. Hapus dulu di keranjang sebelum mengirim pesanan.";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    if (!slug) return;

    submittingRef.current = true;
    setSubmitting(true);
    if (!pendingOrderIdRef.current) {
      pendingOrderIdRef.current = createTransactionId();
    }

    try {
      const response = await createPublicOrder(slug, {
        id: pendingOrderIdRef.current,
        buyer_name: trimmedName,
        buyer_phone: trimmedPhone,
        notes: notes.trim() || null,
        source: "catalog",
        // Selalu kirim key `modifiers` ([] bila tanpa pilihan); harga & nama ditentukan server.
        items: lines.map((line) => ({
          product_id: line.product.id,
          qty: line.qty,
          modifiers: (line.modifiers ?? []).map((modifier) => ({ option_id: modifier.optionId })),
        })),
      });

      const order = response.data;
      const items: WhatsAppOrderItem[] = order.items.map((item) => ({
        name: item.name,
        qty: item.qty,
        subtotal: item.subtotal,
        modifiersLabel: modifiersLabel(sanitizeModifiers(item.modifiers)),
      }));

      const input: WhatsAppOrderInput = {
        storeName: store.name,
        createdAt: order.placed_at ?? order.created_at ?? new Date().toISOString(),
        buyerName: order.buyer_name,
        buyerPhone: order.buyer_phone,
        items,
        total: order.total,
        notes: order.notes,
        catalog: {
          active: true,
          url: `${window.location.origin}${catalogPath}`,
        },
      };

      const parts = buildWhatsAppOrderParts(input, destinationPhone);
      const urls =
        destinationPhone === ""
          ? []
          : parts.map((part) => buildWhatsAppOrderUrl(destinationPhone, part));

      pendingOrderIdRef.current = null;
      setSent({
        orderNumber: order.order_number,
        buyerName: order.buyer_name,
        buyerPhone: order.buyer_phone,
        items,
        total: order.total,
        parts,
        urls,
      });
      clear();
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.kind === "validation") {
          pendingOrderIdRef.current = null;
          const mapped: FormErrors = {};
          if (error.errors.buyer_name?.[0]) mapped.buyerName = error.errors.buyer_name[0];
          if (error.errors.buyer_phone?.[0]) mapped.buyerPhone = error.errors.buyer_phone[0];

          const mappedLineErrors: Record<string, string> = {};
          for (const [key, messages] of Object.entries(error.errors)) {
            const match = /^items\.(\d+)(?:\.|$)/.exec(key);
            if (!match) continue;
            const line = lines[Number(match[1])];
            const message = messages[0];
            if (line && message) mappedLineErrors[catalogLineKey(line)] = message;
          }
          setLineErrors(mappedLineErrors);

          const hasLineErrors = Object.keys(mappedLineErrors).length > 0;
          const general =
            error.errors.items?.[0] ??
            error.errors.notes?.[0] ??
            error.errors.id?.[0] ??
            (mapped.buyerName || mapped.buyerPhone || hasLineErrors ? undefined : error.message);
          if (general) mapped.form = general;
          setErrors(mapped);
        } else if (error.status === 404) {
          pendingOrderIdRef.current = null;
          reload();
        } else if (error.kind === "rate_limited") {
          setErrors({ form: error.message });
        } else if (error.kind === "offline" || error.kind === "timeout" || error.kind === "network") {
          setErrors({
            form: "Pesanan belum terkirim karena koneksi terputus. Coba kirim lagi; pesanan tidak akan tercatat dua kali.",
          });
        } else {
          setErrors({ form: error.message });
        }
      } else {
        setErrors({ form: "Pesanan gagal dikirim. Coba lagi." });
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  if (!hydrated) {
    return <CatalogUnavailable kind="loading" />;
  }

  if (lines.length === 0) {
    const needsCleanup = unavailable.length > 0;

    return (
      <div className="min-h-dvh bg-background">
        <div className="mx-auto w-full max-w-2xl px-4 py-6 sm:px-6">
          <Link
            to={catalogPath}
            className="inline-flex h-11 items-center gap-1.5 text-[14px] font-semibold text-muted hover:text-brand"
          >
            <ArrowLeft className="size-4" />
            Katalog
          </Link>

          <div className="mt-5 grid place-items-center border border-dashed border-line bg-surface px-6 py-16 text-center">
            <p className="text-[16px] font-semibold">
              {needsCleanup ? "Keranjang perlu dirapikan" : "Belum ada pesanan"}
            </p>
            <p className="mx-auto mt-1 max-w-sm text-[14px] leading-relaxed text-muted">
              {needsCleanup
                ? "Ada produk yang sudah habis di keranjang. Buka keranjang untuk menghapusnya sebelum memesan."
                : "Pilih produk di katalog terlebih dahulu sebelum mengisi data pembeli."}
            </p>
            <Link
              to={needsCleanup ? `${catalogPath}/keranjang` : catalogPath}
              className="mt-5 inline-flex h-14 items-center gap-2 rounded-[6px] bg-brand px-5 text-[15px] font-bold text-on-brand transition-colors hover:bg-brand-strong"
            >
              {needsCleanup ? "Buka keranjang" : "Buka katalog"}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const previewItems: WhatsAppOrderItem[] = lines.map((line) => ({
    name: line.product.name,
    qty: line.qty,
    subtotal: catalogLineTotal(line),
    modifiersLabel: modifiersLabel(line.modifiers),
  }));
  const previewPartsCount =
    previewItems.length === 0
      ? 1
      : buildWhatsAppOrderParts(
          {
            storeName: store.name,
            createdAt: previewAt,
            buyerName: buyerName.trim() || "Nama pembeli",
            buyerPhone: buyerPhone.trim() || null,
            items: previewItems,
            total: subtotal,
            notes: notes.trim() || null,
            catalog: {
              active: true,
              url: `${window.location.origin}${catalogPath}`,
            },
          },
          destinationPhone,
        ).length;

  return (
    <div className="min-h-dvh bg-background">
      <div className="mx-auto w-full max-w-4xl px-4 py-4 sm:px-6 sm:py-6">
        <Link
          to={`${catalogPath}/keranjang`}
          className="inline-flex h-11 items-center gap-1.5 text-[14px] font-semibold text-muted transition-colors hover:text-brand"
        >
          <ArrowLeft className="size-4" />
          Keranjang
        </Link>

        <div className="mt-2 border-b border-line pb-4">
          <h1 className="text-[22px] font-bold tracking-tight">Data Pesanan</h1>
          <p className="mt-0.5 text-[13px] text-muted">
            Lengkapi data pembeli lalu kirim pesanan ke {store.name}.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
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
              onChange={(event) => {
                setBuyerName(event.target.value);
                setErrors((current) => ({ ...current, buyerName: undefined, form: undefined }));
              }}
              maxLength={100}
              placeholder="Contoh: Bu Sari"
              className={`mt-1 h-11 w-full rounded-[6px] border bg-surface px-3 text-[15px] outline-none transition-colors focus:border-brand ${
                errors.buyerName ? "border-danger" : "border-line"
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
              onChange={(event) => {
                setBuyerPhone(event.target.value);
                setErrors((current) => ({ ...current, buyerPhone: undefined, form: undefined }));
              }}
              maxLength={20}
              placeholder="Contoh: 0812-3456-7890"
              className={`mt-1 h-11 w-full rounded-[6px] border bg-surface px-3 text-[15px] outline-none transition-colors focus:border-brand ${
                errors.buyerPhone ? "border-danger" : "border-line"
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
              Pesanan masuk ke kasir toko. Konfirmasi WhatsApp tersedia setelah pesanan
              terkirim.
            </div>
          </section>

          <aside className="border border-line bg-surface p-4">
            <h2 className="text-[16px] font-bold">Ringkasan Pesanan</h2>

            <ul className="mt-3 space-y-2">
              {lines.map((line) => {
                const { product, qty } = line;
                const unit = catalogProductUnit(product);
                const key = catalogLineKey(line);
                const lineError = lineErrors[key];
                const toppings = modifiersInlineLabel(line.modifiers);

                return (
                  <li key={key} className="text-[13px]">
                    <div className="flex items-start justify-between gap-2">
                      <span className="min-w-0 text-muted">
                        <span className="block truncate font-semibold text-foreground">
                          {product.name}
                        </span>
                        {toppings && <span className="block text-foreground/85">{toppings}</span>}
                        {formatQty(qty, unit)} — {formatRupiah(product.price + modifiersTotal(line.modifiers))}
                      </span>
                      <span className="shrink-0 font-semibold tabular">
                        {formatRupiah(catalogLineTotal(line))}
                      </span>
                    </div>
                    {lineError && (
                      <div
                        role="alert"
                        className="mt-1 rounded-[6px] border border-danger/40 bg-danger-soft px-2.5 py-1.5 text-[12px] leading-snug text-danger"
                      >
                        <p className="font-semibold">{lineError}</p>
                        <Link
                          to={`${catalogPath}/keranjang`}
                          className="mt-0.5 inline-block font-semibold text-brand hover:underline"
                        >
                          Kurangi jumlah di keranjang
                        </Link>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>

            <div className="mt-3 flex items-end justify-between border-t border-line pt-3">
              <span className="text-[16px] font-semibold">
                Total ({formatNumber(itemCount, 2)} item)
              </span>
              <span className="garis-dua text-[clamp(2rem,3.4vw,2.5rem)] font-bold leading-none tabular">
                {formatRupiah(subtotal)}
              </span>
            </div>

            {unavailable.length > 0 && (
              <p
                role="alert"
                className="mt-3 rounded-[6px] border border-danger/40 bg-danger-soft px-3 py-2 text-[13px] font-medium leading-relaxed text-danger"
              >
                Ada produk yang sudah habis di keranjang.{" "}
                <Link
                  to={`${catalogPath}/keranjang`}
                  className="font-semibold text-brand hover:underline"
                >
                  Hapus di keranjang
                </Link>{" "}
                sebelum mengirim pesanan.
              </p>
            )}

            {errors.form && (
              <p
                role="alert"
                className="mt-3 rounded-[6px] border border-danger/40 bg-danger-soft px-3 py-2 text-[13px] font-medium leading-relaxed text-danger"
              >
                {errors.form}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || unavailable.length > 0}
              className="mt-4 inline-flex h-14 w-full items-center justify-center gap-2 rounded-[6px] bg-brand px-5 text-[16px] font-bold text-on-brand transition-colors hover:bg-brand-strong disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Send className="size-[18px]" strokeWidth={2.2} />
              {submitting ? "Mengirim pesanan..." : "Kirim Pesanan"}
            </button>

            <p className="mt-2 text-center text-[12px] leading-relaxed text-muted">
              Harga dan total dihitung ulang oleh server saat pesanan diterima.
            </p>
          </aside>
        </form>

        <div className="mt-4">
          <WhatsAppMessagePreview
            storeName={store.name}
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
  return `${formatNumber(total, 2)} item dipesan`;
}
