// components/FreeMemberDashboard.tsx

import { Flame } from "lucide-react";

export default function FreeMemberDashboard() {
    return (
        <div className="bg-[rgba(15,23,42,0.75)] backdrop-blur-xl border border-white/10 rounded-3xl p-6">
            <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-violet-600 flex items-center justify-center">
                    <Flame />
                </div>

                <div>
                    <h2 className="text-3xl font-bold">
                        Free Member
                    </h2>

                    <p className="text-slate-400">
                        Basic access dashboard
                    </p>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-8">
                <div className="bg-slate-900 rounded-2xl p-5">
                    <h3 className="text-slate-400">
                        Daily Streak
                    </h3>

                    <p className="text-4xl font-bold mt-2">
                        12 Days
                    </p>
                </div>

                <div className="bg-slate-900 rounded-2xl p-5">
                    <h3 className="text-slate-400">
                        XP Earned
                    </h3>

                    <p className="text-4xl font-bold mt-2">
                        1,240 XP
                    </p>
                </div>
            </div>

            <div className="bg-violet-600/20 border border-violet-500/20 rounded-2xl p-5 mt-6">
                <h3 className="text-xl font-semibold">
                    Upgrade to Premium
                </h3>

                <p className="text-slate-400 mt-2">
                    Unlock advanced challenges and analytics.
                </p>

                <button className="mt-4 bg-gradient-to-r from-violet-600 to-indigo-600 px-5 py-3 rounded-xl">
                    Upgrade
                </button>
            </div>
        </div>
    );
}