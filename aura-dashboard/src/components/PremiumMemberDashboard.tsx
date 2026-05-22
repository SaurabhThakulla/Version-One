// components/PremiumMemberDashboard.tsx

import {
    Crown,
    Trophy,
    Star,
} from "lucide-react";

export default function PremiumMemberDashboard() {
    return (
        <div className="bg-[rgba(15,23,42,0.75)] backdrop-blur-xl border border-yellow-500/20 rounded-3xl p-6">
            <div className="flex items-center gap-3">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-yellow-400 to-orange-500 flex items-center justify-center">
                    <Crown className="text-black" />
                </div>

                <div>
                    <h2 className="text-3xl font-bold">
                        Premium Member
                    </h2>

                    <p className="text-yellow-400">
                        Exclusive premium access
                    </p>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mt-8">
                <div className="bg-slate-900 rounded-2xl p-5">
                    <Trophy className="text-yellow-400" />

                    <h3 className="text-slate-400 mt-4">
                        XP Earned
                    </h3>

                    <p className="text-3xl font-bold mt-2">
                        12,480 XP
                    </p>
                </div>

                <div className="bg-slate-900 rounded-2xl p-5">
                    <Star className="text-violet-400" />

                    <h3 className="text-slate-400 mt-4">
                        Rank
                    </h3>

                    <p className="text-3xl font-bold mt-2">
                        Diamond
                    </p>
                </div>

                <div className="bg-slate-900 rounded-2xl p-5">
                    <Crown className="text-orange-400" />

                    <h3 className="text-slate-400 mt-4">
                        Premium Time
                    </h3>

                    <p className="text-3xl font-bold mt-2">
                        92 Days
                    </p>
                </div>
            </div>

            <div className="mt-8 bg-gradient-to-r from-yellow-500/10 to-orange-500/10 border border-yellow-500/20 rounded-2xl p-5">
                <h3 className="text-xl font-semibold">
                    Premium Benefits Active
                </h3>

                <ul className="mt-4 space-y-2 text-slate-300">
                    <li>• Advanced analytics</li>
                    <li>• Premium streak rewards</li>
                    <li>• Exclusive challenges</li>
                    <li>• Early feature access</li>
                </ul>
            </div>
        </div>
    );
}