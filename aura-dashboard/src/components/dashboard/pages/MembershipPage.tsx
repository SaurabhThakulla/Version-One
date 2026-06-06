import { useCallback, useEffect, useState } from "react";
import { Check, Coins, Crown } from "lucide-react";

import {
  getShop,
  purchaseMembershipWithCoins,
  type Shop,
} from "@/api/dashboardApi";
import { useAuth } from "@/contexts/AuthContext";

import {
  getErrorMessage,
  LoadingState,
  Notice,
  PageHeader,
  Panel,
} from "./PagePrimitives";

function formatMoney(priceMinor: number, currency: string) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: priceMinor % 100 === 0 ? 0 : 2,
  }).format(priceMinor / 100);
}

function getBillingLabel(durationDays: number) {
  if (durationDays === 7) return "per week";
  if (durationDays === 30) return "per month";
  if (durationDays === 365) return "per year";
  return `for ${durationDays} days`;
}

function getDaysRemaining(endsAt: string) {
  const remainingMs = new Date(endsAt).getTime() - Date.now();
  return Math.max(0, Math.ceil(remainingMs / (24 * 60 * 60 * 1000)));
}

export default function MembershipPage() {
  const { refreshUser } = useAuth();
  const [shop, setShop] = useState<Shop | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setShop(await getShop());
    } catch (loadError) {
      setError(getErrorMessage(loadError, "Failed to load memberships"));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timeout = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(timeout);
  }, [load]);

  async function purchase(planId: string) {
    setBusyId(planId);
    setError(null);
    setMessage(null);
    try {
      const response = await purchaseMembershipWithCoins(planId);
      setMessage(response.data.message ?? "Premium membership activated.");
      await Promise.all([load(), refreshUser()]);
    } catch (purchaseError) {
      setError(getErrorMessage(purchaseError, "Failed to activate membership"));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="Membership"
        description="Compare Premium pricing and activate a plan with Aura coins."
        action={
          shop && (
            <div className="flex items-center gap-2 rounded-full border border-amber-300/20 bg-amber-400/10 px-3 py-2 text-xs text-amber-100">
              <Coins size={15} /> {shop.wallet.balance} coins
            </div>
          )
        }
      />

      <div className="space-y-4">
        {error && <Notice>{error}</Notice>}
        {message && <Notice tone="success">{message}</Notice>}
        {loading ? (
          <Panel><LoadingState label="Loading membership plans" /></Panel>
        ) : (
          <>
            {shop?.activeSubscription && (
              <Panel className="border-cyan-300/20 bg-cyan-400/10">
                <div className="flex items-center gap-3">
                  <Crown className="text-amber-300" />
                  <div>
                    <p className="font-semibold text-white">Premium is active</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-300">
                      <span>
                        Valid until {new Date(shop.activeSubscription.endsAt).toLocaleDateString()}
                      </span>
                      <span className="rounded-full border border-cyan-300/20 bg-cyan-400/10 px-2 py-0.5 font-semibold text-cyan-100">
                        {getDaysRemaining(shop.activeSubscription.endsAt)} days remaining
                      </span>
                    </div>
                  </div>
                </div>
              </Panel>
            )}

            <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
              {shop?.membershipPlans.map((plan) => {
                const canPurchaseWithCoins =
                  plan.id === "daily" || plan.id === "weekly";

                return (
                  <Panel key={plan.id} className="flex flex-col">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-bold text-white">{plan.title}</h2>
                      <p className="mt-1 text-sm text-slate-400">{plan.durationDays} days</p>
                    </div>
                    {plan.badge && (
                      <span className="rounded-full bg-amber-400/10 px-2.5 py-1 text-[10px] font-bold uppercase text-amber-200">
                        {plan.badge}
                      </span>
                    )}
                  </div>
                  <div className="mt-5">
                    <div className="flex items-baseline gap-2">
                      <span className="text-3xl font-bold text-white">
                        {formatMoney(plan.priceMinor, plan.currency)}
                      </span>
                      <span className="text-sm text-slate-400">
                        {getBillingLabel(plan.durationDays)}
                      </span>
                    </div>
                    {canPurchaseWithCoins && (
                      <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-300/15 bg-amber-400/8 px-3 py-2 text-sm text-amber-100">
                        <Coins size={15} />
                        Or {plan.priceCoins.toLocaleString()} Aura coins
                      </div>
                    )}
                  </div>
                  <ul className="my-5 flex-1 space-y-2">
                    {plan.benefits.map((benefit) => (
                      <li key={benefit} className="flex gap-2 text-sm text-slate-300">
                        <Check className="mt-0.5 shrink-0 text-cyan-300" size={15} />
                        {benefit}
                      </li>
                    ))}
                  </ul>
                  <div className="space-y-2">
                    {canPurchaseWithCoins && (
                      <button
                        type="button"
                        disabled={busyId === plan.id || shop.userRole === "admin"}
                        onClick={() => void purchase(plan.id)}
                        className="h-11 w-full rounded-xl bg-cyan-400 text-sm font-semibold text-slate-950 hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {busyId === plan.id
                          ? "Activating..."
                          : `Activate for ${plan.priceCoins.toLocaleString()} coins`}
                      </button>
                    )}
                    <div className="h-10 rounded-xl border border-white/10 bg-slate-950/35 px-3 text-center text-xs leading-10 text-slate-400">
                      {shop.cashCheckoutEnabled
                        ? `${formatMoney(plan.priceMinor, plan.currency)} online checkout`
                        : "Online payment coming soon"}
                    </div>
                  </div>
                  </Panel>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
