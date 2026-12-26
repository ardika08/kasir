import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { Check, Loader2, Minus, Plus, SlidersHorizontal, WifiOff, X } from "lucide-react";
import type { ModifierGroup, SelectedModifier } from "../../data/modifiers";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import {
  allowsDecimalQty,
  isRejectedFraction,
  normalizeQty,
  parseQtyInput,
} from "../../lib/cart";
import { formatNumber, formatRupiah } from "../../lib/format";
import {
  buildSelection,
  defaultSelection,
  effectiveMax,
  isRequiredGroup,
  isSingleChoice,
  modifiersTotal,
  selectionRuleText,
  validateSelection,
} from "../../lib/modifiers";
import { lockBodyScroll } from "../../lib/scroll-lock";
import { ApiError } from "../../lib/api";

export type ModifierAvailabilityControl = {
  online: boolean;
  onToggle: (optionId: string, isAvailable: boolean) => Promise<void>;
};

type ModifierPickerProps = {
  productName: string;
  basePrice: number;
  unit: string;
  groups: ModifierGroup[];
  /** Mode ubah: snapshot pilihan baris yang sedang diedit. */
  initialModifiers?: SelectedModifier[];
  initialQty: number;
  /** Qty maksimal (sisa stok setelah baris lain produk yang sama). */
  maxQty: number;
  /** Kartu produk pemicu: panel menempel padanya di layar ≥ md. */
  anchor?: HTMLElement | null;
  submitLabel: string;
  /** "buyer" = katalog publik: selalu lembar bawah di HP, dialog tengah di layar lebar. */
  variant?: "pos" | "buyer";
  /** Kasir: tombol kecil untuk menandai opsi habis/tersedia (online saja). */
  availability?: ModifierAvailabilityControl;
  onSubmit: (modifiers: SelectedModifier[], qty: number) => void;
  onClose: () => void;
};

const DESKTOP_QUERY = "(min-width: 768px)";
/** Jeda antar tombol (ms) di bawah ini = ketikan mesin (scanner barcode USB). */
const BURST_GAP_MS = 40;
/** Setelah burst terdeteksi, ketikan berikutnya diabaikan selama jendela ini. */
const BURST_HOLD_MS = 150;
const PANEL_WIDTH = 380;
const VIEWPORT_MARGIN = 8;

function useIsDesktop(): boolean {
  const [desktop, setDesktop] = useState(() =>
    typeof window === "undefined" ? true : window.matchMedia(DESKTOP_QUERY).matches,
  );
  useEffect(() => {
    const media = window.matchMedia(DESKTOP_QUERY);
    const handle = () => setDesktop(media.matches);
    media.addEventListener("change", handle);
    return () => media.removeEventListener("change", handle);
  }, []);
  return desktop;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

/**
 * Panel "Pilih Topping". Popover yang menempel ke kartu produk di tablet/desktop,
 * lembar bawah di HP. Fokus terkunci, Esc menutup, Enter menambah bila pilihan sah.
 */
export default function ModifierPicker({
  productName,
  basePrice,
  unit,
  groups,
  initialModifiers,
  initialQty,
  maxQty,
  anchor,
  submitLabel,
  variant = "pos",
  availability,
  onSubmit,
  onClose,
}: ModifierPickerProps) {
  const desktop = useIsDesktop();
  const titleId = useId();
  const panelRef = useFocusTrap<HTMLDivElement>();
  const bodyRef = useRef<HTMLDivElement>(null);
  const submitRef = useRef<HTMLButtonElement>(null);

  const knownOptionIds = useMemo(
    () => new Set(groups.flatMap((group) => group.options.map((option) => option.id))),
    [groups],
  );
  // Snapshot lama yang opsinya sudah dihapus dari toko: tetap ikut kecuali dilepas.
  const [orphans, setOrphans] = useState<SelectedModifier[]>(() =>
    (initialModifiers ?? []).filter((modifier) => !knownOptionIds.has(modifier.optionId)),
  );
  const [selected, setSelected] = useState<Set<string>>(() =>
    initialModifiers
      ? new Set(initialModifiers.map((modifier) => modifier.optionId).filter((id) => knownOptionIds.has(id)))
      : defaultSelection(groups),
  );
  const decimal = allowsDecimalQty(unit);
  const safeMax = Math.max(0, maxQty);
  const [qty, setQty] = useState(() => normalizeQty(Math.min(Math.max(initialQty, 0), safeMax), unit) || Math.min(1, safeMax));
  const [qtyDraft, setQtyDraft] = useState(() => formatNumber(qty, decimal ? 2 : 0));
  // Qty pengali (mis. "24*kopi") dipotong stok: beri tahu kasir sejak panel dibuka.
  const [qtyNotice, setQtyNotice] = useState<string | null>(() =>
    initialQty > safeMax ? `Stok tersisa ${formatNumber(safeMax, 2)} ${unit}.` : null,
  );
  const [scanHint, setScanHint] = useState(false);
  const [showIssues, setShowIssues] = useState(false);
  const [manageMode, setManageMode] = useState(false);
  const [busyOption, setBusyOption] = useState<string | null>(null);
  const [availabilityError, setAvailabilityError] = useState<string | null>(null);
  const [style, setStyle] = useState<CSSProperties>({ visibility: "hidden" });

  const layerRef = useRef({ manageMode });
  layerRef.current = { manageMode };

  useEffect(() => setQtyDraft(formatNumber(qty, decimal ? 2 : 0)), [qty, decimal]);

  // Opsi yang baru ditandai habis (oleh kasir/perangkat lain) dilepas dari pilihan.
  // Mode ubah mempertahankan opsi habis yang memang sudah ada di baris.
  const initialIds = useMemo(
    () => new Set((initialModifiers ?? []).map((modifier) => modifier.optionId)),
    [initialModifiers],
  );
  useEffect(() => {
    setSelected((current) => {
      let changed = false;
      const next = new Set<string>();
      for (const id of current) {
        const option = groups.flatMap((group) => group.options).find((candidate) => candidate.id === id);
        if (!option || (!option.isAvailable && !initialIds.has(id))) {
          changed = true;
          continue;
        }
        next.add(id);
      }
      return changed ? next : current;
    });
  }, [groups, initialIds]);

  const orphanCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const orphan of orphans) counts.set(orphan.groupId, (counts.get(orphan.groupId) ?? 0) + 1);
    return counts;
  }, [orphans]);

  const issues = useMemo(() => {
    const effective = new Set(selected);
    const base = validateSelection(groups, effective, productName);
    // Snapshot lama di grup yang sama ikut dihitung sebagai pilihan.
    const filtered = base.filter((issue) => {
      const extra = orphanCounts.get(issue.groupId) ?? 0;
      if (extra === 0) return true;
      const group = groups.find((candidate) => candidate.id === issue.groupId);
      if (!group) return true;
      const count = group.options.filter((option) => selected.has(option.id)).length + extra;
      return count < Math.min(group.minSelect, effectiveMax(group)) || count > effectiveMax(group);
    });
    // Snapshot lama + pilihan baru melebihi batas grup (mis. grup pilih-1).
    for (const group of groups) {
      const extra = orphanCounts.get(group.id) ?? 0;
      if (extra === 0 || filtered.some((issue) => issue.groupId === group.id)) continue;
      const count = group.options.filter((option) => selected.has(option.id)).length + extra;
      if (count > effectiveMax(group)) {
        filtered.push({
          groupId: group.id,
          kind: "max",
          message: `Pilihan "${group.name}" maksimal ${effectiveMax(group)}. Lepas pilihan sebelumnya.`,
        });
      }
    }
    return filtered;
  }, [groups, selected, productName, orphanCounts]);

  const selection = useMemo(() => [...buildSelection(groups, selected), ...orphans], [groups, selected, orphans]);
  const unitPrice = basePrice + modifiersTotal(selection);
  const lineTotal = Math.round(unitPrice * qty);
  const valid = issues.length === 0 && qty > 0 && qty <= safeMax;

  /* ---------- posisi ---------- */
  const popover = desktop && variant === "pos" && Boolean(anchor);
  const applyStyle = useCallback((next: CSSProperties) => {
    setStyle((current) => (JSON.stringify(current) === JSON.stringify(next) ? current : next));
  }, []);

  const place = useCallback(() => {
    if (!desktop) {
      applyStyle({});
      return;
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(PANEL_WIDTH, vw - VIEWPORT_MARGIN * 2);
    // Tinggi alami = semua bagian panel (header, banner mode, isi utuh, footer) + border.
    const panel = panelRef.current;
    const natural =
      (panel
        ? Array.from(panel.children).reduce(
            (sum, child) =>
              sum + (child === bodyRef.current ? child.scrollHeight : (child as HTMLElement).offsetHeight),
            0,
          )
        : 0) + 2;
    const rect = popover && anchor?.isConnected ? anchor.getBoundingClientRect() : null;

    if (!rect) {
      const maxHeight = vh - VIEWPORT_MARGIN * 2;
      const height = Math.min(natural, maxHeight);
      applyStyle({
        width,
        left: (vw - width) / 2,
        top: clamp(vh * 0.1, VIEWPORT_MARGIN, vh - VIEWPORT_MARGIN - height),
        maxHeight,
      });
      return;
    }

    const gap = 4;
    const below = vh - rect.bottom - gap - VIEWPORT_MARGIN;
    const above = rect.top - gap - VIEWPORT_MARGIN;
    let top: number;
    let maxHeight: number;
    if (below >= natural) {
      top = rect.bottom + gap;
      maxHeight = below;
    } else if (above >= natural) {
      maxHeight = above;
      top = rect.top - gap - natural;
    } else {
      // Tidak muat utuh di atas/bawah kartu: geser naik menutupi kartu agar seluruh
      // panel terlihat (scroll dalam panel hanya bila lebih tinggi dari layar).
      maxHeight = vh - VIEWPORT_MARGIN * 2;
      top = clamp(rect.bottom + gap, VIEWPORT_MARGIN, vh - VIEWPORT_MARGIN - Math.min(natural, maxHeight));
    }
    applyStyle({
      width,
      left: clamp(rect.left, VIEWPORT_MARGIN, vw - width - VIEWPORT_MARGIN),
      top,
      maxHeight,
    });
  }, [anchor, desktop, popover, applyStyle, panelRef]);

  useLayoutEffect(() => {
    place();
  }, [place, groups, manageMode, showIssues, orphans.length, availabilityError]);

  useEffect(() => {
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [place]);

  /* ---------- siklus hidup ---------- */
  useEffect(() => {
    const release = lockBodyScroll();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      // Ada dialog lain di atas panel ini: biarkan Esc menutup itu saja.
      const modals = document.querySelectorAll('[aria-modal="true"]');
      if (modals[modals.length - 1] !== panelRef.current) return;
      event.preventDefault();
      if (layerRef.current.manageMode) {
        setManageMode(false);
        return;
      }
      onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      release();
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose, panelRef]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const panel = panelRef.current;
      if (!panel) return;
      // Fokus ke grup wajib pertama yang belum dipilih; selain itu ke tombol utama.
      const firstIssue = issues[0]?.groupId;
      const target =
        (firstIssue
          ? panel.querySelector<HTMLInputElement>(`[data-group="${firstIssue}"] input:not(:disabled)`)
          : null) ??
        (initialModifiers ? submitRef.current : null) ??
        panel.querySelector<HTMLInputElement>("input[data-option]:not(:disabled)") ??
        submitRef.current;
      target?.focus({ preventScroll: true });
    }, 0);
    return () => window.clearTimeout(timer);
    // Hanya saat dibuka.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ---------- aksi ---------- */
  const toggleOption = (group: ModifierGroup, optionId: string) => {
    setShowIssues(false);
    const groupOrphans = orphanCounts.get(group.id) ?? 0;
    if (isSingleChoice(group) && groupOrphans > 0 && !selected.has(optionId)) {
      // Pilih-1: pilihan baru menggantikan snapshot lama di grup yang sama.
      setOrphans((current) => current.filter((orphan) => orphan.groupId !== group.id));
    }
    setSelected((current) => {
      const next = new Set(current);
      if (isSingleChoice(group)) {
        const wasSelected = next.has(optionId);
        for (const option of group.options) next.delete(option.id);
        // Grup opsional pilih-1: ketuk lagi untuk melepas.
        if (!wasSelected || isRequiredGroup(group)) next.add(optionId);
        return next;
      }
      if (next.has(optionId)) {
        next.delete(optionId);
        return next;
      }
      const count = group.options.filter((option) => next.has(option.id)).length + groupOrphans;
      if (count >= effectiveMax(group)) return current;
      next.add(optionId);
      return next;
    });
  };

  const commitQtyDraft = (): number => {
    if (isRejectedFraction(qtyDraft, unit)) {
      setQtyNotice(`Barang ${unit} tidak bisa pecahan.`);
      setQtyDraft(formatNumber(qty, decimal ? 2 : 0));
      return qty;
    }
    const parsed = parseQtyInput(qtyDraft, unit);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setQtyDraft(formatNumber(qty, decimal ? 2 : 0));
      return qty;
    }
    const next = Math.min(parsed, safeMax);
    setQtyNotice(parsed > safeMax ? `Stok tersisa ${formatNumber(safeMax, 2)} ${unit}.` : null);
    setQty(next);
    return next;
  };

  const changeQty = (delta: number) => {
    setQtyNotice(null);
    setQty((current) => {
      const step = delta < 0 && decimal && current <= 1 ? 0.5 : 1;
      const next = normalizeQty(current + Math.sign(delta) * step, unit);
      if (next <= 0) return current;
      if (next > safeMax) {
        setQtyNotice(`Stok tersisa ${formatNumber(safeMax, 2)} ${unit}.`);
        return current;
      }
      return next;
    });
  };

  const submit = (qtyOverride?: number) => {
    const finalQty = qtyOverride ?? qty;
    if (issues.length > 0 || finalQty <= 0 || finalQty > safeMax) {
      setShowIssues(true);
      const firstIssue = issues[0]?.groupId;
      if (firstIssue) {
        panelRef.current
          ?.querySelector<HTMLInputElement>(`[data-group="${firstIssue}"] input:not(:disabled)`)
          ?.focus();
      }
      return;
    }
    onSubmit(selection, finalQty);
  };

  /* ---------- scanner USB / ketikan beruntun ---------- */
  const keyTiming = useRef({ last: 0, burstUntil: 0, fastRun: 0 });
  const pendingDigit = useRef<{ timer: number; run: () => void } | null>(null);
  const scanHintTimer = useRef<number | null>(null);
  const cancelPendingDigit = () => {
    if (pendingDigit.current !== null) {
      window.clearTimeout(pendingDigit.current.timer);
      pendingDigit.current = null;
    }
  };
  const showScanHint = () => {
    setScanHint(true);
    if (scanHintTimer.current !== null) window.clearTimeout(scanHintTimer.current);
    scanHintTimer.current = window.setTimeout(() => setScanHint(false), 4000);
  };
  useEffect(
    () => () => {
      if (pendingDigit.current !== null) window.clearTimeout(pendingDigit.current.timer);
      if (scanHintTimer.current !== null) window.clearTimeout(scanHintTimer.current);
    },
    [],
  );

  /**
   * Scanner barcode mengetik digit + Enter sangat cepat (< 40 ms per tombol). Saat panel
   * terbuka, ketikan seperti itu tidak boleh mengubah pilihan atau menekan tombol utama
   * (menambah barang yang salah); tampilkan petunjuk agar kasir menyelesaikan pilihan.
   * Kolom qty dikecualikan dari reset burst agar ketikan cepat manusia tetap terbaca;
   * hanya rangkaian ≥ 6 karakter cepat yang diakhiri Enter/Tab (≤ 150 ms) yang dianggap scan.
   */
  const handleKeyCapture = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const isEnter = event.key === "Enter";
    const isTab = event.key === "Tab";
    if (event.key.length !== 1 && !isEnter && !isTab) return;
    // Tombol ditahan (auto-repeat) tidak memilih opsi berulang / menambah berkali-kali.
    if (event.repeat && (/^[0-9]$/.test(event.key) || isEnter)) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    const target = event.target as HTMLElement | null;
    const inQty = target?.dataset?.qtyInput !== undefined;
    const now = performance.now();
    const timing = keyTiming.current;
    const gap = now - timing.last;

    if (isEnter || isTab) {
      // Scanner barcode bisa diakhiri Enter atau Tab: perlakukan sama untuk deteksi burst.
      const scannerBurst = gap <= BURST_HOLD_MS && timing.fastRun >= 6;
      timing.last = now;
      timing.fastRun = 0;
      if (scannerBurst) {
        timing.burstUntil = now + BURST_HOLD_MS;
        cancelPendingDigit();
        if (inQty) setQtyDraft(formatNumber(qty, decimal ? 2 : 0));
        showScanHint();
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (isTab) {
        // Tab biasa tetap berpindah fokus seperti semula.
        timing.burstUntil = 0;
        return;
      }
      // Enter setelah digit opsi tertunda: eksekusi digitnya, jangan dibatalkan diam-diam.
      if (pendingDigit.current !== null) {
        const pending = pendingDigit.current;
        pendingDigit.current = null;
        window.clearTimeout(pending.timer);
        pending.run();
        // Jangan submit memakai pilihan yang belum terbarui.
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      timing.burstUntil = 0;
      return;
    }

    const fast = gap < BURST_GAP_MS;
    timing.fastRun = fast ? timing.fastRun + 1 : 1;
    timing.last = now;

    if (inQty) {
      // Kolom qty: ketikan cepat manusia tetap masuk; burst scanner baru dikenali saat Enter/Tab.
      return;
    }

    if (fast) {
      timing.burstUntil = now + BURST_HOLD_MS;
      cancelPendingDigit();
      // Karakter pertama burst yang sempat masuk ke kolom qty dibatalkan.
      setQtyDraft(formatNumber(qty, decimal ? 2 : 0));
      showScanHint();
    }
    if (now < timing.burstUntil) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  const handlePanelKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (event.key === "Enter" && !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey) {
      if (manageMode) return;
      if (target.tagName === "BUTTON" || target.tagName === "TEXTAREA" || target.tagName === "A") return;
      event.preventDefault();
      if (target.dataset.qtyInput !== undefined) {
        const parsed = parseQtyInput(qtyDraft, unit);
        const overStock =
          !isRejectedFraction(qtyDraft, unit) && Number.isFinite(parsed) && parsed > safeMax;
        const nextQty = commitQtyDraft();
        // Qty di atas stok dipotong dulu + beri pemberitahuan; Enter berikutnya baru submit.
        if (overStock) return;
        submit(nextQty);
        return;
      }
      submit();
      return;
    }
    // Angka 1–9 memilih opsi ke-n di grup yang sedang difokus.
    if (/^[1-9]$/.test(event.key) && target.tagName === "INPUT" && target.dataset.option !== undefined) {
      const container = target.closest<HTMLElement>("[data-group]");
      const group = groups.find((candidate) => candidate.id === container?.dataset.group);
      const option = group?.options[Number(event.key) - 1];
      if (group && option && (option.isAvailable || selected.has(option.id))) {
        event.preventDefault();
        // Ditunda sebentar: bila tombol berikutnya datang < 40 ms (scanner), dibatalkan.
        const pressedAt = keyTiming.current.last;
        cancelPendingDigit();
        const run = () => {
          toggleOption(group, option.id);
          container
            ?.querySelector<HTMLInputElement>(`input[data-option="${option.id}"]`)
            ?.focus();
        };
        const timer = window.setTimeout(() => {
          if (pendingDigit.current?.timer !== timer) return;
          pendingDigit.current = null;
          if (keyTiming.current.last !== pressedAt) return;
          run();
        }, BURST_GAP_MS + 10);
        pendingDigit.current = { timer, run };
      }
    }
  };

  const toggleAvailability = async (optionId: string, next: boolean) => {
    if (!availability) return;
    if (!availability.online) {
      setAvailabilityError("Perlu internet untuk menandai habis/tersedia.");
      return;
    }
    setBusyOption(optionId);
    setAvailabilityError(null);
    try {
      await availability.onToggle(optionId, next);
    } catch (error) {
      setAvailabilityError(
        error instanceof ApiError && error.kind !== "offline" && error.kind !== "network" && error.message
          ? error.message
          : "Gagal menyimpan. Periksa koneksi lalu coba lagi.",
      );
    } finally {
      setBusyOption(null);
    }
  };

  // Masalah "tidak tersedia" & kelebihan pilihan selalu tampil; "belum dipilih" setelah mencoba.
  const visibleIssues = showIssues ? issues : issues.filter((issue) => issue.kind !== "min");
  const pendingRequired = issues.filter((issue) => issue.kind === "min");

  const panelClass = desktop
    ? [
        "fixed z-[61] flex flex-col overflow-hidden rounded-[8px] border border-line bg-surface",
        popover ? "shadow-[0_12px_32px_-12px_rgb(0_0_0/0.25)] dark:border-muted" : "",
      ].join(" ")
    : "flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-[10px] border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]";

  return (
    <div
      className={[
        "fixed inset-0 z-[60]",
        desktop ? (popover ? "" : "bg-black/45") : "flex items-end bg-black/45",
      ].join(" ")}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        style={desktop ? style : undefined}
        onKeyDownCapture={handleKeyCapture}
        onKeyDown={handlePanelKeyDown}
        className={panelClass}
      >
        <div className="flex shrink-0 items-start justify-between gap-2 border-b border-line py-2.5 pl-4 pr-2">
          <div className="min-w-0 pt-0.5">
            <h2 id={titleId} className="text-[16px] font-bold leading-snug">
              {productName}
            </h2>
            <p className="text-[13px] text-muted tabular">
              Harga dasar {formatRupiah(basePrice)}
              {decimal ? ` / ${unit}` : ""}
            </p>
          </div>
          <div className="flex shrink-0 items-center">
            {availability && (
              <button
                type="button"
                onClick={() => {
                  setAvailabilityError(null);
                  setManageMode((current) => !current);
                }}
                aria-pressed={manageMode}
                aria-label="Tandai pilihan habis atau tersedia"
                title="Tandai habis / tersedia"
                className={[
                  "grid size-11 place-items-center rounded-[6px] transition-colors",
                  manageMode ? "bg-brand-soft text-brand" : "text-muted hover:bg-surface-muted hover:text-foreground",
                ].join(" ")}
              >
                <SlidersHorizontal className="size-[18px]" aria-hidden />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pilihan"
              className="grid size-11 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            >
              <X className="size-5" />
            </button>
          </div>
        </div>

        {manageMode && (
          <div className="shrink-0 border-b border-line bg-brand-soft px-4 py-2 text-[13px] leading-snug">
            <p className="font-semibold text-brand">Tandai pilihan yang habis</p>
            {availability?.online === false ? (
              <p className="mt-0.5 flex items-start gap-1.5 font-medium text-warning">
                <WifiOff className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                Sedang offline. Menandai habis/tersedia perlu internet.
              </p>
            ) : (
              <p className="mt-0.5 text-muted">Perubahan langsung berlaku untuk semua kasir dan katalog.</p>
            )}
          </div>
        )}

        <div ref={bodyRef} className="scrollbar-thin min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {groups.map((group) => {
            const single = isSingleChoice(group);
            const required = isRequiredGroup(group);
            const max = effectiveMax(group);
            const count = group.options.filter((option) => selected.has(option.id)).length + (orphanCounts.get(group.id) ?? 0);
            const atMax = !single && count >= max;
            const groupTitleId = `${titleId}-g-${group.id}`;
            const ruleId = `${titleId}-r-${group.id}`;
            const issue = visibleIssues.find((candidate) => candidate.groupId === group.id);

            return (
              <section key={group.id} className="border-b border-line last:border-b-0">
                <div className="flex items-baseline justify-between gap-2 px-4 pb-1 pt-3">
                  <h3 id={groupTitleId} className="text-[15px] font-bold leading-tight">
                    {group.name}
                  </h3>
                  <p id={ruleId} className="shrink-0 text-[13px] text-muted">
                    {required && <span className="font-semibold text-foreground">Wajib · </span>}
                    {selectionRuleText(group)}
                  </p>
                </div>
                {issue && (
                  <p className="px-4 pb-1 text-[13px] font-semibold text-danger" role={showIssues ? "alert" : undefined}>
                    {issue.message}
                  </p>
                )}
                {atMax && !manageMode && (
                  <p className="px-4 pb-1 text-[13px] text-muted">Maksimal {max} dipilih. Lepas satu untuk mengganti.</p>
                )}
                <div
                  role={single ? "radiogroup" : "group"}
                  aria-labelledby={groupTitleId}
                  aria-describedby={ruleId}
                  aria-required={single && required ? true : undefined}
                  data-group={group.id}
                  className="pb-1.5"
                >
                  {group.options.map((option) => {
                    const checked = selected.has(option.id);
                    const soldOut = !option.isAvailable;
                    const disabled = (soldOut && !checked) || (atMax && !checked);

                    if (manageMode) {
                      const busy = busyOption === option.id;
                      return (
                        <div key={option.id} className="flex min-h-11 items-center gap-3 px-4 py-1">
                          <span className={`min-w-0 flex-1 text-[15px] ${soldOut ? "text-muted" : ""}`}>
                            {option.name}
                          </span>
                          {busy && <Loader2 className="size-4 animate-spin text-muted" aria-hidden />}
                          <button
                            type="button"
                            onClick={() => void toggleAvailability(option.id, soldOut)}
                            disabled={busy}
                            aria-label={`${option.name}: ${soldOut ? "habis, tandai tersedia" : "tersedia, tandai habis"}`}
                            className={[
                              "h-11 min-w-[104px] rounded-[6px] border px-3 text-[14px] font-semibold transition-colors disabled:opacity-60",
                              soldOut
                                ? "border-danger/40 text-danger hover:bg-danger-soft"
                                : "border-line text-foreground hover:bg-surface-muted",
                            ].join(" ")}
                          >
                            {soldOut ? "Habis" : "Tersedia"}
                          </button>
                        </div>
                      );
                    }

                    return (
                      <label
                        key={option.id}
                        className={[
                          "flex min-h-11 items-center gap-3 px-4 py-1.5 transition-colors",
                          disabled ? "cursor-not-allowed" : "cursor-pointer hover:bg-surface-muted",
                          checked ? "bg-brand-soft hover:bg-brand-soft" : "",
                        ].join(" ")}
                      >
                        <input
                          type={single ? "radio" : "checkbox"}
                          name={single ? `${titleId}-${group.id}` : undefined}
                          data-option={option.id}
                          checked={checked}
                          disabled={disabled}
                          onChange={() => toggleOption(group, option.id)}
                          onClick={(event) => {
                            // Radio yang sudah terpilih tidak memicu onChange; pakai klik
                            // untuk melepas pilihan di grup opsional pilih-1.
                            if (single && checked && !required) {
                              event.preventDefault();
                              toggleOption(group, option.id);
                            }
                          }}
                          className="peer sr-only"
                        />
                        <span
                          aria-hidden
                          className={[
                            "grid size-5 shrink-0 place-items-center border-[1.5px] transition-colors",
                            "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand",
                            single ? "rounded-full" : "rounded-[4px]",
                            checked
                              ? "border-brand bg-brand text-on-brand"
                              : disabled
                                ? "border-muted/40"
                                : "border-muted",
                          ].join(" ")}
                        >
                          {checked &&
                            (single ? (
                              <span className="size-2 rounded-full bg-on-brand" />
                            ) : (
                              <Check className="size-3.5" strokeWidth={3.5} />
                            ))}
                        </span>
                        <span
                          className={[
                            "min-w-0 flex-1 text-[15px] leading-snug",
                            soldOut || disabled ? "text-muted" : "text-foreground",
                            checked ? "font-semibold" : "",
                          ].join(" ")}
                        >
                          {option.name}
                        </span>
                        {soldOut ? (
                          <span className="shrink-0 text-[13px] font-semibold text-danger">Habis</span>
                        ) : option.price > 0 ? (
                          <span className={`shrink-0 text-[14px] font-bold tabular ${disabled ? "text-muted" : "text-brand"}`}>
                            +{formatRupiah(option.price)}
                          </span>
                        ) : null}
                      </label>
                    );
                  })}
                </div>
              </section>
            );
          })}

          {orphans.length > 0 && !manageMode && (
            <section className="border-t border-line px-4 py-3">
              <h3 className="text-[14px] font-bold">Pilihan sebelumnya</h3>
              <p className="text-[13px] text-muted">Sudah tidak ada di daftar toko, tetap tercatat di pesanan ini.</p>
              <ul className="mt-1">
                {orphans.map((orphan) => (
                  <li key={orphan.optionId} className="flex min-h-11 items-center justify-between gap-2">
                    <span className="text-[15px]">
                      {orphan.optionName}
                      {orphan.price > 0 && <span className="text-muted tabular"> +{formatRupiah(orphan.price)}</span>}
                    </span>
                    <button
                      type="button"
                      onClick={() => setOrphans((current) => current.filter((item) => item.optionId !== orphan.optionId))}
                      className="h-11 rounded-[6px] px-2.5 text-[14px] font-semibold text-muted hover:bg-danger-soft hover:text-danger"
                    >
                      Lepas
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <div className="shrink-0 border-t border-line px-4 pb-3 pt-2.5">
          {manageMode ? (
            <>
              {availabilityError && (
                <p className="mb-2 text-[13px] font-semibold text-danger" role="alert">
                  {availabilityError}
                </p>
              )}
              <button
                type="button"
                onClick={() => setManageMode(false)}
                className="h-12 w-full rounded-[6px] border border-line text-[15px] font-semibold hover:bg-surface-muted"
              >
                Selesai
              </button>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="inline-flex items-center rounded-[6px] border border-line">
                    <button
                      type="button"
                      onClick={() => changeQty(-1)}
                      disabled={qty <= (decimal ? 0.5 : 1)}
                      aria-label={`Kurangi jumlah ${productName}`}
                      className="grid size-11 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
                    >
                      <Minus className="size-[18px]" strokeWidth={2.4} />
                    </button>
                    <input
                      type="text"
                      inputMode={decimal ? "decimal" : "numeric"}
                      data-qty-input
                      value={qtyDraft}
                      onFocus={(event) => event.currentTarget.select()}
                      onChange={(event) => {
                        setQtyNotice(null);
                        setQtyDraft(event.target.value.replace(/[^\d.,]/g, ""));
                      }}
                      onBlur={() => commitQtyDraft()}
                      aria-label={`Jumlah ${productName} (${unit}), maksimal ${formatNumber(safeMax, decimal ? 2 : 0)}`}
                      aria-describedby={qtyNotice ? `${titleId}-qty` : undefined}
                      className="h-11 w-12 bg-transparent text-center text-[16px] font-bold tabular focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand"
                    />
                    <button
                      type="button"
                      onClick={() => changeQty(1)}
                      disabled={qty >= safeMax}
                      aria-label={`Tambah jumlah ${productName}`}
                      title={qty >= safeMax ? "Stok tidak mencukupi" : "Tambah"}
                      className="grid size-11 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent"
                    >
                      <Plus className="size-[18px]" strokeWidth={2.4} />
                    </button>
                  </div>
                </div>
                <p className="text-right text-[13px] leading-tight text-muted tabular">
                  {formatRupiah(unitPrice)} × {formatNumber(qty, 2)}
                  {unit ? ` ${unit}` : ""}
                </p>
              </div>
              {qtyNotice && (
                <p id={`${titleId}-qty`} className="mt-1 text-[13px] font-semibold text-warning">
                  {qtyNotice}
                </p>
              )}

              {scanHint && (
                <p className="mt-2 text-[13px] font-semibold text-warning" role="status">
                  Selesaikan pilihan topping dulu. Hasil scan diabaikan.
                </p>
              )}
              <p className="mt-2 min-h-[1.25rem] text-[13px] leading-snug text-muted" aria-live="polite">
                {pendingRequired.length > 0
                  ? `Belum dipilih: ${pendingRequired
                      .map((issue) => groups.find((group) => group.id === issue.groupId)?.name ?? "")
                      .filter(Boolean)
                      .join(", ")}`
                  : ""}
              </p>

              <button
                ref={submitRef}
                type="button"
                onClick={() => submit()}
                aria-disabled={!valid}
                className={[
                  "mt-1.5 flex h-14 w-full items-center justify-between gap-3 rounded-[6px] px-4 text-[16px] font-bold transition-colors",
                  valid
                    ? "bg-brand text-on-brand hover:bg-brand-strong"
                    : "cursor-not-allowed bg-surface-muted text-muted",
                ].join(" ")}
              >
                <span className="truncate">{submitLabel}</span>
                <span className="flex shrink-0 items-center gap-2 tabular">
                  {formatRupiah(lineTotal)}
                  {desktop && (
                    <kbd className="rounded-[4px] border border-current/40 px-1.5 text-[12px] font-semibold">Enter</kbd>
                  )}
                </span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
