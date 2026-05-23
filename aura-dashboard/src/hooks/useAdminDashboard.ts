import { useEffect, useState } from "react";
import api from "../api/axios"; // ← fix this line
import type { DashboardData } from "../types/dashboard";

export function useAdminDashboard() {
    const [dashboard, setDashboard] = useState<DashboardData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        api.get("/admin/dashboard")
            .then((res) => setDashboard(res.data.dashboard))
            .catch((err) => {
                // surface detailed error for debugging
                console.error("Failed to load admin dashboard:", err?.response ?? err);
                const message = err?.response?.data?.message ?? err?.message ?? "Failed to load dashboard";
                setError(message);
            })
            .finally(() => setLoading(false));
    }, []);

    return { dashboard, loading, error };
}