import { useCallback, useEffect, useState } from "react";
import { ApiError } from "../lib/api";
import {
  fetchPublicCatalog,
  type PublicCatalogResponse,
} from "../lib/public-catalog-api";

export type PublicCatalogState =
  | { status: "loading" }
  | { status: "ready"; catalog: PublicCatalogResponse["data"] }
  | { status: "closed" }
  | { status: "not_found" }
  | { status: "error"; message: string; rateLimited: boolean };

function mapError(error: unknown): PublicCatalogState {
  if (error instanceof ApiError) {
    if (error.status === 404) {
      if (error.message.includes("tidak aktif")) return { status: "closed" };
      return { status: "not_found" };
    }
    if (error.kind === "rate_limited") {
      return { status: "error", message: error.message, rateLimited: true };
    }
    if (error.kind === "offline") {
      return { status: "error", message: "Perangkat sedang offline. Periksa koneksi lalu coba lagi.", rateLimited: false };
    }
    if (error.kind === "timeout" || error.kind === "network") {
      return { status: "error", message: "Tidak dapat terhubung ke toko. Coba lagi sebentar lagi.", rateLimited: false };
    }
    return { status: "error", message: error.message, rateLimited: false };
  }
  return { status: "error", message: "Katalog gagal dimuat. Coba lagi.", rateLimited: false };
}

export function usePublicCatalog(slug: string | undefined) {
  const [state, setState] = useState<PublicCatalogState>({ status: "loading" });
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    if (!slug) {
      setState({ status: "not_found" });
      return;
    }

    let cancelled = false;
    setState({ status: "loading" });

    fetchPublicCatalog(slug)
      .then((response) => {
        if (cancelled) return;
        setState({ status: "ready", catalog: response.data });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setState(mapError(error));
      });

    return () => {
      cancelled = true;
    };
  }, [slug, reloadTick]);

  const reload = useCallback(() => setReloadTick((tick) => tick + 1), []);

  return { state, reload };
}
