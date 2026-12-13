import { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Search,
  ShieldCheck,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  X,
} from "lucide-react";
import Toast from "../components/ui/Toast";
import LoginGuideModal from "../components/users/LoginGuideModal";
import UserFormModal, {
  type NewUserValues,
} from "../components/users/UserFormModal";
import type { StoreUser, UserRole, UserStatus } from "../data/users";
import { roleLabels, roleOptions } from "../data/users";
import { useUsers } from "../hooks/useUsers";
import { formatDateTime, formatNumber, getInitials } from "../lib/format";

type RoleFilter = "all" | UserRole;

const roleOrder: Record<UserRole, number> = {
  owner: 0,
  admin: 1,
  cashier: 2,
  warehouse: 3,
};

const statusOrder: Record<UserStatus, number> = {
  active: 0,
  invited: 1,
  inactive: 2,
};

const roleStyles: Record<UserRole, string> = {
  owner: "bg-brand-soft text-brand",
  admin: "bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
  cashier: "bg-sky-50 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300",
  warehouse: "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
};

const avatarStyles: Record<UserRole, string> = {
  owner: "bg-brand text-white",
  admin: "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-200",
  cashier: "bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-200",
  warehouse: "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-200",
};

const statusStyles: Record<UserStatus, { label: string; className: string }> = {
  active: { label: "Aktif", className: "bg-success-soft text-success" },
  invited: { label: "Diundang", className: "bg-warning-soft text-warning" },
  inactive: { label: "Nonaktif", className: "bg-surface-muted text-muted" },
};

function activityLabel(user: StoreUser): string {
  if (user.status === "invited") {
    return `Undangan dikirim ${formatDateTime(user.joinedAt)}`;
  }

  if (user.status === "inactive") {
    return user.lastActiveAt
      ? `Terakhir aktif ${formatDateTime(user.lastActiveAt)}`
      : "Belum pernah aktif";
  }

  return user.lastActiveAt
    ? `Terakhir aktif ${formatDateTime(user.lastActiveAt)}`
    : "Belum pernah aktif";
}

export default function UsersPage() {
  const { users, setUsers } = useUsers();
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<RoleFilter>("all");
  const [formOpen, setFormOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;

    const timer = window.setTimeout(() => setToast(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleAddUser = (values: NewUserValues) => {
    const user: StoreUser = {
      id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name: values.name,
      email: values.email,
      phone: values.phone,
      role: values.role,
      status: "invited",
      joinedAt: new Date().toISOString(),
      lastActiveAt: null,
    };

    setUsers((current) => [user, ...current]);
    setRole("all");
    setQuery("");
    setFormOpen(false);
    setToast(`${user.name} ditambahkan dan menunggu undangan.`);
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
      counts.set(
        option.value,
        users.filter((user) => user.role === option.value).length,
      );
    });

    return counts;
  }, [users]);

  const activeCount = users.filter((user) => user.status === "active").length;
  const invitedCount = users.filter((user) => user.status === "invited").length;

  const stats = [
    {
      key: "total",
      label: "Total Pengguna",
      value: formatNumber(users.length),
      helper: "pemilik & staf",
      icon: Users,
      iconClass: "bg-brand-soft text-brand",
    },
    {
      key: "active",
      label: "Pengguna Aktif",
      value: formatNumber(activeCount),
      helper: "bisa login",
      icon: UserCheck,
      iconClass: "bg-success-soft text-success",
    },
    {
      key: "invited",
      label: "Menunggu Undangan",
      value: formatNumber(invitedCount),
      helper: "belum bergabung",
      icon: UserX,
      iconClass: "bg-warning-soft text-warning",
    },
  ];

  const hasFilter = role !== "all" || keyword !== "";

  const resetFilter = () => {
    setRole("all");
    setQuery("");
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-tight md:text-[26px]">
            Pengguna & Hak Akses
          </h1>
          <p className="mt-0.5 text-[12px] text-muted md:text-[13px]">
            Kelola pemilik, admin, kasir, dan staf gudang dalam satu toko.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 text-[12px] font-semibold text-muted shadow-sm transition-colors hover:bg-surface-muted hover:text-foreground"
          >
            <BookOpen className="size-4" />
            Panduan Masuk
          </button>
          <button
            type="button"
            onClick={() => setFormOpen(true)}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-brand px-4 text-[12px] font-semibold text-white shadow-sm shadow-brand/25 transition-colors hover:bg-brand-strong"
          >
            <UserPlus className="size-4" />
            Tambah Pengguna
          </button>
        </div>
      </div>

      <section
        aria-label="Ringkasan pengguna"
        className="grid grid-cols-3 gap-2.5 lg:gap-3"
      >
        {stats.map((stat) => {
          const Icon = stat.icon;

          return (
            <div
              key={stat.key}
              className="rounded-2xl border border-line bg-surface p-2.5 card-shadow sm:p-3.5 lg:p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="pt-0.5 text-[9px] font-semibold uppercase tracking-[0.06em] text-muted sm:text-[10px] lg:text-[10.5px]">
                  {stat.label}
                </p>
                <span
                  className={`grid size-6 shrink-0 place-items-center rounded-md sm:size-8 sm:rounded-lg lg:size-9 ${stat.iconClass}`}
                >
                  <Icon className="size-3 sm:size-4" />
                </span>
              </div>
              <p className="mt-1.5 truncate text-[15px] font-semibold leading-none tracking-tight tabular sm:text-[22px] lg:text-[26px]">
                {stat.value}
              </p>
              <p className="mt-1 truncate text-[9px] text-muted sm:text-[10.5px]">
                {stat.helper}
              </p>
            </div>
          );
        })}
      </section>

      <div className="flex items-start gap-2 rounded-xl border border-line bg-surface px-3 py-2.5">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand" />
        <p className="text-[11px] leading-relaxed text-muted">
          <span className="font-semibold text-foreground">Akses mengikuti peran.</span>{" "}
          Pemilik memiliki akses penuh. Admin mengelola operasional, kasir memproses
          transaksi, dan gudang mengatur stok.
        </p>
      </div>

      <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative w-full flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cari nama, email, atau nomor HP…"
            aria-label="Cari pengguna"
            className="h-10 w-full rounded-lg border border-line bg-surface pl-9 pr-9 text-[12px] outline-none transition-colors placeholder:text-muted focus:border-brand/40 focus:ring-2 focus:ring-brand/10"
          />
          {query !== "" && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Hapus pencarian"
              className="absolute right-2.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-muted transition-colors hover:bg-surface-muted hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        <select
          value={role}
          onChange={(event) => setRole(event.target.value as RoleFilter)}
          aria-label="Filter peran pengguna"
          className="h-10 w-full rounded-lg border border-line bg-surface px-3 text-[12px] font-medium text-foreground outline-none transition-colors focus:border-brand/40 focus:ring-2 focus:ring-brand/10 sm:w-auto"
        >
          <option value="all">Semua peran ({roleCounts.get("all") ?? 0})</option>
          {roleOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label} ({roleCounts.get(option.value) ?? 0})
            </option>
          ))}
        </select>
      </div>

      <section
        aria-label="Daftar pengguna"
        className="overflow-hidden rounded-2xl border border-line bg-surface card-shadow"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3.5">
          <div>
            <h2 className="text-[13.5px] font-semibold">Daftar Pengguna</h2>
            <p className="text-[11px] text-muted">
              Menampilkan {formatNumber(filtered.length)} dari{" "}
              {formatNumber(users.length)} pengguna
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-md bg-success-soft px-2 py-1 text-[10px] font-semibold text-success">
            <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
            {activeCount} aktif
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <span className="mx-auto grid size-12 place-items-center rounded-xl bg-surface-muted text-muted">
              <Users className="size-6" />
            </span>
            <p className="mt-3 text-[13px] font-medium">Pengguna tidak ditemukan</p>
            <p className="mx-auto mt-1 max-w-sm text-[11.5px] leading-relaxed text-muted">
              Coba kata kunci lain atau tampilkan semua peran.
            </p>
            {hasFilter && (
              <button
                type="button"
                onClick={resetFilter}
                className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg border border-line bg-surface px-3.5 text-[11.5px] font-medium text-foreground transition-colors hover:border-brand/30 hover:text-brand"
              >
                Reset filter
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {filtered.map((user) => {
              const status = statusStyles[user.status];

              return (
                <li
                  key={user.id}
                  className="flex items-center gap-3 px-4 py-3.5"
                >
                  <span
                    className={`grid size-10 shrink-0 place-items-center rounded-lg text-[12px] font-semibold ${avatarStyles[user.role]}`}
                  >
                    {getInitials(user.name)}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <p className="truncate text-[12.5px] font-semibold">{user.name}</p>
                      {user.isCurrentUser && (
                        <span className="rounded bg-brand-soft px-1.5 py-0.5 text-[9px] font-semibold text-brand">
                          Anda
                        </span>
                      )}
                    </div>
                    <p className="truncate text-[10.5px] text-muted">{user.email}</p>
                    <p className="mt-0.5 truncate text-[10px] text-muted">
                      {activityLabel(user)}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-row items-center gap-1.5 sm:flex-col sm:items-end">
                    <span
                      className={`inline-flex rounded-md px-2 py-1 text-[10px] font-semibold ${roleStyles[user.role]}`}
                    >
                      {roleLabels[user.role]}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold ${status.className}`}
                    >
                      <span
                        className={[
                          "size-1.5 rounded-full",
                          user.status === "active"
                            ? "bg-success"
                            : user.status === "invited"
                              ? "bg-warning"
                              : "bg-muted",
                        ].join(" ")}
                        aria-hidden="true"
                      />
                      {status.label}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {formOpen && (
        <UserFormModal
          existingEmails={users.map((user) => user.email.toLowerCase())}
          onSubmit={handleAddUser}
          onClose={() => setFormOpen(false)}
        />
      )}

      {guideOpen && <LoginGuideModal onClose={() => setGuideOpen(false)} />}

      {toast && <Toast message={toast} />}
    </div>
  );
}
