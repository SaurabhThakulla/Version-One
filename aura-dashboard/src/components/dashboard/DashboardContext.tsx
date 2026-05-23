/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState } from "react";

import type { ReactNode } from "react";

import { ROLES, type Permission, type Role, can } from "./dashboardData";

const RoleContext = createContext<{
  role: Role;
  setRole: (role: Role) => void;
}>({
  role: ROLES.ADMIN,
  setRole: () => {},
});

export function RoleProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<Role>(ROLES.ADMIN);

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
