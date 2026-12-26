import { useEffect, useRef, useState } from "react";
import { useFocusTrap } from "../../hooks/useFocusTrap";
import { Link } from "react-router-dom";
import {
  Barcode,
  Camera,
  CameraOff,
  CheckCircle2,
  Keyboard,
  PlusCircle,
  TriangleAlert,
  X,
} from "lucide-react";
import type { Product } from "../../data/mock";
import { formatNumber, formatRupiah } from "../../lib/format";
import { lockBodyScroll } from "../../lib/scroll-lock";

type ScanFeedback =
  | { kind: "success"; product: Product }
  | { kind: "soldout"; product: Product }
  | { kind: "limit"; product: Product }
  | { kind: "notfound"; code: string }
  | { kind: "empty" }
  | null;

type CameraStatus = "idle" | "starting" | "active" | "error" | "unsupported";

type BarcodeScannerProps = {
  products: Product[];
  getQuantity: (productId: string) => number;
  /** "picker" = produk bertopping: halaman menutup scanner dan membuka panel pilihan. */
  onAdd: (product: Product) => void | "picker";
  onClose: () => void;
};

type DetectedBarcodeLike = { rawValue: string };
type BarcodeDetectorLike = {
  detect: (source: CanvasImageSource) => Promise<DetectedBarcodeLike[]>;
};
type BarcodeDetectorCtor = new (options?: { formats?: string[] }) => BarcodeDetectorLike;

function getBarcodeDetector(): BarcodeDetectorCtor | undefined {
  return (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
}

export default function BarcodeScanner({
  products,
  getQuantity,
  onAdd,
  onClose,
}: BarcodeScannerProps) {
  const [mode, setMode] = useState<"manual" | "camera">("manual");
  const [code, setCode] = useState("");
  const [feedback, setFeedback] = useState<ScanFeedback>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>("idle");

  const inputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const lastDetection = useRef<{ value: string; at: number }>({ value: "", at: 0 });
  const dialogRef = useFocusTrap<HTMLDivElement>();

  const scan = (rawValue: string) => {
    const value = rawValue.trim();

    if (!value) {
      setFeedback({ kind: "empty" });
      return;
    }

    const product = products.find(
      (item) =>
        item.barcode === value || item.sku.toLowerCase() === value.toLowerCase(),
    );

    if (!product) {
      setFeedback({ kind: "notfound", code: value });
      setCode("");
      return;
    }

    if (product.stock <= 0) {
      setFeedback({ kind: "soldout", product });
      setCode("");
      return;
    }

    // Jangan pernah melapor "ditambahkan" kalau barangnya tidak benar-benar masuk.
    if (getQuantity(product.id) >= product.stock) {
      setFeedback({ kind: "limit", product });
      setCode("");
      return;
    }

    if (onAdd(product) === "picker") return;
    setFeedback({ kind: "success", product });
    setCode("");
  };

  const scanRef = useRef(scan);
  scanRef.current = scan;

  useEffect(() => {
    const releaseScrollLock = lockBodyScroll();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    window.addEventListener("keydown", handleKeyDown);
    inputRef.current?.focus();

    return () => {
      releaseScrollLock();
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  useEffect(() => {
    if (mode !== "camera" || !cameraOn) return;

    let cancelled = false;
    let stream: MediaStream | null = null;
    let timer: number | undefined;

    const start = async () => {
      const Detector = getBarcodeDetector();

      if (!Detector || !navigator.mediaDevices?.getUserMedia) {
        setCameraStatus("unsupported");
        return;
      }

      setCameraStatus("starting");

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }

        const detector = new Detector({
          formats: ["ean_13", "ean_8", "code_128", "code_39", "upc_a", "qr_code"],
        });

        setCameraStatus("active");

        timer = window.setInterval(async () => {
          const video = videoRef.current;
          if (!video || video.readyState < 2) return;

          try {
            const detections = await detector.detect(video);
            const value = detections[0]?.rawValue;
            if (!value) return;

            const now = Date.now();
            if (lastDetection.current.value === value && now - lastDetection.current.at < 1800) {
              return;
            }

            lastDetection.current = { value, at: now };
            scanRef.current(value);
          } catch {
            // Deteksi frame gagal sesekali — bukan kondisi fatal, lanjutkan pemindaian.
          }
        }, 400);
      } catch {
        if (!cancelled) setCameraStatus("error");
      }
    };

    start();

    return () => {
      cancelled = true;
      if (timer) window.clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
      if (videoRef.current) videoRef.current.srcObject = null;
    };
  }, [mode, cameraOn]);

  const switchToManual = () => {
    setMode("manual");
    setCameraOn(false);
    setCameraStatus("idle");
    window.setTimeout(() => inputRef.current?.focus(), 0);
  };

  const sampleProducts = products.filter((product) => product.stock > 0).slice(0, 3);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/45 p-4 pt-[4dvh]"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="scanner-title"
        className="scrollbar-thin max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-[8px] border border-line bg-surface"
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-4 py-3.5">
          <div>
            <h2 id="scanner-title" className="text-[18px] font-bold leading-tight">
              Scan Barcode
            </h2>
            <p className="text-[13px] text-muted">Barang langsung masuk pesanan.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-11 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            aria-label="Tutup pemindai barcode"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="p-4">
          <div
            className="grid grid-cols-2 gap-1 rounded-[6px] border border-line bg-surface-muted p-1"
            role="radiogroup"
            aria-label="Cara memindai"
          >
            <button
              type="button"
              role="radio"
              aria-checked={mode === "manual"}
              onClick={switchToManual}
              className={[
                "inline-flex h-11 items-center justify-center gap-1.5 rounded-[4px] text-[14px] font-semibold transition-colors",
                mode === "manual"
                  ? "bg-brand-soft text-brand"
                  : "text-muted hover:text-foreground",
              ].join(" ")}
            >
              <Keyboard className="size-3.5" />
              Input scanner
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={mode === "camera"}
              onClick={() => setMode("camera")}
              className={[
                "inline-flex h-11 items-center justify-center gap-1.5 rounded-[4px] text-[14px] font-semibold transition-colors",
                mode === "camera"
                  ? "bg-brand-soft text-brand"
                  : "text-muted hover:text-foreground",
              ].join(" ")}
            >
              <Camera className="size-3.5" />
              Kamera
            </button>
          </div>

          {mode === "manual" ? (
            <form
              className="mt-3"
              onSubmit={(event) => {
                event.preventDefault();
                scan(code);
              }}
            >
              <label htmlFor="barcode-input" className="text-[14px] font-semibold text-muted">
                Barcode / kode produk
              </label>
              <div className="relative mt-1.5">
                <Barcode className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                <input
                  id="barcode-input"
                  ref={inputRef}
                  value={code}
                  onChange={(event) => {
                    setCode(event.target.value);
                    if (feedback && feedback.kind !== "success") setFeedback(null);
                  }}
                  inputMode="text"
                  autoComplete="off"
                  placeholder="Scan atau ketik barcode…"
                  className="h-11 w-full rounded-[6px] border border-line bg-surface-muted pl-9 pr-3 text-[16px] font-semibold tracking-wide outline-none transition-colors placeholder:font-normal placeholder:tracking-normal placeholder:text-muted focus:border-brand focus:bg-surface"
                />
              </div>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
                Arahkan alat scanner ke kolom ini. Tekan{" "}
                <kbd className="rounded border border-line bg-surface px-1 font-semibold">
                  Enter
                </kbd>{" "}
                untuk menambahkan barang.
              </p>

              <button
                type="submit"
                className="mt-2.5 inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-[6px] bg-brand text-[14px] font-semibold text-on-brand transition-colors hover:bg-brand-strong"
              >
                <PlusCircle className="size-4" />
                Tambah ke pesanan
              </button>

              {import.meta.env.DEV && <div className="mt-4 border-y border-line py-3">
                <p className="text-[14px] font-semibold text-muted">
                  Contoh untuk mencoba (data contoh)
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {sampleProducts.map((product) => (
                    <button
                      key={product.id}
                      type="button"
                      onClick={() => {
                        setCode(product.barcode);
                        scan(product.barcode);
                      }}
                      className="inline-flex h-11 items-center gap-1 rounded-[6px] border border-line bg-surface px-3 text-[14px] font-medium text-muted transition-colors hover:border-brand/40 hover:text-brand"
                    >
                      {product.barcode}
                    </button>
                  ))}
                </div>
              </div>}
            </form>
          ) : (
            <div className="mt-3">
              {/* Area kamera selalu gelap (tidak ikut token tema) agar teks terang terbaca di mode terang & gelap. */}
              <div className="relative overflow-hidden rounded-[6px] border border-line bg-neutral-950">
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  className="aspect-[4/3] w-full object-cover"
                />
                {cameraStatus === "active" && (
                  <div className="pointer-events-none absolute inset-0 grid place-items-center">
                    <div className="relative h-24 w-3/4 rounded-[6px] border border-white/30">
                      <span className="absolute inset-x-3 top-1/2 h-px bg-white/80" />
                    </div>
                  </div>
                )}

                {cameraStatus !== "active" && (
                  <div className="absolute inset-0 grid place-items-center bg-neutral-950/80 p-4 text-center">
                    <div>
                      {cameraStatus === "unsupported" ? (
                        <CameraOff className="mx-auto size-6 text-white/70" />
                      ) : (
                        <Camera className="mx-auto size-6 text-white/70" />
                      )}
                      <p className="mx-auto mt-2 max-w-[15rem] text-[13px] leading-relaxed text-white/90">
                        {cameraStatus === "unsupported"
                          ? "Browser ini belum mendukung pemindaian kamera. Gunakan tab Input scanner."
                          : cameraStatus === "error"
                            ? "Kamera tidak bisa diakses. Izinkan kamera atau pakai tab Input scanner."
                            : cameraStatus === "starting"
                              ? "Menyiapkan kamera…"
                              : "Nyalakan kamera untuk memindai barcode."}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-2.5 flex gap-2">
                {/* F16: kamera gagal/tidak didukung — "Matikan kamera" tidak ada artinya; tawarkan jalan keluar. */}
                {cameraStatus === "unsupported" || cameraStatus === "error" ? (
                  <button
                    type="button"
                    onClick={switchToManual}
                    className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-[6px] bg-brand text-[14px] font-semibold text-on-brand transition-colors hover:bg-brand-strong"
                  >
                    <Keyboard className="size-4" />
                    Pakai Input scanner
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setCameraOn((current) => !current)}
                    className={[
                      "inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-[6px] text-[14px] font-semibold transition-colors",
                      cameraOn
                        ? "border border-line bg-surface text-muted hover:text-foreground"
                        : "bg-brand text-on-brand hover:bg-brand-strong",
                    ].join(" ")}
                  >
                    {cameraOn ? <CameraOff className="size-4" /> : <Camera className="size-4" />}
                    {cameraOn ? "Matikan kamera" : "Aktifkan kamera"}
                  </button>
                )}
              </div>

              <p className="mt-2 text-center text-[13px] leading-relaxed text-muted">
                Pemindaian kamera diproses di perangkat — tetap berjalan saat offline.
              </p>
            </div>
          )}

          <div className="mt-3 [&_p]:inline [&_p+p]:before:content-['_·_'] [&_svg]:mt-0.5 [&_svg]:size-4" aria-live="polite">
            {feedback?.kind === "success" && (
              <div className="flex items-start gap-2 border-t border-line py-2 text-success">
                <CheckCircle2 className="size-5 shrink-0 text-success" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[14px] font-semibold text-success">
                    {feedback.product.name} ditambahkan
                  </p>
                  <p className="text-[13px] text-success">
                    {formatRupiah(feedback.product.price)} ·{" "}
                    {formatNumber(getQuantity(feedback.product.id), 2)} {feedback.product.unit} di
                    pesanan
                  </p>
                </div>
              </div>
            )}

            {feedback?.kind === "soldout" && (
              <div className="flex items-start gap-2 border-t border-line py-2 text-danger">
                <TriangleAlert className="mt-0.5 size-5 shrink-0 text-danger" />
                <div>
                  <p className="text-[14px] font-semibold text-danger">Stok habis</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-danger">
                    {feedback.product.name} tidak bisa ditambahkan. Perbarui stok lewat menu
                    Produk.
                  </p>
                </div>
              </div>
            )}

            {feedback?.kind === "limit" && (
              <div className="flex items-start gap-2 border-t border-line py-2 text-warning">
                <TriangleAlert className="mt-0.5 size-5 shrink-0 text-warning" />
                <div>
                  <p className="text-[14px] font-semibold text-warning">Maks. stok, tidak ditambahkan</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-warning">
                    Stok {feedback.product.name} tinggal {formatNumber(feedback.product.stock, 2)}{" "}
                    {feedback.product.unit}, semuanya sudah di pesanan.
                  </p>
                </div>
              </div>
            )}

            {feedback?.kind === "notfound" && (
              <div className="flex items-start gap-2 border-t border-line py-2 text-danger">
                <TriangleAlert className="mt-0.5 size-5 shrink-0 text-danger" />
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-danger">Produk tidak ditemukan</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-danger">
                    Barcode <span className="font-semibold">{feedback.code}</span> belum terdaftar.
                    Pastikan produk sudah ditambahkan lebih dulu.
                  </p>
                  <Link
                    to="/produk"
                    onClick={onClose}
                    className="mt-1.5 inline-flex items-center gap-1 text-[14px] font-semibold text-danger underline underline-offset-2"
                  >
                    Tambah produk baru
                  </Link>
                </div>
              </div>
            )}

            {feedback?.kind === "empty" && (
              <div className="border-t border-line py-2 text-[13px] font-medium text-muted">
                Masukkan atau scan barcode terlebih dahulu.
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-line px-4 py-2 text-[13px] text-muted">
          <span>Data produk tersimpan lokal — tetap jalan offline.</span>
          <span className="inline-flex items-center gap-1">
            <kbd className="rounded border border-line bg-surface px-1 font-semibold">Esc</kbd>
            tutup
          </span>
        </div>
      </div>
    </div>
  );
}
