import {
  createContext,
  useContext,
  useState,
  type ReactNode,
} from "react";
import { mockUsers, type StoreUser, type UserRole } from "../data/users";
import { loadUsers } from "../lib/user-storage";
import { readStorage, writeStorage } from "../lib/storage";

const ACTIVE_ROLE_KEY = "kasirpro:active-role:v1";

type CurrentUserContextValue = {
  currentUser: StoreUser;
  role: UserRole;
  setRole: (role: UserRole) => void;
};

const CurrentUserContext = createContext<CurrentUserContextValue | null>(null);

function loadCurrentUser(): StoreUser {
  const users = loadUsers();
  return (
    users.find((user) => user.isCurrentUser) ??
    users[0] ??
    mockUsers[0]
  );
}

function loadActiveRole(currentUser: StoreUser): UserRole {
  const stored = readStorage<string | null>(ACTIVE_ROLE_KEY, null);
  const roles: UserRole[] = ["owner", "admin", "cashier", "warehouse"];

  return stored && roles.includes(stored as UserRole)
    ? (stored as UserRole)
    : currentUser.role;
}

export function CurrentUserProvider({ children }: { children: ReactNode }) {
  const [currentUser] = useState(loadCurrentUser);
  const [role, setRoleState] = useState<UserRole>(() => loadActiveRole(currentUser));

  const setRole = (nextRole: UserRole) => {
    setRoleState(nextRole);
    writeStorage(ACTIVE_ROLE_KEY, nextRole);
  };

  return (
    <CurrentUserContext.Provider value={{ currentUser, role, setRole }}>
      {children}
    </CurrentUserContext.Provider>
  );
}

export function useCurrentUser() {
  const context = useContext(CurrentUserContext);

  if (!context) {
    throw new Error("useCurrentUser harus dipakai di dalam CurrentUserProvider.");
  }

  return context;
}
