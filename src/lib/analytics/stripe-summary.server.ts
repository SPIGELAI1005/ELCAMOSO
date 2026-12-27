/** Read-only Stripe account summary; never report mixed currencies as one total. */
export interface MoneySummary {
  connected: boolean;
  mode?: "live" | "test";
  activeSubscriptions?: number;
  lifetimePurchases?: number;
  revenue30d?: number | null;
  revenueAll?: number | null;
  currency?: string | null;
  partial?: boolean;
  error?: string;
}

const LIMIT = 5000;
export async function stripeSummary(): Promise<MoneySummary> {
  const key = process.env["STRIPE_SECRET_KEY"]?.trim();
  if (!key) return { connected: false };
  try {
    const { default: Stripe } = await import("stripe");
    const stripe = new Stripe(key);
    const since = Math.floor(Date.now() / 1000) - 30 * 86400;
    let activeSubscriptions = 0;
    let partial = false;
    for await (const _s of stripe.subscriptions.list({ status: "active", limit: 100 })) {
      activeSubscriptions++;
      if (activeSubscriptions >= LIMIT) {
        partial = true;
        break;
      }
    }
    let lifetimePurchases = 0;
    let sessions = 0;
    for await (const s of stripe.checkout.sessions.list({ limit: 100 })) {
      if (s.mode === "payment" && s.payment_status === "paid") lifetimePurchases++;
      if (++sessions >= LIMIT) {
        partial = true;
        break;
      }
    }
    let revenue30d = 0;
    let revenueAll = 0;
    let charges = 0;
    const currencies = new Set<string>();
    for await (const c of stripe.charges.list({ limit: 100 })) {
      if (c.status === "succeeded" && c.captured) {
        const net = Math.max(0, c.amount_captured - (c.amount_refunded ?? 0));
        revenueAll += net;
        if (c.created >= since) revenue30d += net;
        currencies.add(c.currency.toUpperCase());
      }
      if (++charges >= LIMIT) {
        partial = true;
        break;
      }
    }
    // Only show monetary values in EUR here. Stripe integers use currency-specific
    // minor units; do not guess decimal conversion or mix currencies.
    const currency = currencies.size === 1 ? [...currencies][0]! : null;
    return {
      connected: true,
      mode: key.startsWith("sk_live") || key.startsWith("rk_live") ? "live" : "test",
      activeSubscriptions,
      lifetimePurchases,
      revenue30d: currency === "EUR" ? revenue30d / 100 : null,
      revenueAll: currency === "EUR" ? revenueAll / 100 : null,
      currency,
      partial,
    };
  } catch {
    return { connected: true, error: "Stripe source unavailable" };
  }
}
