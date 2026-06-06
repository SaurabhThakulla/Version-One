import { useCallback, useEffect, useMemo, useState } from "react";
import { ShieldCheck, Trash2, Users } from "lucide-react";

import {
  deleteAdminUser,
  getAdminDashboardData,
  updateAdminUserRole,
} from "@/api/dashboardApi";
import { useAuth, type AuthRole } from "@/contexts/AuthContext";
import type { User } from "@/types/dashboard";

import {
  EmptyState,
  getErrorMessage,
  LoadingState,
  Notice,
  PageHeader,
  Panel,
  SearchInput,
} from "./PagePrimitives";

const roles: AuthRole[] = ["freemium", "premium", "admin"];

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const dashboard = await getAdminDashboardData();
      setUsers(dashboard.data.users);
    } catch (loadError) {
      setError(getErrorMessage(loadError, "Failed to load users"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

  const filteredUsers = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return users;
    return users.filter((user) =>
      [user.username, user.email, user.role].some((value) =>
        value.toLowerCase().includes(normalized)
      )
    );
  }, [query, users]);

  async function changeRole(id: string, role: AuthRole) {
    setBusyId(id);
    setError(null);
    try {
      const response = await updateAdminUserRole(id, role);
      setUsers((items) =>
        items.map((item) =>
          item.id === id ? { ...item, role: response.data.user.role } : item
        )
      );
    } catch (updateError) {
      setError(getErrorMessage(updateError, "Failed to update role"));
    } finally {
      setBusyId(null);
    }
  }

  async function removeUser(target: User) {
    if (!window.confirm(`Delete ${target.username} and all of their data?`)) return;
    setBusyId(target.id);
    setError(null);
    try {
      await deleteAdminUser(target.id);
      setUsers((items) => items.filter((item) => item.id !== target.id));
    } catch (deleteError) {
      setError(getErrorMessage(deleteError, "Failed to delete user"));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="Users"
        description="Manage account access, plan roles, and user records."
        action={
          <div className="flex items-center gap-2 rounded-full border border-cyan-300/20 bg-cyan-400/10 px-3 py-2 text-xs text-cyan-100">
            <Users size={15} />
            {users.length} accounts
          </div>
        }
      />

      {error && <div className="mb-4"><Notice>{error}</Notice></div>}

      <Panel>
        <SearchInput value={query} onChange={setQuery} placeholder="Search name, email, or role" />

        {loading ? (
          <LoadingState label="Loading users" />
        ) : filteredUsers.length === 0 ? (
          <div className="mt-4">
            <EmptyState title="No users found" description="Try a different search." />
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-3 py-3">User</th>
                  <th className="px-3 py-3">Role</th>
                  <th className="px-3 py-3">Level</th>
                  <th className="px-3 py-3">Joined</th>
                  <th className="px-3 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((user) => {
                  const isCurrentUser = user.id === currentUser?.id;
                  return (
                    <tr key={user.id} className="border-t border-white/8">
                      <td className="px-3 py-4">
                        <div className="font-medium text-white">{user.username}</div>
                        <div className="mt-0.5 text-xs text-slate-400">{user.email}</div>
                      </td>
                      <td className="px-3 py-4">
                        <label className="relative inline-flex items-center">
                          <ShieldCheck className="pointer-events-none absolute left-2.5 text-cyan-300" size={14} />
                          <select
                            value={user.role}
                            disabled={isCurrentUser || busyId === user.id}
                            onChange={(event) =>
                              void changeRole(user.id, event.target.value as AuthRole)
                            }
                            className="h-9 rounded-xl border border-white/10 bg-slate-950/70 pl-8 pr-3 text-xs capitalize text-white outline-none disabled:opacity-50"
                          >
                            {roles.map((role) => (
                              <option key={role} value={role}>{role}</option>
                            ))}
                          </select>
                        </label>
                      </td>
                      <td className="px-3 py-4 text-slate-300">
                        Level {user.level} <span className="text-slate-500">({user.xp} XP)</span>
                      </td>
                      <td className="px-3 py-4 text-slate-400">
                        {new Date(user.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-3 py-4 text-right">
                        <button
                          type="button"
                          disabled={isCurrentUser || busyId === user.id}
                          onClick={() => void removeUser(user)}
                          className="inline-flex h-9 items-center gap-2 rounded-xl border border-rose-400/20 bg-rose-500/10 px-3 text-xs text-rose-200 transition hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Trash2 size={14} />
                          Delete
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
