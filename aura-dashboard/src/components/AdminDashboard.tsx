// components/AdminDashboard.tsx

export default function AdminDashboard() {
    return (
        <div className="bg-[rgba(15,23,42,0.75)] backdrop-blur-xl border border-white/10 rounded-3xl p-6">
            <h2 className="text-3xl font-bold">
                Admin Dashboard
            </h2>

            <p className="text-slate-400 mt-2">
                Full control over analytics and users.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mt-6">
                <div className="bg-slate-900 rounded-2xl p-5">
                    <h3 className="text-slate-400">
                        Total Users
                    </h3>

                    <p className="text-4xl font-bold mt-2">
                        12,840
                    </p>
                </div>

                <div className="bg-slate-900 rounded-2xl p-5">
                    <h3 className="text-slate-400">
                        Revenue
                    </h3>

                    <p className="text-4xl font-bold mt-2">
                        ₹84K
                    </p>
                </div>

                <div className="bg-slate-900 rounded-2xl p-5">
                    <h3 className="text-slate-400">
                        Premium Users
                    </h3>

                    <p className="text-4xl font-bold mt-2">
                        1,240
                    </p>
                </div>
            </div>
        </div>
    );
}