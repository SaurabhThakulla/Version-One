import { memo } from "react";

import { useRole } from "./DashboardContext";
import { ROLES } from "./dashboardData";

export const RoleSwitcher = memo(function RoleSwitcher() {
  const { role, setRole } = useRole();
  const buttons = [
    { label: "Admin", value: ROLES.ADMIN, activeClass: "bg-cyan-500 text-slate-950" },
    { label: "Premium", value: ROLES.PREMIUM, activeClass: "bg-amber-400 text-slate-950" },
    { label: "Freemium", value: ROLES.FREEMIUM, activeClass: "bg-slate-200 text-slate-950" },
  ] as const;

  return (
    <div className="fixed top-8 right-40 z-50 flex gap-1.5 rounded-full border border-white/10 bg-white/8 p-1.5 backdrop-blur-xl shadow-[0_12px_32px_rgba(2,6,23,0.3)]">
      {buttons.map(({ label, value, activeClass }) => (
        <button
          key={value}
          onClick={() => setRole(value)}
          className={`rounded-full px-3 py-1.5 font-mono text-xs font-bold tracking-wide transition-all ${
            role === value ? activeClass : "text-slate-300 hover:text-white"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
});
