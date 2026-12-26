import { useEffect, useRef, useState } from "react";
import { Minus, Plus, ReceiptText, Tag, Trash2, X } from "lucide-react";
import { Link } from "react-router-dom";
import { useOpenBillCount } from "../../hooks/useOpenBillCount";
import {
  allowsDecimalQty,
  cartLineKey,
  isMinQty,
  isRejectedFraction,
  lineDiscountAmount,
  parseQtyInput,
  lineGross,
  lineNet,
  lineUnitPrice,
  productQtyInLines,
  type CartLine,
  type LineDiscount,
} from "../../lib/cart";
import { formatNumber, formatRupiah } from "../../lib/format";
import { modifiersInlineLabel } from "../../lib/modifiers";

type CartPanelProps = {
  lines: CartLine[];
  subtotal: number;
  discountTotal: number;
  orderDiscountAmount: number;
  orderDiscount?: LineDiscount | null;
  total: number;
  itemCount: number;
  /** Nama Open Bill yang sedang dilanjutkan (null bila tidak ada). */
  activeBillName?: string | null;
  /** True bila sedang memperbarui Open Bill aktif (bukan sekadar bernama). */
  updatingBill?: boolean;
  onLeaveBill?: () => void;
  onClear: () => void;
  /** Semua aksi baris memakai lineKey (produk + tanda tangan topping). */
  onIncrease: (lineKey: string) => void;
  onDecrease: (lineKey: string) => void;
  onSetQuantity: (lineKey: string, qty: number) => void;
  onClamped?: (name: string, stock: number, unit: string) => void;
  onFractionRejected?: (name: string, unit: string) => void;
  onEditDiscount: (lineKey: string) => void;
  /** Buka panel Pilih Topping untuk mengubah pilihan baris. */
  onEditModifiers?: (lineKey: string, anchor: HTMLElement | null) => void;
  /** Produk punya grup topping aktif: baris menampilkan tombol Ubah / Pilih topping. */
  hasModifiers?: (product: CartLine["product"]) => boolean;
  onEditOrderDiscount: () => void;
  onSaveBill: () => void;
  onPay: () => void;
  /** "panel" = kolom kanan tablet/desktop, "sheet" = lembar bawah di HP. */
  variant?: "panel" | "sheet";
  onCloseSheet?: () => void;
  onLineRemoved?: (lineKey: string) => void;
};

/**
 * Jumlah yang bisa diketik langsung (menjual 24 botol tanpa 23 kali ketuk +).
 * Satuan timbang menerima pecahan dengan koma atau titik. Nilai disimpan saat
 * Enter/keluar fokus; Esc membatalkan ketikan.
 */
function QtyInput({
  qty,
  unit,
  max,
  label,
  onCommit,
  onClamped,
  onRejectFraction,
  onEdit,
  invalid,
  describedBy,
  inputRef,
}: {
  qty: number;
  unit: string;
  max: number;
  label: string;
  onCommit: (value: number) => void;
  onClamped?: () => void;
  onRejectFraction?: () => void;
  /** Ketikan berubah atau commit sah: dipakai menghapus tanda tolak pecahan. */
  onEdit?: () => void;
  invalid?: boolean;
  describedBy?: string;
  inputRef?: (node: HTMLInputElement | null) => void;
}) {
  const decimal = allowsDecimalQty(unit);
  const display = formatNumber(qty, decimal ? 2 : 0);
  const [draft, setDraft] = useState(display);

  useEffect(() => setDraft(display), [display]);

  const commit = () => {
    if (isRejectedFraction(draft, unit)) {
      setDraft(display);
      onRejectFraction?.();
      return;
    }
    const value = parseQtyInput(draft, unit);
    if (Number.isFinite(value) && value > 0) {
      onEdit?.();
      if (value > max) onClamped?.();
      onCommit(Math.min(value, max));
    } else {
      setDraft(display);
    }
  };

  return (
    <input
      ref={inputRef}
      type="text"
      inputMode={decimal ? "decimal" : "numeric"}
      value={draft}
      onFocus={(event) => {
        event.currentTarget.dataset.cartUndo = "true";
        event.target.select();
      }}
      onChange={(event) => {
        event.currentTarget.dataset.cartUndo = "false";
        onEdit?.();
        setDraft(event.target.value.replace(/[^\d.,]/g, ""));
      }}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          commit();
          const input = event.currentTarget;
          window.setTimeout(() => input.select(), 0);
        } else if (event.key === "Escape") {
          // Batalkan ketikan tanpa blur: fokus & seleksi tetap di input ini,
          // dan nilai kembali ke qty semula tanpa commit.
          event.stopPropagation();
          const input = event.currentTarget;
          setDraft(display);
          input.dataset.cartUndo = "true";
          onEdit?.();
          window.setTimeout(() => input.select(), 0);
        }
      }}
      aria-label={`Jumlah ${label} (${unit}), maksimal ${formatNumber(max, decimal ? 2 : 0)}`}
      aria-invalid={invalid ? true : undefined}
      aria-describedby={describedBy}
      className={[
        "h-11 w-12 bg-transparent text-center text-[16px] font-bold tabular focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-[-2px] focus-visible:outline-brand",
        invalid ? "border border-danger text-danger" : "",
      ].join(" ")}
    />
  );
}

const iconButton =
  "grid size-11 shrink-0 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent";

export default function CartPanel({
  lines,
  subtotal,
  discountTotal,
  orderDiscountAmount,
  orderDiscount,
  total,
  itemCount,
  activeBillName = null,
  updatingBill = false,
  onLeaveBill,
  onClear,
  onIncrease,
  onDecrease,
  onSetQuantity,
  onClamped,
  onFractionRejected,
  onEditDiscount,
  onEditModifiers,
  hasModifiers,
  onEditOrderDiscount,
  onSaveBill,
  onPay,
  variant = "panel",
  onCloseSheet,
  onLineRemoved,
}: CartPanelProps) {
  const qtyRefs = useRef(new Map<string, HTMLInputElement>());
  const rowRefs = useRef(new Map<string, HTMLLIElement>());
  const previousQuantities = useRef(new Map(lines.map((line) => [cartLineKey(line), line.qty])));
  const [highlightedId, setHighlightedId] = useState<string | null>(null);
  const highlightTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(highlightTimer.current), []);
  // F9: tanda tolak pecahan hanya di baris yang bersangkutan, hilang sendiri.
  const [fractionNotice, setFractionNotice] = useState<{ productId: string; unit: string } | null>(null);
  const fractionTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(fractionTimer.current), []);

  const showFractionNotice = (productId: string, unit: string) => {
    window.clearTimeout(fractionTimer.current);
    setFractionNotice({ productId, unit });
    fractionTimer.current = window.setTimeout(() => setFractionNotice(null), 3000);
  };
  const dismissFractionNotice = (productId: string) => {
    if (fractionNotice?.productId !== productId) return;
    window.clearTimeout(fractionTimer.current);
    setFractionNotice(null);
  };

  useEffect(() => {
    const changed = lines.find((line) => previousQuantities.current.get(cartLineKey(line)) !== line.qty);
    previousQuantities.current = new Map(lines.map((line) => [cartLineKey(line), line.qty]));
    if (!changed) return;
    const changedKey = cartLineKey(changed);
    const row = rowRefs.current.get(changedKey);
    // Panel desktop tetap terpasang di HP, tetapi tidak boleh menggulir halaman.
    if (!row || row.getClientRects().length === 0) return;
    row.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    setHighlightedId(changedKey);
    window.clearTimeout(highlightTimer.current);
    highlightTimer.current = window.setTimeout(() => setHighlightedId(null), 600);
  }, [lines]);

  const openBillCount = useOpenBillCount();
  const compact = variant === "panel";
  const empty = lines.length === 0;
  const hasDiscount = discountTotal > 0 || orderDiscountAmount > 0;
  const orderDiscountLabel = `${orderDiscount?.type === "percent" ? `${formatNumber(orderDiscount.value, 2)}% · ` : ""}−${formatRupiah(orderDiscountAmount)}`;

  const removeLine = (lineKey: string) => {
    const index = lines.findIndex((line) => cartLineKey(line) === lineKey);
    onDecrease(lineKey);
    window.setTimeout(() => {
      const next = lines[index + 1] ?? lines[index - 1];
      if (next) qtyRefs.current.get(cartLineKey(next))?.focus();
      else onLineRemoved?.(lineKey);
    }, 0);
  };

  return (
    <aside
      aria-label="Pesanan"
      className={[
        "flex min-h-0 flex-col bg-surface",
        variant === "panel"
          ? "border border-line lg:sticky lg:top-[84px] lg:h-[calc(100dvh-108px)]"
          : "h-full",
      ].join(" ")}
    >
      <div className="flex items-center justify-between gap-2 border-b border-line py-2 pl-4 pr-2">
        <div className="min-w-0">
          <h2 tabIndex={variant === "sheet" ? -1 : undefined} className="text-[18px] font-bold leading-tight outline-none">Pesanan</h2>
          <p className="text-[14px] text-muted tabular" aria-live="polite">
            {empty ? "Belum ada barang" : `${formatNumber(itemCount)} barang · ${lines.length} produk`}
          </p>
        </div>

        <div className="flex shrink-0 items-center">
          {/* Jalan pulang ke bill tersimpan: tenang (meta), hanya bila ada. */}
          {openBillCount > 0 && (
            <Link
              to="/open-bill"
              className="inline-flex h-11 items-center gap-1.5 rounded-[6px] px-2 text-[13px] font-medium text-muted tabular transition-colors hover:bg-surface-muted hover:text-foreground"
            >
              <ReceiptText className="size-4" aria-hidden />
              {formatNumber(openBillCount)} Open Bill
            </Link>
          )}
          {!empty && variant === "panel" && (
            <button
              type="button"
              onClick={onClear}
              className={[iconButton, "hover:bg-danger-soft hover:text-danger"].join(" ")}
              aria-label="Kosongkan pesanan"
              title="Kosongkan pesanan"
            >
              <Trash2 className="size-5" />
            </button>
          )}
          {variant === "sheet" && onCloseSheet && (
            <>
              <button
                type="button"
                onClick={onCloseSheet}
                className={iconButton}
                aria-label="Tutup pesanan"
              >
                <X className="size-5" />
              </button>
            </>
          )}
        </div>
      </div>

      {activeBillName !== null && (
        <div className="flex items-center gap-2 border-b border-line bg-brand-soft py-1.5 pl-4 pr-2">
          <ReceiptText className="size-4 shrink-0 text-brand" aria-hidden />
          <p className="min-w-0 flex-1 truncate text-[14px] font-semibold text-brand">
            Open Bill {activeBillName || "tanpa nama"}
          </p>
          {onLeaveBill && (
            <button
              type="button"
              onClick={onLeaveBill}
              className="h-11 shrink-0 rounded-[6px] px-2.5 text-[14px] font-semibold text-brand underline underline-offset-4 hover:bg-brand/10"
            >
              Keluar dari Open Bill
            </button>
          )}
        </div>
      )}

      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto">
        {empty ? (
          <div className="grid h-full min-h-48 place-items-center px-6 py-10 text-center">
            <div>
              <p className="text-[16px] font-semibold">Pesanan masih kosong</p>
              <p className="mx-auto mt-1 max-w-60 text-[14px] leading-relaxed text-muted">
                Ketuk produk atau scan barcode untuk mulai mencatat.
              </p>
            </div>
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {lines.map((line) => {
              const { product, qty, discount } = line;
              const lineKey = cartLineKey(line);
              // Stok dibagi dengan baris lain produk yang sama (beda topping).
              const maxQty = product.stock - productQtyInLines(lines, product.id, lineKey);
              const atStockLimit = qty >= maxQty;
              const toppingLabel = modifiersInlineLabel(line.modifiers);
              const gross = lineGross(line);
              const itemDiscount = lineDiscountAmount(line);
              const net = lineNet(line);
              // Satuan pecahan baru dihapus saat di langkah terkecil (mis. 0,5 kg).
              const lastOne = isMinQty(qty, product.unit);
              const fractionInvalid = fractionNotice?.productId === lineKey;
              const fractionErrorId = `qty-fraction-${lineKey.replace(/[^a-zA-Z0-9-]/g, "-")}`;

              return (
                <li
                  key={lineKey}
                  ref={(node) => {
                    if (node) rowRefs.current.set(lineKey, node);
                    else rowRefs.current.delete(lineKey);
                  }}
                  className={`py-2.5 pl-4 pr-2 motion-reduce:transition-none ${highlightedId === lineKey ? "bg-brand-soft" : "transition-colors duration-600"}`}
                >
                  <div className="flex items-start justify-between gap-3 pr-2">
                    <div className="min-w-0">
                      <p className="text-[15px] font-semibold leading-snug">{product.name}</p>
                      {onEditModifiers && (toppingLabel !== "" || hasModifiers?.(product)) ? (
                        // Seluruh baris topping jadi target sentuh ≥ 44px. Produk bergrup tanpa
                        // pilihan (mis. hanya grup opsional) tetap bisa dipilih lewat "Pilih topping".
                        <button
                          type="button"
                          onClick={(event) => onEditModifiers(lineKey, event.currentTarget)}
                          aria-label={
                            toppingLabel
                              ? `Ubah pilihan ${product.name}: ${toppingLabel}`
                              : `Pilih topping ${product.name}`
                          }
                          className="-mx-1 flex min-h-11 items-center rounded-[4px] px-1 text-left text-[13px] leading-snug text-foreground/85 hover:bg-surface-muted"
                        >
                          <span>
                            {toppingLabel}
                            {toppingLabel ? " " : ""}
                            <span className="font-semibold text-brand underline underline-offset-2">
                              {toppingLabel ? "Ubah" : "Pilih topping"}
                            </span>
                          </span>
                        </button>
                      ) : (
                        toppingLabel !== "" && (
                          <p className="text-[13px] leading-snug text-foreground/85">{toppingLabel}</p>
                        )
                      )}
                      <p className="text-[13px] text-muted tabular">
                        {formatRupiah(lineUnitPrice(line))} × {formatNumber(qty, 2)} {product.unit}
                      </p>
                      {itemDiscount > 0 && (
                        <p className="text-[13px] font-semibold text-success tabular">
                          Potongan{" "}
                          {discount?.type === "percent" ? `${formatNumber(discount.value, 2)}% ` : ""}
                          −{formatRupiah(itemDiscount)}
                        </p>
                      )}
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-[16px] font-bold tabular">{formatRupiah(net)}</p>
                      {itemDiscount > 0 && (
                        <p className="text-[13px] text-muted line-through tabular">
                          {formatRupiah(gross)}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="mt-1 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="inline-flex items-center rounded-[6px] border border-line">
                        <button
                          type="button"
                          onClick={() => (lastOne ? removeLine(lineKey) : onDecrease(lineKey))}
                          className={[
                            iconButton,
                            lastOne ? "hover:bg-danger-soft hover:text-danger" : "",
                          ].join(" ")}
                          aria-label={
                            lastOne ? `Hapus ${product.name} dari pesanan` : `Kurangi jumlah ${product.name}`
                          }
                          title={lastOne ? "Hapus" : "Kurangi"}
                        >
                          {lastOne ? (
                            <Trash2 className="size-[18px]" />
                          ) : (
                            <Minus className="size-[18px]" strokeWidth={2.4} />
                          )}
                        </button>
                        <QtyInput
                          qty={qty}
                          unit={product.unit}
                          max={Math.max(qty, maxQty)}
                          label={product.name}
                          invalid={fractionInvalid}
                          describedBy={fractionInvalid ? fractionErrorId : undefined}
                          onEdit={() => dismissFractionNotice(lineKey)}
                          onCommit={(value) => onSetQuantity(lineKey, value)}
                          onClamped={() => onClamped?.(product.name, product.stock, product.unit)}
                          onRejectFraction={() => {
                            showFractionNotice(lineKey, product.unit);
                            onFractionRejected?.(product.name, product.unit);
                          }}
                          inputRef={(node) => {
                            if (node) qtyRefs.current.set(lineKey, node);
                            else qtyRefs.current.delete(lineKey);
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => onIncrease(lineKey)}
                          disabled={atStockLimit}
                          className={iconButton}
                          aria-label={`Tambah jumlah ${product.name}`}
                          title={atStockLimit ? "Stok tidak mencukupi" : "Tambah"}
                        >
                          <Plus className="size-[18px]" strokeWidth={2.4} />
                        </button>
                      </div>
                      {fractionInvalid && (
                        <p
                          id={fractionErrorId}
                          className="mt-1 text-[13px] font-semibold leading-tight text-danger"
                        >
                          Barang {product.unit} tidak bisa pecahan.
                        </p>
                      )}
                    </div>

                    {atStockLimit && (
                      <span className="text-[13px] font-semibold text-warning">Maks. stok</span>
                    )}

                    <button
                      type="button"
                      onClick={() => onEditDiscount(lineKey)}
                      className={[
                        "inline-flex h-11 items-center gap-1.5 rounded-[6px] px-2.5 text-[14px] font-semibold transition-colors",
                        itemDiscount > 0
                          ? "text-success hover:bg-success-soft"
                          : "text-muted hover:bg-surface-muted hover:text-foreground",
                      ].join(" ")}
                      aria-label={`Atur diskon ${product.name}`}
                    >
                      <Tag className="size-4" aria-hidden />
                      {itemDiscount > 0 ? "Ubah diskon" : "Diskon"}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {!empty && variant === "sheet" && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex min-h-11 items-center gap-2 rounded-[6px] px-4 text-[14px] font-semibold text-muted hover:bg-danger-soft hover:text-danger"
          >
            <Trash2 className="size-4" aria-hidden />
            Kosongkan pesanan
          </button>
        )}
      </div>

      {compact && (
        <div className="hidden shrink-0 border-t border-line px-4 pb-2 pt-2 [@media(max-height:820px)]:block">
          <dl className="text-[13px]">
            {hasDiscount && (
              <div className="flex min-h-5 items-center justify-between gap-3 text-muted">
                <dt>Subtotal</dt>
                <dd className="font-semibold text-foreground tabular">{formatRupiah(subtotal)}</dd>
              </div>
            )}
            {/* Kaki ringkas (layar ≤820px): baris sama dengan kaki lengkap, hanya
                lebih rapat. Tombol ini membuka diskon PESANAN, jadi label & nominalnya
                hanya diskon pesanan; diskon barang punya baris 20px sendiri agar
                Subtotal − diskon = Total tetap terbaca. */}
            {discountTotal > 0 && (
              <div className="flex min-h-5 items-center justify-between gap-3 text-muted">
                <dt>Diskon barang</dt>
                <dd className="font-semibold text-success tabular">−{formatRupiah(discountTotal)}</dd>
              </div>
            )}
            <button
              type="button"
              onClick={onEditOrderDiscount}
              disabled={empty}
              className="-mx-2 flex h-11 w-[calc(100%+1rem)] items-center justify-between gap-2 rounded-[6px] px-2 text-left transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
            >
              <span className="inline-flex items-center gap-1.5 font-medium text-muted">
                <Tag className="size-4 text-muted" aria-hidden />
                Diskon pesanan
              </span>
              <span
                className={[
                  "font-semibold tabular",
                  orderDiscountAmount > 0 ? "text-success" : "text-brand",
                ].join(" ")}
              >
                {orderDiscountAmount > 0 ? orderDiscountLabel : "Tambah"}
              </span>
            </button>
          </dl>
          <div className="mt-1 flex items-end justify-between gap-2">
            <span className="pb-2 text-[16px] font-semibold">Total</span>
            <span className={`text-[clamp(2rem,3.4vw,2.5rem)] font-bold leading-none tabular ${empty ? "" : "garis-dua"}`}>{formatRupiah(total)}</span>
          </div>
          <div className="mt-2 grid grid-cols-[minmax(0,1.15fr)_minmax(0,1.4fr)] gap-2">
            <button type="button" onClick={onSaveBill} disabled={empty}
              aria-label={updatingBill ? "Perbarui Open Bill" : "Simpan Open Bill"}
              className="min-h-14 whitespace-nowrap rounded-[6px] border border-line px-1.5 text-[14px] font-semibold leading-tight hover:bg-surface-muted disabled:opacity-45">
              {updatingBill ? "Perbarui Open Bill" : "Simpan Open Bill"}
            </button>
            <button type="button" onClick={onPay} disabled={empty} data-pay-trigger
              className="flex h-14 items-center justify-between gap-2 rounded-[6px] bg-brand px-4 text-[18px] font-bold text-on-brand hover:bg-brand-strong disabled:bg-surface-muted disabled:text-muted">
              Bayar <kbd className="rounded-[4px] border border-current/40 px-1.5 text-[12px] font-semibold">F9</kbd>
            </button>
          </div>
        </div>
      )}
      <div className={`border-t border-line px-4 pb-4 pt-2 ${compact ? "[@media(max-height:820px)]:hidden" : ""}`}>
        <dl className="text-[14px]">
          {hasDiscount && (
            <div className="flex min-h-8 items-center justify-between gap-3 text-muted">
              <dt>Subtotal</dt>
              <dd className="font-semibold text-foreground tabular">{formatRupiah(subtotal)}</dd>
            </div>
          )}
          {discountTotal > 0 && (
            <div className="flex min-h-8 items-center justify-between gap-3 text-muted">
              <dt>Diskon barang</dt>
              <dd className="font-semibold text-success tabular">−{formatRupiah(discountTotal)}</dd>
            </div>
          )}
          <div>
            <button
              type="button"
              onClick={onEditOrderDiscount}
              disabled={empty}
              className="-mx-2 flex h-11 w-[calc(100%+1rem)] items-center justify-between gap-2 rounded-[6px] px-2 text-left transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent"
            >
              <span className="inline-flex items-center gap-1.5 font-medium text-muted">
                <Tag className="size-4 text-muted" aria-hidden />
                Diskon pesanan
              </span>
              <span
                className={[
                  "font-semibold tabular",
                  orderDiscountAmount > 0 ? "text-success" : "text-brand",
                ].join(" ")}
              >
                {orderDiscountAmount > 0 ? orderDiscountLabel : "Tambah"}
              </span>
            </button>
          </div>
        </dl>

        <div className="mt-1 flex items-end justify-between gap-3">
          <span className="pb-2 text-[16px] font-semibold">Total</span>
          <span
            className={[
              "text-[clamp(2rem,3.4vw,2.5rem)] font-bold leading-none tabular",
              empty ? "" : "garis-dua",
            ].join(" ")}
          >
            {formatRupiah(total)}
          </span>
        </div>

        <button
          type="button"
          onClick={onPay}
          disabled={empty}
          data-pay-trigger
          className="mt-4 flex h-14 w-full items-center justify-between gap-3 rounded-[6px] bg-brand px-5 text-[18px] font-bold text-on-brand transition-colors hover:bg-brand-strong disabled:cursor-not-allowed disabled:bg-surface-muted disabled:text-muted disabled:hover:bg-surface-muted"
        >
          <span className="tabular">{empty ? "Bayar" : `Bayar ${formatRupiah(total)}`}</span>
          <kbd className="hidden rounded-[4px] border border-current/40 px-1.5 text-[12px] font-semibold opacity-80 sm:inline">
            F9
          </kbd>
        </button>

        <button
          type="button"
          onClick={onSaveBill}
          disabled={empty}
          className="mt-2 h-11 w-full rounded-[6px] border border-line text-[15px] font-semibold text-foreground transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-45"
        >
          {updatingBill ? "Perbarui Open Bill" : "Simpan Open Bill"}
        </button>
      </div>
    </aside>
  );
}
