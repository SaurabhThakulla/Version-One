import { memo } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import {
  Activity,
  CheckSquare,
  Crown,
  FileText,
  LayoutDashboard,
  LogOut,
  Settings,
  Tag,
  Utensils,
  Users,
  X,
} from "lucide-react";

import logo from "../../assets/logo.png";
import { useAuth } from "@/contexts/AuthContext";
import { useRole } from "./DashboardContext";
import { ROLES } from "./dashboardData";

type SidebarProps = {
  open: boolean;
  onClose: () => void;
};

const adminItems = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/users", label: "Users", icon: Users },
  { to: "/posts", label: "Posts", icon: FileText },
  { to: "/nutrition", label: "Nutrition", icon: Utensils },
  { to: "/deploys", label: "System", icon: Activity },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

const memberItems = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/categories", label: "Categories", icon: Tag },
  { to: "/tasks", label: "Tasks", icon: CheckSquare },
  { to: "/posts", label: "Community", icon: Users },
  { to: "/my-posts", label: "My Posts", icon: FileText },
  { to: "/nutrition", label: "Nutrition", icon: Utensils },
  { to: "/membership", label: "Membership", icon: Crown },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

export const Sidebar = memo(function Sidebar({ open, onClose }: SidebarProps) {
  const { logout, user } = useAuth();
  const { role } = useRole();
  const navigate = useNavigate();
  const items = role === ROLES.ADMIN ? adminItems : memberItems;

  function handleLogout() {
    logout();
    navigate("/login", { replace: true });
  }

  return (
    <>
      {open && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={onClose}
          className="fixed inset-0 z-30 bg-slate-950/70 backdrop-blur-sm lg:hidden"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[272px] flex-col border-r border-white/10 bg-slate-950/95 p-5 shadow-[18px_0_50px_rgba(2,6,23,0.35)] backdrop-blur-2xl transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-cyan-400 via-sky-500 to-indigo-500 shadow-[0_12px_30px_rgba(34,211,238,0.25)]">
              <img src={logo} alt="Aura" className="h-7 w-7 object-contain" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-wide text-white">Aura</h1>
              <p className="text-xs capitalize text-slate-400">{role} dashboard</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-2 text-slate-400 lg:hidden">
            <X size={18} />
          </button>
        </div>

        <nav className="mt-8 flex-1 space-y-1 overflow-y-auto">
          {items.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={onClose}
              className={({ isActive }) =>
                `flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium transition ${
                  isActive
                    ? "border border-cyan-300/20 bg-cyan-400/12 text-white shadow-[0_10px_30px_rgba(34,211,238,0.12)]"
                    : "text-slate-300 hover:bg-white/6 hover:text-white"
                }`
              }
            >
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="mt-4 border-t border-white/10 pt-4">
          <div className="mb-3 min-w-0 px-2">
            <p className="truncate text-sm font-medium text-white">{user?.username}</p>
            <p className="truncate text-xs text-slate-500">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="flex h-11 w-full items-center gap-2 rounded-xl border border-white/10 px-4 text-sm text-slate-200 hover:bg-white/8 hover:text-white"
          >
            <LogOut size={16} />
            Logout
          </button>
        </div>
      </aside>
    </>
  );
});
