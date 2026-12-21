import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  KeyRound,
  Pencil,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from "lucide-react";
import ConfirmDialog from "../components/ui/ConfirmDialog";
import Toast from "../components/ui/Toast";
import LoginGuideModal from "../components/users/LoginGuideModal";
import UserFormModal, { type NewUserValues } from "../components/users/UserFormModal";
import {
  EditUserModal,
  ResetPasswordModal,
} from "../components/users/UserEditResetModals";
import type { StoreUser, UserRole, UserStatus } from "../data/users";
import { roleLabels, roleOptions } from "../data/users";
import { useUsers } from "../hooks/useUsers";
import { formatDateTime, formatNumber, getInitials } from "../lib/format";
import {
  activateUser,
  createUser,
  deactivateUser,
  resetUserPassword,
  updateUser,
} from "../lib/users-api";

type RoleFilter = "all" | UserRole;

const roleOrder: Record<UserRole, number> = { owner: 0, admin: 1, cashier: 2, warehouse: 3 };

const statusOrder: Record<UserStatus, number> = { active: 0, invited: 1, inactive: 2 };

const statusTextClass: Record<UserStatus, string> = {
  active: "text-success",
  invited: "text-warning",
  inactive: "text-muted",
};

const statusLabel: Record<UserStatus, string> = {
  active: "Aktif",
  invited: "Menunggu masuk pertama",
  inactive: "Nonaktif",
};

function activityLabel(user: StoreUser): string {
  if (user.status === "invited") {
    return user.lastActiveAt
      ? `Terakhir aktif ${formatDateTime(user.lastActiveAt)}`
      : "Belum pernah masuk";
  }
  if (user.status === "inactive") {
    return user.lastActiveAt ? `Terakhir aktif ${formatDateTime(user.lastActiveAt)}` : "Belum pernah aktif";
  }
  return user.lastActiveAt ? `Terakhir aktif ${formatDateTime(user.lastActiveAt)}` : "Belum pernah aktif";
}

export default function UsersPage() {
  const { users, loading, error, reload } = useUsers();
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<RoleFilter>("all");
  const [formOpen, setFormOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [editTarget, setEditTarget] = useState<StoreUser | null>(null);
  const [resetTarget, setResetTarget] = useState<StoreUser | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<StoreUser | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleAddUser = async (values: NewUserValues) => {
    const created = await createUser(values);
    await reload();
    setRole("all");
    setQuery("");
    setFormOpen(false);
    setToast(
      `${created.name} ditambahkan dengan status menunggu masuk pertama. Berikan kata sandi awal agar ia bisa masuk.`,
    );
  };

  const handleEditSubmit = async (values: { name: string; phone: string; role: UserRole }) => {
    if (!editTarget) return;
    const updated = await updateUser(editTarget.id, values);
    await reload();
    setEditTarget(null);
    setToast(`Data ${updated.name} diperbarui.`);
  };

  const handleResetSubmit = async (password: string) => {
    if (!resetTarget) return;
    const name = resetTarget.name;
    await resetUserPassword(resetTarget.id, password);
    setResetTarget(null);
    setToast(`Kata sandi ${name} diatur ulang. Pengguna perlu masuk lagi.`);
  };

  const handleDeactivate = async () => {
    if (!deactivateTarget) return;
    const name = deactivateTarget.name;
    await deactivateUser(deactivateTarget.id);
    setDeactivateTarget(null);
    await reload();
    setToast(`${name} dinonaktifkan dan semua sesinya dihentikan.`);
  };

  const handleActivate = async (user: StoreUser) => {
    await activateUser(user.id);
    await reload();
    setToast(`${user.name} diaktifkan kembali.`);
  };

  const keyword = query.trim().toLowerCase();

  const filtered = useMemo(
    () =>
      users
        .filter((user) => {
          if (role !== "all" && user.role !== role) return false;
          if (keyword === "") return true;
          return (
            user.name.toLowerCase().includes(keyword) ||
            user.email.toLowerCase().includes(keyword) ||
            user.phone.toLowerCase().includes(keyword)
          );
        })
        .sort(
          (a, b) =>
            Number(Boolean(b.isCurrentUser)) - Number(Boolean(a.isCurrentUser)) ||
            roleOrder[a.role] - roleOrder[b.role] ||
            statusOrder[a.status] - statusOrder[b.status] ||
            a.name.localeCompare(b.name),
        ),
    [keyword, role, users],
  );

  const roleCounts = useMemo(() => {
    const counts = new Map<RoleFilter, number>([["all", users.length]]);
    roleOptions.forEach((option) => {
      counts.set(option.value, users.filter((user) => user.role === option.value).length);
    });
    return counts;
  }, [users]);

  const activeCount = users.filter((user) => user.status === "active").length;
  const invitedCount = users.filter((user) => user.status === "invited").length;

  const stats = [
    { key: "total", label: "Total Pengguna", value: formatNumber(users.length), helper: "pemilik & staf", icon: Users },
    { key: "active", label: "Pengguna Aktif", value: formatNumber(activeCount), helper: "bisa login", icon: UserCheck },
    { key: "invited", label: "Menunggu Masuk Pertama", value: formatNumber(invitedCount), helper: "belum pernah masuk", icon: UserX },
  ];

  const hasFilter = role !== "all" || keyword !== "";
  const resetFilter = () => {
    setRole("all");
    setQuery("");
  };

  const actionClass =
    "inline-flex h-11 items-center gap-1.5 rounded-[6px] border border-line px-3 text-[13px] font-semibold text-foreground transition-colors hover:bg-surface-muted disabled:opacity-60";

  const renderActions = (user: StoreUser) => (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      <button
        type="button"
        onClick={() => setEditTarget(user)}
        className={actionClass}
        aria-label={`Ubah pengguna ${user.name}`}
      >
        <Pencil className="size-3.5" aria-hidden />
        Ubah
      </button>
      <button
        type="button"
        onClick={() => setResetTarget(user)}
        className={actionClass}
        aria-label={`Atur ulang kata sandi ${user.name}`}
      >
        <KeyRound className="size-3.5" aria-hidden />
        Sandi
      </button>
      {user.status === "inactive" ? (
        <button
          type="button"
          onClick={() => void handleActivate(user)}
          className={actionClass}
          aria-label={`Aktifkan pengguna ${user.name}`}
        >
          <UserCheck className="size-3.5" aria-hidden />
          Aktifkan
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setDeactivateTarget(user)}
          className={`${actionClass} border-danger/50 text-danger hover:bg-danger-soft`}
          aria-label={`Nonaktifkan pengguna ${user.name}`}
        >
          <UserX className="size-3.5" aria-hidden />
          Nonaktifkan
        </button>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold leading-tight tracking-tight">Pengguna &amp; Hak Akses</h1>
          <p className="mt-1 max-w-md text-[13px] leading-relaxed text-muted">
            Kelola pemilik, admin, kasir, dan staf gudang dalam satu toko.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="inline-flex h-11 items-center gap-1.5 rounded-[6px] border border-line bg-surface px-3.5 text-[15px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
          >
            <BookOpen className="size-4" aria-hidden />
            Panduan Masuk
          </button>
          <button
            type="button"
            onClick={() => setFormOpen(true)}
            className="inline-flex h-11 items-center gap-1.5 rounded-[6px] bg-brand px-4 text-[15px] font-semibold text-on-brand transition-colors hover:bg-brand-strong"
          >
            <UserPlus className="size-4" strokeWidth={2.2} aria-hidden />
            Tambah Pengguna
          </button>
        </div>
      </div>

      <section aria-label="Ringkasan pengguna" className="grid grid-cols-3 divide-x divide-line border-y border-line">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <div key={stat.key} className="min-w-0 px-3 py-3">
              <p className="flex items-center gap-1.5 text-[13px] font-semibold text-muted">
                <Icon className="size-4 shrink-0" aria-hidden />
                {stat.label}
              </p>
              <p className="mt-1 truncate text-[22px] font-bold leading-tight tabular">{stat.value}</p>
              <p className="mt-0.5 text-[13px] leading-snug text-muted">{stat.helper}</p>
            </div>
          );
        })}
      </section>

      <div className="flex w-full items-center gap-1 overflow-x-auto border-b border-line [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {(["all", "owner", "admin", "cashier", "warehouse"] as RoleFilter[]).map((filterRole) => {
          const active = role === filterRole;
          const label = filterRole === "all" ? "Semua" : roleLabels[filterRole];
          return (
            <button
              key={filterRole}
              type="button"
              onClick={() => setRole(filterRole)}
              aria-pressed={active}
              className={[
                "-mb-px inline-flex h-11 shrink-0 items-center gap-1.5 border-b-[3px] px-3 text-[15px] transition-colors",
                active ? "border-brand font-bold text-brand" : "border-transparent font-medium text-muted hover:text-foreground",
              ].join(" ")}
            >
              {label}
              <span className="text-[13px] font-medium text-muted tabular">{formatNumber(roleCounts.get(filterRole) ?? 0)}</span>
            </button>
          );
        })}
      </div>

      <div className="flex items-start gap-2.5 rounded-[6px] border border-line bg-surface px-3.5 py-3">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
        <p className="text-[13px] leading-relaxed text-muted">
          <span className="font-semibold text-foreground">Akses mengikuti peran dari server.</span>{" "}
          Pemilik memiliki akses penuh. Admin mengelola operasional, kasir memproses transaksi, dan gudang mengatur stok.
        </p>
      </div>

      <section aria-label="Daftar pengguna" className="flex flex-col border-t border-line">
        <div className="flex flex-col gap-3 border-b border-line py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[15px] font-semibold">Daftar Pengguna</h2>
            <p className="mt-0.5 text-[13px] text-muted">
              Menampilkan {formatNumber(filtered.length)} dari {formatNumber(users.length)} pengguna
            </p>
          </div>

          <div className="relative min-w-0 flex-1 sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari nama, email, atau nomor HP..."
              aria-label="Cari pengguna"
              className="h-12 w-full rounded-[6px] border-[1.5px] border-foreground/80 bg-surface pl-9 pr-8 text-[15px] outline-none placeholder:text-muted focus:border-brand focus-visible:outline-none"
            />
            {query !== "" && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-1 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-[6px] text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
                aria-label="Hapus pencarian"
              >
                <X className="size-4" aria-hidden />
              </button>
            )}
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-danger/45 bg-danger-soft px-3.5 py-3 text-[13px] font-medium text-danger"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => void reload()}
              className="inline-flex h-11 items-center gap-1.5 rounded-[6px] border border-danger/50 px-3 font-semibold text-danger transition-colors hover:bg-surface"
            >
              <RefreshCw className="size-4" aria-hidden />
              Coba lagi
            </button>
          </div>
        )}

        {loading && users.length === 0 ? (
          <div className="px-6 py-16 text-center" role="status" aria-live="polite">
            <p className="text-[15px] font-semibold">Memuat pengguna...</p>
            <p className="mt-1 text-[13px] text-muted">Mengambil daftar pengguna toko dari server.</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <Users className="mx-auto size-6 text-muted" aria-hidden />
            <p className="mt-3 text-[16px] font-semibold">
              {users.length === 0 && error ? "Daftar pengguna belum dapat dimuat" : "Pengguna tidak ditemukan"}
            </p>
            <p className="mx-auto mt-1 max-w-sm text-[14px] leading-relaxed text-muted">
              {users.length === 0 && error
                ? "Periksa koneksi lalu coba muat ulang."
                : "Coba kata kunci lain atau tampilkan semua peran."}
            </p>
            {hasFilter && (
              <button
                type="button"
                onClick={resetFilter}
                className="mt-5 inline-flex h-11 items-center gap-1.5 rounded-[6px] border border-line px-3.5 text-[14px] font-semibold text-foreground transition-colors hover:bg-surface-muted"
              >
                Reset filter
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="mt-3 hidden overflow-x-auto md:block">
              <table className="w-full min-w-[1060px] text-left">
                <thead>
                  <tr className="border-b border-line text-[13px] font-semibold text-muted">
                    <th className="px-4 py-2.5 font-semibold">Pengguna</th>
                    <th className="px-3 py-2.5 font-semibold">Peran</th>
                    <th className="px-3 py-2.5 font-semibold">Status</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Terakhir aktif</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {filtered.map((user) => (
                    <tr key={user.id} className="transition-colors hover:bg-surface-muted/60">
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <span className="grid size-10 shrink-0 place-items-center rounded-[6px] bg-brand text-[13px] font-bold text-on-brand">
                            {getInitials(user.name)}
                          </span>
                          <div className="min-w-0">
                            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                              <p className="truncate text-[15px] font-semibold">{user.name}</p>
                              {user.isCurrentUser && (
                                <span className="rounded-[4px] bg-brand-soft px-1.5 py-0.5 text-[12px] font-semibold text-brand">Anda</span>
                              )}
                            </div>
                            <p className="truncate text-[13px] text-muted">{user.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="text-[13px] font-semibold">{roleLabels[user.role]}</span>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className={`text-[13px] font-semibold ${statusTextClass[user.status]}`}>{statusLabel[user.status]}</span>
                      </td>
                      <td className="px-3 py-2.5 text-right text-[13px] text-muted">{activityLabel(user)}</td>
                      <td className="px-3 py-2.5">
                        {renderActions(user)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="divide-y divide-line md:hidden">
              {filtered.map((user) => (
                <li key={user.id} className="flex flex-col gap-2.5 px-4 py-3">
                  <div className="flex min-h-[44px] items-center gap-3">
                    <span className="grid size-10 shrink-0 place-items-center rounded-[6px] bg-brand text-[13px] font-bold text-on-brand">
                      {getInitials(user.name)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                        <p className="truncate text-[15px] font-semibold">{user.name}</p>
                        {user.isCurrentUser && (
                          <span className="rounded-[4px] bg-brand-soft px-1.5 py-0.5 text-[12px] font-semibold text-brand">Anda</span>
                        )}
                      </div>
                      <p className="truncate text-[13px] text-muted">{user.email}</p>
                      <p className="mt-0.5 truncate text-[13px] text-muted">{activityLabel(user)}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="text-[13px] font-semibold">{roleLabels[user.role]}</span>
                      <span className={`text-right text-[13px] font-semibold ${statusTextClass[user.status]}`}>{statusLabel[user.status]}</span>
                    </div>
                  </div>
                  {renderActions(user)}
                </li>
              ))}
            </ul>
          </>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-[13px] text-muted">
          <span>Menampilkan {formatNumber(filtered.length)} dari {formatNumber(users.length)} pengguna</span>
          <span>Perubahan tersimpan di server</span>
        </div>
      </section>

      {formOpen && (
        <UserFormModal
          existingEmails={users.map((user) => user.email.toLowerCase())}
          onSubmit={handleAddUser}
          onClose={() => setFormOpen(false)}
        />
      )}

      {editTarget && (
        <EditUserModal
          user={editTarget}
          onSubmit={handleEditSubmit}
          onClose={() => setEditTarget(null)}
        />
      )}

      {resetTarget && (
        <ResetPasswordModal
          user={resetTarget}
          onSubmit={handleResetSubmit}
          onClose={() => setResetTarget(null)}
        />
      )}

      {deactivateTarget && (
        <ConfirmDialog
          title="Nonaktifkan pengguna?"
          message={`${deactivateTarget.name} (${deactivateTarget.email}) tidak akan bisa masuk lagi dan semua sesinya dihentikan. Riwayat transaksinya tetap tersimpan.`}
          confirmLabel="Nonaktifkan"
          onConfirm={() => void handleDeactivate()}
          onClose={() => setDeactivateTarget(null)}
        />
      )}

      {guideOpen && <LoginGuideModal onClose={() => setGuideOpen(false)} />}

      {toast && <Toast message={toast} />}
    </div>
  );
}
