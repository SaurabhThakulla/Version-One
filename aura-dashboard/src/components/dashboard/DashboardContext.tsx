/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext } from "react";

import type { ReactNode } from "react";

import { useAuth } from "@/contexts/AuthContext";
import { ROLES, type Role } from "./dashboardData";

const RoleContext = createContext<{ role: Role }>({
  role: ROLES.FREEMIUM,
});

function isRole(value: unknown): value is Role {
  return (
    value === ROLES.ADMIN ||
    value === ROLES.PREMIUM ||
    value === ROLES.FREEMIUM
  );
}

export function RoleProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const role = isRole(user?.role) ? user.role : ROLES.FREEMIUM;

  return (
    <RoleContext.Provider value={{ role }}>
      {children}
    </RoleContext.Provider>
  );
}

export function useRole() {
  return useContext(RoleContext);
}
