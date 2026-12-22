import { useState, type FormEvent } from "react";
import { Eye, EyeOff, Moon, Sun } from "lucide-react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useCurrentUser } from "../context/CurrentUserContext";
import { ApiError } from "../lib/api";
import { useTheme } from "../lib/hooks";
import { roleLandingPath } from "../lib/role-access";

type FieldErrors = Partial<Record<"email" | "password", string>>;

function describeLoginError(error: unknown): string {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return "Perangkat sedang offline. Sambungkan internet untuk masuk.";
  }

  if (error instanceof ApiError) {
    switch (error.kind) {
      case "offline":
        return "Perangkat sedang offline. Sambungkan internet untuk masuk.";
      // Perangkat online (sudah dicek di atas), jadi masalahnya di server, bukan internet.
      case "network":
        return "Server KasirPro sedang tidak bisa dihubungi. Internet perangkat ini tersambung; coba lagi beberapa saat lagi atau hubungi pemilik toko.";
      case "timeout":
        return "Server KasirPro terlalu lama merespons. Coba lagi beberapa saat lagi.";
      case "server":
        return "Server KasirPro sedang bermasalah. Coba lagi beberapa saat lagi atau hubungi pemilik toko.";
      case "rate_limited":
        return "Terlalu banyak percobaan masuk. Tunggu sebentar lalu coba lagi.";
      case "unauthorized":
        return "Email atau kata sandi salah.";
      case "device_disabled":
        return error.message;
      case "forbidden":
      case "validation":
      case "client":
        return error.message;
      default:
        return "Gagal masuk. Coba lagi.";
    }
  }

  return "Gagal masuk. Coba lagi.";
}

export default function LoginPage() {
  const { session, reauthRequired, deviceDisabled, login } = useCurrentUser();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (session && !reauthRequired && !deviceDisabled) {
    return <Navigate to={roleLandingPath[session.user.role]} replace />;
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const nextErrors: FieldErrors = {};
    const trimmedEmail = email.trim();
    if (trimmedEmail === "") {
      nextErrors.email = "Email wajib diisi.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextErrors.email = "Format email tidak valid.";
    }
    if (password === "") {
      nextErrors.password = "Kata sandi wajib diisi.";
    }

    setFieldErrors(nextErrors);
    setFormError(null);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      const nextSession = await login(trimmedEmail, password);
      navigate(roleLandingPath[nextSession.user.role], { replace: true });
    } catch (error) {
      setFormError(describeLoginError(error));
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass = (hasError: boolean) =>
    [
      "h-12 w-full rounded-[6px] border-[1.5px] bg-surface px-3 text-[16px] text-foreground outline-none transition-colors placeholder:text-muted focus:border-brand focus-visible:outline-none",
      hasError ? "border-danger" : "border-line",
    ].join(" ");

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <div className="mx-auto flex min-h-dvh w-full max-w-[1180px] flex-col px-4 py-5 sm:px-6 lg:px-8">
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden
              className="grid size-10 place-items-center rounded-[6px] bg-brand text-[18px] font-bold text-on-brand"
            >
              K
            </span>
            <div>
              <p className="text-[18px] font-bold leading-tight">KasirPro</p>
              <p className="text-[13px] leading-tight text-muted">Buku kas warung</p>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="grid size-11 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            aria-label={theme === "dark" ? "Aktifkan mode terang" : "Aktifkan mode gelap"}
            title={theme === "dark" ? "Mode terang" : "Mode gelap"}
          >
            {theme === "dark" ? <Sun className="size-[18px]" /> : <Moon className="size-[18px]" />}
          </button>
        </header>

        <main className="grid flex-1 items-center gap-8 py-8 lg:grid-cols-[minmax(0,1fr)_420px] lg:gap-16 lg:py-12">
          <section className="hidden lg:block" aria-label="Tentang KasirPro">
            <h1 className="max-w-lg text-[2.5rem] font-bold leading-[1.15] tracking-tight">
              Catat penjualan rapi, tetap jalan walau internet putus.
            </h1>
            <div className="mt-6 max-w-md border-y border-line">
              {[
                ["Kasir & open bill", "Transaksi cepat dengan keranjang dan struk."],
                ["Stok & produk", "Harga, satuan, supplier, dan riwayat stok."],
                ["Laporan & pesanan", "Ringkasan harian dan pesanan katalog WhatsApp."],
              ].map(([title, body]) => (
                <div key={title} className="border-b border-line py-3.5 last:border-b-0">
                  <p className="text-[15px] font-semibold">{title}</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{body}</p>
                </div>
              ))}
            </div>
          </section>

          <section
            aria-labelledby="login-title"
            className="mx-auto w-full max-w-[420px] rounded-[8px] border border-line bg-surface p-5 sm:p-6"
          >
            <h2 id="login-title" className="text-[22px] font-bold leading-tight tracking-tight">
              Masuk ke buku kas
            </h2>
            <p className="mt-1.5 text-[14px] leading-relaxed text-muted">
              Masuk dengan email dan kata sandi akunmu. Setelah masuk pertama kali, aplikasi
              tetap bisa dipakai saat offline.
            </p>
            <p className="mt-2 text-[14px] leading-relaxed">
              Belum punya toko?{" "}
              <Link to="/daftar" className="font-semibold text-brand underline underline-offset-2">
                Daftar gratis
              </Link>
            </p>

            {deviceDisabled && session && (
              <div
                role="alert"
                className="mt-4 rounded-[6px] border border-danger/45 bg-danger-soft px-3 py-2.5 text-[13px] leading-relaxed text-danger"
              >
                <strong>Perangkat dinonaktifkan, hubungi pemilik.</strong> Data transaksi
                dan antrean di perangkat ini tetap aman. Setelah pemilik mengaktifkan
                kembali, masuk lagi untuk mengirim antrean.
              </div>
            )}

            {reauthRequired && !deviceDisabled && session && (
              <div
                role="status"
                className="mt-4 rounded-[6px] border border-warning/55 bg-warning-soft px-3 py-2.5 text-[13px] leading-relaxed text-warning"
              >
                Sesi akun <strong>{session.user.email}</strong> perlu masuk lagi. Data
                transaksi dan antrean di perangkat ini tetap aman.
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="mt-5 flex flex-col gap-4">
              {formError && (
                <div
                  id="login-error"
                  role="alert"
                  aria-live="assertive"
                  className="rounded-[6px] border border-danger/45 bg-danger-soft px-3 py-2.5 text-[14px] font-medium leading-snug text-danger"
                >
                  {formError}
                </div>
              )}

              <div>
                <label htmlFor="login-email" className="text-[14px] font-semibold">
                  Email
                </label>
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="username"
                  autoFocus
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    if (fieldErrors.email) {
                      setFieldErrors((current) => ({ ...current, email: undefined }));
                    }
                  }}
                  placeholder="nama@tokoku.id"
                  aria-invalid={Boolean(fieldErrors.email)}
                  aria-describedby={fieldErrors.email ? "login-email-error" : undefined}
                  className={`mt-1.5 ${inputClass(Boolean(fieldErrors.email))}`}
                />
                {fieldErrors.email && (
                  <p id="login-email-error" className="mt-1.5 text-[13px] font-medium text-danger">
                    {fieldErrors.email}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="login-password" className="text-[14px] font-semibold">
                  Kata sandi
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      if (fieldErrors.password) {
                        setFieldErrors((current) => ({ ...current, password: undefined }));
                      }
                    }}
                    placeholder="Kata sandi akun"
                    aria-invalid={Boolean(fieldErrors.password)}
                    aria-describedby={fieldErrors.password ? "login-password-error" : undefined}
                    className={`${inputClass(Boolean(fieldErrors.password))} pr-12`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((current) => !current)}
                    aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                    aria-pressed={showPassword}
                    title={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
                    className="absolute right-0.5 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
                  >
                    {showPassword ? (
                      <EyeOff className="size-5" aria-hidden />
                    ) : (
                      <Eye className="size-5" aria-hidden />
                    )}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p id="login-password-error" className="mt-1.5 text-[13px] font-medium text-danger">
                    {fieldErrors.password}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="mt-1 inline-flex h-12 w-full items-center justify-center rounded-[6px] bg-brand px-4 text-[16px] font-semibold text-on-brand transition-colors hover:bg-brand-strong disabled:cursor-wait disabled:opacity-70"
              >
                {submitting ? "Memeriksa..." : "Masuk"}
              </button>
            </form>

            <div className="mt-4 space-y-2 border-t border-line pt-3 text-[13px] leading-relaxed text-muted">
              <p>
                Lupa kata sandi?{" "}
                <Link to="/lupa-sandi" className="font-semibold text-brand underline underline-offset-2">
                  Atur ulang kata sandi
                </Link>
                .
              </p>
              <p>
                Karyawan yang belum punya akun? Hubungi pemilik toko untuk dibuatkan akun
                dan kata sandi awal.
              </p>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
