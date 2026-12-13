export type UserRole = "owner" | "admin" | "cashier" | "warehouse";
export type UserStatus = "active" | "invited" | "inactive";

export type StoreUser = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  status: UserStatus;
  joinedAt: string;
  lastActiveAt: string | null;
  isCurrentUser?: boolean;
};

export const roleOptions: {
  value: UserRole;
  label: string;
  description: string;
}[] = [
  {
    value: "owner",
    label: "Pemilik",
    description: "Akses penuh ke semua fitur dan pengaturan toko.",
  },
  {
    value: "admin",
    label: "Admin",
    description: "Kelola produk, transaksi, laporan, dan pesanan.",
  },
  {
    value: "cashier",
    label: "Kasir",
    description: "Proses transaksi, open bill, dan pesanan masuk.",
  },
  {
    value: "warehouse",
    label: "Gudang",
    description: "Kelola stok, produk, satuan, dan supplier.",
  },
];

export const roleLabels: Record<UserRole, string> = {
  owner: "Pemilik",
  admin: "Admin",
  cashier: "Kasir",
  warehouse: "Gudang",
};

export const mockUsers: StoreUser[] = [
  {
    id: "usr-owner",
    name: "Ardika Yudha",
    email: "ardika@warungsinarjaya.id",
    phone: "0812-3456-7890",
    role: "owner",
    status: "active",
    joinedAt: "2025-01-12T08:00:00+07:00",
    lastActiveAt: "2026-10-19T08:30:00+07:00",
    isCurrentUser: true,
  },
  {
    id: "usr-admin-1",
    name: "Siti Rahma",
    email: "siti@warungsinarjaya.id",
    phone: "0813-2222-3344",
    role: "admin",
    status: "active",
    joinedAt: "2025-03-04T09:15:00+07:00",
    lastActiveAt: "2026-10-19T07:50:00+07:00",
  },
  {
    id: "usr-cashier-1",
    name: "Budi Santoso",
    email: "budi@warungsinarjaya.id",
    phone: "0857-1111-2222",
    role: "cashier",
    status: "active",
    joinedAt: "2025-06-18T10:00:00+07:00",
    lastActiveAt: "2026-10-18T21:10:00+07:00",
  },
  {
    id: "usr-cashier-2",
    name: "Rina Wati",
    email: "rina@warungsinarjaya.id",
    phone: "0819-8888-7777",
    role: "cashier",
    status: "active",
    joinedAt: "2026-01-09T13:30:00+07:00",
    lastActiveAt: "2026-10-18T16:35:00+07:00",
  },
  {
    id: "usr-warehouse-1",
    name: "Joko Prasetyo",
    email: "joko@warungsinarjaya.id",
    phone: "0821-3333-5555",
    role: "warehouse",
    status: "invited",
    joinedAt: "2026-10-17T11:20:00+07:00",
    lastActiveAt: null,
  },
  {
    id: "usr-admin-2",
    name: "Dewi Lestari",
    email: "dewi@warungsinarjaya.id",
    phone: "0856-4444-9999",
    role: "admin",
    status: "inactive",
    joinedAt: "2025-08-22T14:45:00+07:00",
    lastActiveAt: "2026-08-30T17:05:00+07:00",
  },
];
