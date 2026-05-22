import { createContext, useContext, useState } from "react";

import {
  Activity,
  BarChart3,
  CheckSquare,
  FileText,
  Flame,
  LayoutDashboard,
  Lock,
  Rocket,
  Settings,
  Tag,
  ThumbsUp,
  Users,
} from "lucide-react";

import type { LucideIcon } from "lucide-react";

import {
  Card,
  CardContent,
} from "@/components/ui/card";

import {
  Progress,
} from "@/components/ui/progress";

import {
  Button,
} from "@/components/ui/button";

import {
  Avatar,
  AvatarFallback,
} from "@/components/ui/avatar";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import {
  LineChart,
  Line,
  BarChart,
  Bar,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

// ─────────────────────────────────────────────
// ROLES — 1 = Admin, 2 = Premium, 3 = Freemium
// In production: replace useState in RoleProvider
// with your auth context value.
// ─────────────────────────────────────────────
export const ROLES = {
  ADMIN: 1,
  PREMIUM: 2,
  FREEMIUM: 3,
} as const;

export type Role = (typeof ROLES)[keyof typeof ROLES];

// ─────────────────────────────────────────────
// PERMISSIONS MAP — single source of truth.
// To add a new gate: one line here, nowhere else.
// ─────────────────────────────────────────────
export const PERMISSIONS = {
  adminPanel: [ROLES.ADMIN],
  userManagement: [ROLES.ADMIN],
  systemNav: [ROLES.ADMIN],
  globalStats: [ROLES.ADMIN],
  growthChart: [ROLES.ADMIN],
  allPosts: [ROLES.ADMIN],
  ownPosts: [ROLES.ADMIN, ROLES.PREMIUM, ROLES.FREEMIUM],
  votesChart: [ROLES.ADMIN, ROLES.PREMIUM],
  upgradeCard: [ROLES.FREEMIUM],
} as const;

export type Permission = keyof typeof PERMISSIONS;

// ─────────────────────────────────────────────
// can() — pure permission check
// ─────────────────────────────────────────────
export function can(role: Role, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly number[]).includes(role);
}

// ─────────────────────────────────────────────
// RoleContext + useRole hook
// ─────────────────────────────────────────────
const RoleContext = createContext<{
  role: Role;
  setRole: (r: Role) => void;
}>({ role: ROLES.ADMIN, setRole: () => { } });

function RoleProvider({ children }: { children: React.ReactNode }) {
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
  children: React.ReactNode;
  fallback?: React.ReactNode;
}) {
  const { role } = useRole();
  return can(role, permission) ? <>{children}</> : <>{fallback}</>;
}

// ─────────────────────────────────────────────
// Role Switcher — REMOVE IN PRODUCTION
// ─────────────────────────────────────────────
function RoleSwitcher() {
  const { role, setRole } = useRole();
  const btns = [
    { label: "Admin", r: ROLES.ADMIN, cls: "bg-violet-600 text-white" },
    { label: "Premium", r: ROLES.PREMIUM, cls: "bg-yellow-500 text-black" },
    { label: "Freemium", r: ROLES.FREEMIUM, cls: "bg-slate-600 text-white" },
  ] as const;
  return (
    <div className="fixed top-4 right-4 z-50 flex gap-1.5 bg-[#0f172a] border border-slate-800 rounded-2xl p-1.5">
      {btns.map(({ label, r, cls }) => (
        <button
          key={r}
          onClick={() => setRole(r)}
          className={`px-3 py-1.5 rounded-xl text-xs font-bold font-mono tracking-wide transition-all ${role === r ? cls : "text-slate-500 hover:text-slate-300"
            }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

// ─────────────────────────────────────────────
// ROLE-SCOPED DATA
// In production these come from your API calls,
// filtered server-side by the authed user.
// ─────────────────────────────────────────────

// Admin sees global user growth
const adminChartData = [
  { day: "Mon", users: 600 },
  { day: "Tue", users: 900 },
  { day: "Wed", users: 760 },
  { day: "Thu", users: 1020 },
  { day: "Fri", users: 1240 },
  { day: "Sat", users: 1510 },
  { day: "Sun", users: 1730 },
];

// Premium user sees their own post votes over time
const premiumVotesChartData = [
  { day: "Mon", votes: 12 },
  { day: "Tue", votes: 28 },
  { day: "Wed", votes: 19 },
  { day: "Thu", votes: 45 },
  { day: "Fri", votes: 38 },
  { day: "Sat", votes: 62 },
  { day: "Sun", votes: 81 },
];


// Admin sees all posts across platform
const adminPosts = [
  { title: "My 30-day streak journey", votes: 284 },
  { title: "How I hit level 15 in 2 weeks", votes: 197 },
  { title: "Best task categories for XP", votes: 143 },
  { title: "Daily routine that works for me", votes: 98 },
];

// Premium user sees only their own posts
const premiumPosts = [
  { title: "How I hit level 15 in 2 weeks", votes: 197 },
  { title: "My productivity stack for 2025", votes: 84 },
];

// Freemium user sees only their own posts
const freemiumPosts = [
  { title: "Just hit level 5 today!", votes: 18 },
  { title: "My first 7-day streak", votes: 11 },
];

// Stat cards are role-scoped
const STATS_BY_ROLE: Record<Role, {
  title: string; value: string; subtitle: string; icon: LucideIcon; color: string;
}[]> = {
  [ROLES.ADMIN]: [
    { title: "Total users", value: "1,284", subtitle: "+24 this week", icon: Users, color: "bg-violet-600" },
    { title: "Posts created", value: "3,910", subtitle: "+142 today", icon: FileText, color: "bg-green-600" },
    { title: "Tasks completed", value: "8,732", subtitle: "+67% rate", icon: CheckSquare, color: "bg-blue-600" },
    { title: "Daily active", value: "398", subtitle: "-12 vs yesterday", icon: Activity, color: "bg-orange-500" },
  ],
  [ROLES.PREMIUM]: [
    { title: "My categories", value: "6", subtitle: "across 3 topics", icon: Tag, color: "bg-violet-600" },
    { title: "My posts", value: "12", subtitle: "+2 this week", icon: FileText, color: "bg-green-600" },
    { title: "Tasks completed", value: "214", subtitle: "+67% rate", icon: CheckSquare, color: "bg-blue-600" },
    { title: "Total votes", value: "285", subtitle: "+62 this week", icon: ThumbsUp, color: "bg-orange-500" },
  ],
  [ROLES.FREEMIUM]: [
    { title: "My categories", value: "2", subtitle: "1 topic", icon: Tag, color: "bg-violet-600" },
    { title: "My posts", value: "2", subtitle: "this month", icon: FileText, color: "bg-green-600" },
    { title: "Tasks completed", value: "38", subtitle: "+12% rate", icon: CheckSquare, color: "bg-blue-600" },
    { title: "Total votes", value: "29", subtitle: "+7 this week", icon: ThumbsUp, color: "bg-orange-500" },
  ],
};

const leaderboard = [
  { rank: 1, name: "saurabh_a", level: 18, xp: "1,740 XP", color: "bg-yellow-500" },
  { rank: 2, name: "m_kumar", level: 14, xp: "1,320 XP", color: "bg-zinc-400" },
  { rank: 3, name: "priya_r", level: 11, xp: "1,050 XP", color: "bg-orange-500" },
  { rank: 4, name: "dev_v", level: 9, xp: "870 XP", color: "bg-orange-700" },
];

const xpLevels = [
  { label: "Lv 1-5", value: 72 },
  { label: "Lv 6-10", value: 18 },
  { label: "Lv 11-20", value: 7 },
  { label: "Lv 20+", value: 3 },
];

// ─────────────────────────────────────────────
// TYPES
// ─────────────────────────────────────────────
type SidebarItemProps = {
  icon: LucideIcon;
  label: string;
  active?: boolean;
  locked?: boolean;
};

type StatCardProps = {
  title: string;
  value: string;
  subtitle: string;
  icon: LucideIcon;
  color: string;
};

// ─────────────────────────────────────────────
// SidebarItem
// ─────────────────────────────────────────────
function SidebarItem({
  icon: Icon,
  label,
  active = false,
  locked = false,
}: SidebarItemProps) {
  return (
    <button
      disabled={locked}
      className={`w-full flex items-center gap-3 px-4 py-3 rounded-2xl transition-all duration-200 ${active
          ? "bg-violet-600/20 text-white border border-violet-500/30"
          : locked
            ? "text-slate-600 cursor-not-allowed"
            : "text-slate-400 hover:bg-slate-900"
        }`}
    >
      <Icon size={18} />
      <span className="font-medium text-sm">{label}</span>
      {locked && <Lock size={12} className="ml-auto text-slate-600" />}
    </button>
  );
}

// ─────────────────────────────────────────────
// StatCard
// ─────────────────────────────────────────────
function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  color,
}: StatCardProps) {
  return (
    <Card className="bg-[#0f172a] border border-slate-800 rounded-2xl shadow-none">
      <CardContent className="p-5">
        <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${color}`}>
          <Icon className="text-white" size={20} />
        </div>

        <div className="mt-5">
          <p className="text-slate-400 text-sm">{title}</p>
          <h2 className="text-3xl font-bold mt-2 text-white">{value}</h2>
          <p className="text-green-400 mt-2 text-sm">{subtitle}</p>
        </div>
      </CardContent>
    </Card>
  );
}

// ─────────────────────────────────────────────
// LockedOverlay
// ─────────────────────────────────────────────
function LockedOverlay({ message }: { message: string }) {
  return (
    <div className="absolute inset-0 rounded-2xl bg-[#020617]/80 backdrop-blur-sm flex flex-col items-center justify-center gap-3 z-10 border border-dashed border-slate-700">
      <Lock size={28} className="text-slate-500" />
      <p className="text-slate-400 text-sm text-center leading-snug whitespace-pre-line">
        {message}
      </p>
      <Button size="sm" className="bg-violet-600 hover:bg-violet-700 rounded-xl">
        Upgrade
      </Button>
    </div>
  );
}

// ─────────────────────────────────────────────
// AppContent
// ─────────────────────────────────────────────
function AppContent() {
  const { role } = useRole();

  const canManageUsers = useCan("userManagement");
  const canSeeSystem = useCan("systemNav");
  const showUpgrade = useCan("upgradeCard");
  const canSeeGrowth = useCan("growthChart");       // admin only
  const canSeeVotes = useCan("votesChart");         // admin + premium

  const isAdmin = role === ROLES.ADMIN;
  const isPremium = role === ROLES.PREMIUM;
  const isFreemium = role === ROLES.FREEMIUM;

  // Role-scoped data
  const stats = STATS_BY_ROLE[role];
  const myPosts = isAdmin ? adminPosts : isPremium ? premiumPosts : freemiumPosts;
  const chartData = isAdmin
    ? adminChartData
    : isPremium
      ? premiumVotesChartData
      : [];

  const chartTitle = isAdmin ? "User growth" : "My votes this week";
  const chartDataKey = isAdmin ? "users" : "votes";
  const postsTitle = isAdmin ? "Most voted posts" : "My posts";
  

  return (
    <div className="min-h-screen bg-[#020617] text-white flex overflow-hidden">
      {/* Role Switcher — remove in production */}
      <RoleSwitcher />

      {/* Sidebar */}
      <aside className="w-[240px] border-r border-slate-800 bg-[#020617] p-5 flex flex-col justify-between">
        <div>
          {/* Logo */}
          <div className="flex items-center gap-3 mb-10">
            <div className="w-11 h-11 rounded-2xl bg-violet-600 flex items-center justify-center">
              <Rocket size={20} />
            </div>

            <div>
              <h1 className="text-xl font-bold">AuraAdmin</h1>
              <p className="text-slate-400 text-sm">Control panel</p>
            </div>
          </div>

          {/* Navigation */}
          <div className="space-y-8">
            <div>
              <p className="text-xs uppercase text-slate-500 mb-4">Overview</p>
              <div className="space-y-2">
                <SidebarItem icon={LayoutDashboard} label="Dashboard" active />
                <SidebarItem icon={Users} label="Users" locked={!canManageUsers} />
              </div>
            </div>

            <div>
              <p className="text-xs uppercase text-slate-500 mb-4">Content</p>
              <div className="space-y-2">
                <SidebarItem icon={FileText} label="Posts" />
                <SidebarItem icon={CheckSquare} label="Tasks" />
              </div>
            </div>

            <div>
              <p className="text-xs uppercase text-slate-500 mb-4">Engagement</p>
              <div className="space-y-2">
                <SidebarItem icon={Flame} label="Streaks" />
                <SidebarItem icon={BarChart3} label="Activity" />
              </div>
            </div>

            {canSeeSystem && (
              <div>
                <p className="text-xs uppercase text-slate-500 mb-4">System</p>
                <SidebarItem icon={Settings} label="Settings" />
              </div>
            )}
          </div>
        </div>

        {/* Upgrade Card — freemium only */}
        {showUpgrade && (
          <Card className="bg-gradient-to-br from-violet-600/20 to-indigo-900/20 border border-violet-500/20 rounded-2xl">
            <CardContent className="p-5">
              <div className="w-14 h-14 rounded-xl bg-violet-500/20 flex items-center justify-center mb-4">
                <Rocket size={24} className="text-violet-300" />
              </div>
              <h3 className="text-xl font-semibold">Upgrade to Pro</h3>
              <p className="text-slate-400 mt-2 text-sm">Unlock advanced analytics</p>
              <Button className="w-full mt-5 rounded-xl bg-violet-600 hover:bg-violet-700 h-11">
                Upgrade Now
              </Button>
            </CardContent>
          </Card>
        )}
      </aside>

      {/* Main */}
      <main className="flex-1 p-6 lg:p-7 bg-[#020617] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
            <p className="text-slate-400 mt-2">
              {isAdmin
                ? "Welcome back. Here's your analytics overview."
                : isPremium
                  ? "Welcome back. Here's your content overview."
                  : "Welcome back. Here's your activity overview."}
            </p>
          </div>

          <div className="flex items-center gap-4">
            <div className="px-4 py-2 rounded-xl border border-green-500/20 bg-green-500/10 text-green-400 text-sm">
              Live
            </div>
            <Avatar className="w-10 h-10 border border-slate-700">
              <AvatarFallback className="bg-slate-900 text-white text-sm">
                {isAdmin ? "SA" : isPremium ? "MK" : "GU"}
              </AvatarFallback>
            </Avatar>
          </div>
        </div>

        {/* Admin Panel — admin only */}
        <Can permission="adminPanel">
          <div className="mb-5 p-5 rounded-2xl border border-violet-500/20 bg-gradient-to-r from-violet-600/10 to-indigo-900/10">
            <div className="flex items-center gap-2 mb-4">
              <h2 className="font-bold text-base">Admin Controls</h2>
              <span className="ml-auto text-[10px] font-mono text-slate-500 border border-slate-700 rounded px-1.5 py-0.5">
                ROLE 1 ONLY
              </span>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: "Total Revenue", value: "$48.2k", color: "text-green-400" },
                { label: "Flagged Content", value: "14", color: "text-red-400" },
                { label: "System Health", value: "99.8%", color: "text-green-400" },
              ].map(({ label, value, color }) => (
                <div key={label} className="bg-[#020617] border border-slate-800 rounded-xl p-4">
                  <p className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                    {label}
                  </p>
                  <p className={`text-2xl font-bold mt-1 ${color}`}>{value}</p>
                  <button className="mt-2 text-xs text-violet-400 hover:text-violet-300">
                    View details →
                  </button>
                </div>
              ))}
            </div>
          </div>
        </Can>

        {/* Stats — role-scoped */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
          {stats.map((s) => (
            <StatCard key={s.title} {...s} />
          ))}
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 mt-5">
          <Card className="xl:col-span-2 bg-[#0f172a] border border-slate-800 rounded-2xl relative overflow-hidden">
            <CardContent className="p-5 relative">

              <div
                className={`${isFreemium ? "blur-md pointer-events-none select-none opacity-40" : ""
                  }`}
              >
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-2xl font-semibold">{chartTitle}</h2>

                  <Select defaultValue="7days">
                    <SelectTrigger className="w-[130px] bg-[#111827] border-slate-700 text-sm">
                      <SelectValue />
                    </SelectTrigger>

                    <SelectContent>
                      <SelectItem value="7days">7 Days</SelectItem>
                      <SelectItem value="30days">30 Days</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="h-[320px]">
                  <ResponsiveContainer width="100%" height="100%">
                    {isAdmin ? (
                      <LineChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis dataKey="day" stroke="#94a3b8" />
                        <YAxis stroke="#94a3b8" />
                        <Tooltip />
                        <Line
                          type="monotone"
                          dataKey={chartDataKey}
                          stroke="#8b5cf6"
                          strokeWidth={3}
                        />
                      </LineChart>
                    ) : (
                      <BarChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis dataKey="day" stroke="#94a3b8" />
                        <YAxis stroke="#94a3b8" />
                        <Tooltip />
                        <Bar
                          dataKey={chartDataKey}
                          radius={[8, 8, 0, 0]}
                          fill="#8b5cf6"
                        />
                      </BarChart>
                    )}
                  </ResponsiveContainer>
                </div>
              </div>

              {isFreemium && (
                <div className="absolute inset-0 flex flex-col items-center justify-center z-20">
                  <div className="bg-[#111827]/90 border border-purple-500/30 px-6 py-5 rounded-2xl backdrop-blur-xl text-center shadow-2xl">
                    <h3 className="text-2xl font-bold text-white mb-2">
                      Unlock Premium
                    </h3>

                    <p className="text-slate-400 text-sm mb-4">
                      Access vote analytics and advanced insights
                    </p>

                    <button className="bg-gradient-to-r from-purple-500 to-pink-500 hover:scale-105 transition-all duration-300 px-5 py-2 rounded-xl font-semibold">
                      Upgrade Now
                    </button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* XP — all roles */}
          <Card className="bg-gradient-to-br from-[#0b1220] via-[#111827] to-[#1a1033] border border-purple-500/20 rounded-3xl relative overflow-hidden shadow-[0_0_40px_rgba(139,92,246,0.12)]">

            {/* Glow Effects */}
            <div className="absolute top-0 right-0 w-40 h-40 bg-purple-500/10 blur-3xl rounded-full" />
            <div className="absolute bottom-0 left-0 w-32 h-32 bg-pink-500/10 blur-3xl rounded-full" />

            <CardContent className="p-6 relative z-10">

              {/* Header */}
              <div className="flex items-center justify-between mb-8">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight">
                    Your XP Levels
                  </h2>

                  <p className="text-slate-400 text-sm mt-1">
                    Track your current progression journey
                  </p>
                </div>

                <Select defaultValue="level">
                  <SelectTrigger className="w-[130px] bg-[#0f172a]/80 border border-slate-700 rounded-xl text-sm backdrop-blur-md">
                    <SelectValue />
                  </SelectTrigger>

                  <SelectContent>
                    <SelectItem value="level">By level</SelectItem>
                    <SelectItem value="xp">By XP</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* XP Rows */}
              <div className="space-y-6">

                {[
                  { level: "Lv 1-5", value: 72 },
                  { level: "Lv 6-10", value: 18 },
                  { level: "Lv 11-20", value: 7 },
                  { level: "Lv 20+", value: 3 },
                ].map((item, index) => (
                  <div key={index} className="space-y-2">

                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-slate-200">
                        {item.level}
                      </span>

                      <span className="text-sm text-purple-300 font-semibold">
                        {item.value}%
                      </span>
                    </div>

                    {/* Progress Bar */}
                    <div className="h-3 bg-slate-800/80 rounded-full overflow-hidden border border-slate-700">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-purple-500 via-pink-500 to-purple-400 transition-all duration-700"
                        style={{ width: `${item.value}%` }}
                      />
                    </div>

                  </div>
                ))}

              </div>

              {/* Bottom Card */}
              <div className="mt-8 bg-gradient-to-r from-purple-500/10 to-pink-500/10 border border-purple-500/20 rounded-2xl p-4 backdrop-blur-md">
                <div className="flex items-center justify-between">

                  <div>
                    <p className="text-sm text-slate-400">
                      Current Rank
                    </p>

                    <h3 className="text-lg font-bold mt-1">
                      Elite Aura User 
                    </h3>
                  </div>

                  <div className="text-right">
                    <p className="text-sm text-slate-400">
                      Total XP
                    </p>

                    <h3 className="text-xl font-bold text-purple-300 mt-1">
                      12,840
                    </h3>
                  </div>

                </div>
              </div>

            </CardContent>
          </Card>

          {/* Posts — role-scoped, all roles see their own */}
          <Card className="bg-[#0f172a] border border-slate-800 rounded-2xl relative overflow-hidden">
            <CardContent className="p-5">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-semibold">{postsTitle}</h2>
                <Button variant="outline" className="rounded-xl border-slate-700 bg-slate-900">
                  {isAdmin ? "This week" : "All time"}
                </Button>
              </div>

              <div className="space-y-5">
                {myPosts.map(function (post) {
                  return (
                    <div
                      key={post.title}
                      className="flex items-center justify-between border-b border-slate-800 pb-4"
                    >
                      <div className="flex items-center gap-4">
                        <div className="w-9 h-9 rounded-xl bg-violet-500/10 flex items-center justify-center">
                          <FileText className="text-violet-400" size={16} />
                        </div>
                        <p className="text-sm">{post.title}</p>
                      </div>
                      <span className="text-green-400 font-medium">+{post.votes}</span>
                    </div>
                  );
                })}
              </div>

              {/* Freemium sees their posts but with upgrade nudge at bottom */}
              {isFreemium && (
                <div className="mt-4 p-3 rounded-xl bg-violet-600/10 border border-violet-500/20 text-center">
                  <p className="text-xs text-slate-400">
                    Upgrade to <span className="text-violet-400 font-semibold">Premium</span> to unlock detailed vote analytics
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}

// Wrap with RoleProvider at the root
export default function App() {
  return (
    <RoleProvider>
      <AppContent />
    </RoleProvider>
  );
}