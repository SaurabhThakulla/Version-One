/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useState } from "react";

import type { ReactNode } from "react";

import { useAuth } from "@/contexts/AuthContext";

import { ROLES, type Permission, type Role, can } from "./dashboardData";

const RoleContext = createContext<{
  role: Role;
  setRole: (role: Role) => void;
}>({
  role: ROLES.FREEMIUM,
  setRole: () => {},
});

function isRole(value: unknown): value is Role {
  return value === ROLES.ADMIN || value === ROLES.PREMIUM || value === ROLES.FREEMIUM;
}

export function RoleProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [roleOverride, setRoleOverride] = useState<{ userId: string | null; role: Role } | null>(null);
  const userRole = isRole(user?.role) ? user.role : ROLES.FREEMIUM;
  const role = user ? (roleOverride?.userId === user.id ? roleOverride.role : userRole) : ROLES.FREEMIUM;
  const setRole = useCallback(
    (nextRole: Role) => {
      setRoleOverride({ userId: user?.id ?? null, role: nextRole });
    },
    [user?.id]
  );

  return (
    <RoleContext.Provider value={{ role, setRole }}>
      {children}
    </RoleContext.Provider>
  );
}

export function useRole() {
  return useContext(RoleContext);
}

export function useCan(permission: Permission): boolean {
  const { role } = useRole();
  return can(role, permission);
}

export function Can({
  permission,
  children,
  fallback = null,
}: {
  permission: Permission;
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const { role } = useRole();
  return can(role, permission) ? <>{children}</> : <>{fallback}</>;
}
