import { useCan } from "./DashboardContext";
import { RoleSwitcher } from "./RoleSwitcher";
import { Sidebar } from "./Sidebar";
import { Routes, Route, Navigate } from "react-router-dom";
import CategoriesPage from "./pages/CategoriesPage";
import TasksPage from "./pages/TasksPage";
import NutritionPage from "./pages/NutritionPage";
import MyPostsPage from "./pages/MyPostsPage";
import PostsPage from "./pages/PostsPage";
import DeploysPage from "./pages/DeploysPage";
import SettingsPage from "./pages/SettingsPage";
import DashboardView from "./DashboardView";
// layout-only: pages render content

export function MainDashboard() {
  const canManageUsers = useCan("userManagement");
  const canSeeSystem = useCan("systemNav");
  const showUpgrade = useCan("upgradeCard");

  return (
    <div className="flex min-h-screen overflow-hidden bg-transparent text-slate-100 selection:bg-cyan-400/30 selection:text-white">
      <RoleSwitcher />

      <Sidebar canManageUsers={canManageUsers} canSeeSystem={canSeeSystem} showUpgrade={showUpgrade} />

      <main className="flex-1 overflow-y-auto bg-transparent p-4 lg:p-6">
        <Routes>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<DashboardView />} />
          <Route path="categories" element={<CategoriesPage />} />
          <Route path="tasks" element={<TasksPage />} />
          <Route path="nutrition" element={<NutritionPage />} />
          <Route path="my-posts" element={<MyPostsPage />} />
          <Route path="users" element={<Navigate to="/dashboard" replace />} />
          <Route path="posts" element={<PostsPage />} />
          <Route path="deploys" element={<DeploysPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Routes>
      </main>
    </div>
  );
}
