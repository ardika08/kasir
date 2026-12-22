import { useEffect, useState, type ReactNode } from "react";
import { ImageOff } from "lucide-react";

type ProductPhotoProps = {
  src?: string | null;
  alt: string;
  /** Ukuran tetap wadah, mis. `size-9` atau `aspect-[4/3] w-full`. */
  className?: string;
  imageClassName?: string;
  loading?: "lazy" | "eager";
  fallback?: ReactNode;
};

/**
 * Foto produk dengan wadah berukuran tetap agar tata letak tidak bergeser.
 * Saat foto kosong atau gagal dimuat, tampilkan fallback ikon tanpa emoji.
 */
export default function ProductPhoto({
  src,
  alt,
  className = "",
  imageClassName = "object-cover",
  loading = "lazy",
  fallback,
}: ProductPhotoProps) {
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setBroken(false);
  }, [src]);

  const showImage = Boolean(src) && !broken;

  return (
    <span
      className={`relative grid shrink-0 place-items-center overflow-hidden bg-surface-muted ${className}`}
    >
      {showImage ? (
        <img
          src={src ?? undefined}
          alt={alt}
          loading={loading}
          decoding="async"
          onError={() => setBroken(true)}
          className={`size-full ${imageClassName}`}
        />
      ) : (
        fallback ?? (
          <span
            role="img"
            aria-label={`${alt} belum tersedia`}
            className="grid size-full place-items-center text-muted"
          >
            <ImageOff className="size-4" aria-hidden />
          </span>
        )
      )}
    </span>
  );
}
