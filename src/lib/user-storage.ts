import { mockUsers, type StoreUser } from "../data/users";
import { readStorage, writeStorage } from "./storage";

export const USERS_STORAGE_KEY = "kasirpro:users:v1";

type StoredUsers = {
  version: 1;
  users: StoreUser[];
};

export function loadUsers(): StoreUser[] {
  const stored = readStorage<Partial<StoredUsers> | null>(USERS_STORAGE_KEY, null);

  if (!stored || stored.version !== 1 || !Array.isArray(stored.users)) {
    return mockUsers;
  }

  return stored.users.filter(
    (user) =>
      user !== null &&
      typeof user === "object" &&
      typeof user.id === "string" &&
      typeof user.name === "string" &&
      typeof user.email === "string" &&
      typeof user.role === "string",
  );
}

export function saveUsers(users: StoreUser[]): void {
  const payload: StoredUsers = { version: 1, users };
  writeStorage(USERS_STORAGE_KEY, payload);
}
