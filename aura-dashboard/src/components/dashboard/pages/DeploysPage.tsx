import { useCallback, useEffect, useState } from "react";
import { Activity, RefreshCw, Server } from "lucide-react";

import { getSystemHealth } from "@/api/dashboardApi";

import {
  getErrorMessage,
  LoadingState,
  Notice,
  PageHeader,
  Panel,
} from "./PagePrimitives";

type Health = Awaited<ReturnType<typeof getSystemHealth>>;

export default function DeploysPage() {
  const [health, setHealth] = useState<Health | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setHealth(await getSystemHealth());
    } catch (loadError) {
      setHealth(null);
      setError(getErrorMessage(loadError, "Aura API is unreachable"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

  return (
    <div>
      <PageHeader
        title="System"
        description="Live health information for the Aura API."
        action={
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-white/8 px-4 text-sm text-slate-200 hover:bg-white/12"
          >
            <RefreshCw size={15} /> Refresh
          </button>
        }
      />

      {error && <div className="mb-4"><Notice>{error}</Notice></div>}
      {loading ? (
        <Panel><LoadingState label="Checking system health" /></Panel>
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          <Panel>
            <Server className="text-cyan-300" size={22} />
            <p className="mt-4 text-xs uppercase tracking-wider text-slate-500">API status</p>
            <p className="mt-2 text-xl font-bold capitalize text-emerald-300">{health?.status ?? "offline"}</p>
          </Panel>
          <Panel>
            <Activity className="text-indigo-300" size={22} />
            <p className="mt-4 text-xs uppercase tracking-wider text-slate-500">Uptime</p>
            <p className="mt-2 text-xl font-bold text-white">
              {health ? `${Math.floor(health.uptimeSeconds / 60)} minutes` : "Unavailable"}
            </p>
          </Panel>
          <Panel>
            <RefreshCw className="text-amber-300" size={22} />
            <p className="mt-4 text-xs uppercase tracking-wider text-slate-500">Last check</p>
            <p className="mt-2 text-sm font-semibold text-white">
              {health ? new Date(health.timestamp).toLocaleString() : "Unavailable"}
            </p>
          </Panel>
        </div>
      )}
    </div>
  );
}
