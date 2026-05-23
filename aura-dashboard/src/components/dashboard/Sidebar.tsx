import { memo } from "react";
import { NavLink, useLocation } from "react-router-dom";

import {
  Lock,
  Rocket,
  LogOut,
  Settings,
  Users,
  Tag,
  CheckSquare,
  FileText,
  Activity,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useNavigate } from "react-router-dom";

import logo from "../../assets/logo.png";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";

import { sidebarGroups } from "./dashboardData";

type SidebarProps = {
  canManageUsers: boolean;
  canSeeSystem: boolean;
  showUpgrade: boolean;
};

function mapLabelToPath(label: string) {
  return (
    "/" +
    label
      .toLowerCase()
      .replace(/\s+/g, "-")
      .replace(/[^a-z0-9-]/g, "")
  );
}

function SidebarItem({
  icon: Icon,
  label,
  locked = false,
  to,
}: {
  icon: LucideIcon;
  label: string;
  locked?: boolean;
  to?: string;
}) {
  const path = to ?? mapLabelToPath(label);
  const location = useLocation();
  function normalize(p: string) {
    if (!p) return p;
    // strip query and hash if present (location.pathname won't have them, but be safe)
    const noQuery = p.split(/[?#]/)[0];
    if (noQuery.length > 1 && noQuery.endsWith("/")) return noQuery.slice(0, -1);
    return noQuery;
  }
  const current = normalize(location.pathname);
  const target = normalize(path);
  const manuallyActive = current === target || current.startsWith(target + "/") || (target !== "/" && target.startsWith(current + "/"));

  if (locked) {
    return (
      <div className="flex w-full items-center gap-3 rounded-2xl px-4 py-3 cursor-not-allowed text-slate-500">
        <Icon size={18} />
        <span className="text-sm font-medium">{label}</span>
        <Lock size={12} className="ml-auto text-slate-500" />
      </div>
    );
  }

  return (
    <NavLink
      to={path}
      className={({ isActive }) =>
        `flex w-full items-center gap-3 rounded-2xl px-4 py-3 transition-all duration-200 ${
          (isActive || manuallyActive)
            ? "border border-cyan-300/20 bg-cyan-400/12 text-white shadow-[0_10px_30px_rgba(34,211,238,0.12)]"
            : "text-slate-300 hover:bg-white/6 hover:text-white"
        }`
      }
    >
      <Icon size={18} />
      <span className="text-sm font-medium">{label}</span>
    </NavLink>
  );
}

export const Sidebar = memo(function Sidebar({
  canManageUsers,
  canSeeSystem,
  showUpgrade,
}: SidebarProps) {
  const { logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };
  
  return (
    <aside className="flex w-[272px] flex-col justify-between border-r border-white/10 bg-slate-950/55 p-5 shadow-[18px_0_50px_rgba(2,6,23,0.25)] backdrop-blur-2xl">
      <div>
        <div className="mb-10 flex items-center gap-3 rounded-full">
          <div className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-cyan-400 via-sky-500 to-indigo-500 shadow-[0_12px_30px_rgba(34,211,238,0.25)]">
            <img src={logo} alt="AuraAdmin" className="h-7 w-7 object-contain" />
          </div>

          <div>
            <h1 className="text-xl font-bold tracking-wide text-white">AuraAdmin</h1>
            <p className="text-sm text-slate-400">Control panel</p>
          </div>
        </div>

        <div className="space-y-8">
          {!canManageUsers ? (
            <div>
              <p className="mb-4 text-[10px] uppercase tracking-[0.28em] text-slate-500">
                Explore
              </p>
              <div className="space-y-2">
                <SidebarItem icon={Users} label="Dashboard" to="/dashboard" />
                <SidebarItem icon={Tag} label="Categories" to="/categories" />
                <SidebarItem icon={CheckSquare} label="Tasks" to="/tasks" />
                <SidebarItem icon={Activity} label="Nutrition" to="/nutrition" />
                <SidebarItem icon={FileText} label="My Posts" to="/my-posts" />
              </div>
            </div>
          ) : (
            sidebarGroups.map((group) => {
              const visibleItems = group.items;

              return (
                <div key={group.title}>
                  <p className="mb-4 text-[10px] uppercase tracking-[0.28em] text-slate-500">
                    {group.title}
                  </p>
                  <div className="space-y-2">
                    {visibleItems.map((item) => (
                      <SidebarItem key={item.label} {...item} to={mapLabelToPath(item.label)} />
                    ))}
                  </div>
                </div>
              );
            })
          )}

          {canSeeSystem && (
            <div>
              <p className="mb-4 text-[10px] uppercase tracking-[0.28em] text-slate-500">
                System
              </p>
              <div className="space-y-2">
                <SidebarItem icon={Settings} label="Settings" to="/settings" />
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="space-y-3">
        {/* {showUpgrade && (
          <Card className="rounded-3xl border border-white/10 bg-gradient-to-br from-cyan-400/10 via-sky-500/10 to-indigo-500/10 shadow-[0_18px_50px_rgba(2,6,23,0.25)]">
            <CardContent className="p-5">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-cyan-300/20 bg-gradient-to-br from-cyan-400/25 to-indigo-500/25">
                <Rocket size={24} className="text-cyan-200" />
              </div>
              <h3 className="text-xl font-semibold text-white">Upgrade to Pro</h3>
              <p className="mt-2 text-sm text-slate-300">Unlock advanced analytics</p>
              <Button className="mt-5 h-11 w-full rounded-xl bg-cyan-400 text-slate-950 hover:bg-cyan-300">
                Upgrade Now
              </Button>
            </CardContent>
          </Card>
        )} */}

        <Button
          type="button"
          onClick={handleLogout}
          variant="outline"
          className="h-11 w-full justify-start gap-2 rounded-xl border-white/15 bg-slate-900/70 text-slate-200 hover:bg-slate-800 hover:text-white"
        >
          <LogOut size={16} />
          Logout
        </Button>
      </div>
    </aside>
  );
});
