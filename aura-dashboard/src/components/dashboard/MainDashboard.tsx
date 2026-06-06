import { useState } from "react";
import { Menu } from "lucide-react";
import { Navigate, Route, Routes } from "react-router-dom";

import { useRole } from "./DashboardContext";
import { ROLES } from "./dashboardData";
import { Sidebar } from "./Sidebar";
import CategoriesPage from "./pages/CategoriesPage";
import DashboardView from "./DashboardView";
import DeploysPage from "./pages/DeploysPage";
import MembershipPage from "./pages/MembershipPage";
import MyPostsPage from "./pages/MyPostsPage";
import NutritionPage from "./pages/NutritionPage";
import PostsPage from "./pages/PostsPage";
import SettingsPage from "./pages/SettingsPage";
import TasksPage from "./pages/TasksPage";
import UsersPage from "./pages/UsersPage";

function AdminOnly({ children }: { children: React.ReactNode }) {
  const { role } = useRole();
  return role === ROLES.ADMIN ? <>{children}</> : <Navigate to="/dashboard" replace />;
}

function MemberOnly({ children }: { children: React.ReactNode }) {
  const { role } = useRole();
  return role !== ROLES.ADMIN ? <>{children}</> : <Navigate to="/dashboard" replace />;
}

export function MainDashboard() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="flex min-h-screen bg-transparent text-slate-100 selection:bg-cyan-400/30 selection:text-white">
      <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />

      <main className="min-w-0 flex-1 overflow-y-auto bg-transparent p-4 lg:p-6">
        <button
          type="button"
          onClick={() => setMenuOpen(true)}
          className="mb-4 inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-slate-950/70 px-3 text-sm text-slate-200 lg:hidden"
        >
          <Menu size={18} />
          Menu
        </button>

        <Routes>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<DashboardView />} />
          <Route
            path="categories"
            element={<MemberOnly><CategoriesPage /></MemberOnly>}
          />
          <Route
            path="tasks"
            element={<MemberOnly><TasksPage /></MemberOnly>}
          />
          <Route path="nutrition" element={<NutritionPage />} />
          <Route path="posts" element={<PostsPage />} />
          <Route
            path="my-posts"
            element={<MemberOnly><MyPostsPage /></MemberOnly>}
          />
          <Route
            path="membership"
            element={<MemberOnly><MembershipPage /></MemberOnly>}
          />
          <Route
            path="users"
            element={<AdminOnly><UsersPage /></AdminOnly>}
          />
          <Route
            path="deploys"
            element={<AdminOnly><DeploysPage /></AdminOnly>}
          />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </main>
    </div>
  );
}
