import { useCallback, useEffect, useState } from "react";
import type { StoreUser } from "../data/users";
import { useCurrentUser } from "../context/CurrentUserContext";
import {
  describeUserError,
  fetchUsers,
  mapApiStoreUser,
} from "../lib/users-api";

export function useUsers() {
  const { session } = useCurrentUser();
  const currentUserId = session?.user.id;
  const [users, setUsers] = useState<StoreUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const apiUsers = await fetchUsers();
      setUsers(apiUsers.map((user) => mapApiStoreUser(user, currentUserId)));
    } catch (loadError) {
      setError(describeUserError(loadError));
    } finally {
      setLoading(false);
    }
  }, [currentUserId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { users, loading, error, reload };
}
