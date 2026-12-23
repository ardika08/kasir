import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import AppShell from "./components/layout/AppShell";
import AppUpdatePrompt from "./components/layout/AppUpdatePrompt";
import RoleGuard from "./components/layout/RoleGuard";
import { CurrentUserProvider, useCurrentUser } from "./context/CurrentUserContext";
import CatalogUnavailable from "./components/catalog/CatalogUnavailable";
import CatalogPage from "./pages/CatalogPage";
import CatalogCartPage from "./pages/CatalogCartPage";
import CatalogCheckoutPage from "./pages/CatalogCheckoutPage";
import DaftarPage from "./pages/DaftarPage";
import DevicesPage from "./pages/DevicesPage";
import KasirPage from "./pages/KasirPage";
import LaporanPage from "./pages/LaporanPage";
import LoginPage from "./pages/LoginPage";
import LupaSandiPage from "./pages/LupaSandiPage";
import OpenBillPage from "./pages/OpenBillPage";
import PlaceholderPage from "./pages/PlaceholderPage";
import ProdukPage from "./pages/ProdukPage";
import ResetSandiPage from "./pages/ResetSandiPage";
import RiwayatPage from "./pages/RiwayatPage";
import SatuanPage from "./pages/SatuanPage";
import SupplierPage from "./pages/SupplierPage";
import TransactionDetailPage from "./pages/TransactionDetailPage";
import TransactionReceiptPage from "./pages/TransactionReceiptPage";
import UsersPage from "./pages/UsersPage";
import VerifikasiEmailPage from "./pages/VerifikasiEmailPage";
import WaOrderDetailPage from "./pages/WaOrderDetailPage";
import WaOrderPage from "./pages/WaOrderPage";

function RequireSession() {
  const { session } = useCurrentUser();
  if (!session) {
    return <Navigate to="/masuk" replace />;
  }
  return <Outlet />;
}

export default function App() {
  return (
    <CurrentUserProvider>
      <Routes>
        <Route path="masuk" element={<LoginPage />} />
        <Route path="daftar" element={<DaftarPage />} />
        <Route path="lupa-sandi" element={<LupaSandiPage />} />
        <Route path="reset-sandi" element={<ResetSandiPage />} />
        <Route path="verifikasi-email" element={<VerifikasiEmailPage />} />
        <Route path="katalog" element={<CatalogUnavailable kind="not_found" />} />
        <Route path="katalog/:slug" element={<CatalogPage />} />
        <Route path="katalog/:slug/keranjang" element={<CatalogCartPage />} />
        <Route path="katalog/:slug/checkout" element={<CatalogCheckoutPage />} />
        <Route element={<RequireSession />}>
          <Route element={<AppShell />}>
            <Route element={<RoleGuard />}>
              <Route index element={<KasirPage />} />
              <Route path="produk" element={<ProdukPage />} />
              <Route path="produk/satuan" element={<SatuanPage />} />
              <Route path="produk/supplier" element={<SupplierPage />} />
              <Route path="riwayat" element={<RiwayatPage />} />
              <Route path="riwayat/:transactionId" element={<TransactionDetailPage />} />
              <Route
                path="riwayat/:transactionId/struk"
                element={<TransactionReceiptPage />}
              />
              <Route path="open-bill" element={<OpenBillPage />} />
              <Route path="laporan" element={<LaporanPage />} />
              <Route path="wa-order" element={<WaOrderPage />} />
              <Route path="wa-order/:orderId" element={<WaOrderDetailPage />} />
              <Route path="pengaturan/pengguna" element={<UsersPage />} />
              <Route path="pengaturan/perangkat" element={<DevicesPage />} />
              <Route
                path="pengaturan"
                element={
                  <PlaceholderPage
                    title="Pengaturan"
                    description="Setup toko, pengguna, perangkat, dan tampilan aplikasi."
                    upcoming={["Setup toko", "Pengguna & hak akses", "Perangkat kasir", "Mode gelap & tablet"]}
                  />
                }
              />
            </Route>
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <AppUpdatePrompt />
    </CurrentUserProvider>
  );
}
