import { useEffect, useState } from "react";
import type { StoreUser } from "../data/users";
import { loadUsers, saveUsers } from "../lib/user-storage";

export function useUsers() {
  const [users, setUsers] = useState<StoreUser[]>(() => loadUsers());

  useEffect(() => {
    saveUsers(users);
  }, [users]);

  return { users, setUsers };
}
