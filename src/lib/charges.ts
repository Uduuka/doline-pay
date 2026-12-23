import { accountClient, call, failureText, type Network, type Payment, type Period, planText, refusalText } from "@/lib/plan-account";

/**
 * Everything but a store plan: Premium, boosts, and commission (charge_payments in
 * doline-supabase). As with plans, the cloud works out the price and hands over what was paid for.
 */
export type ChargeItem = "market_premium" | "ad_promotion" | "ad_top" | "rider_commission";

export type Charge = {
  id: string;
  item: ChargeItem;
  target_id: string | null;
  quantity: number;
  period: Period | null;
  amount: number;
  currency: string;
  provider: Network;
  msisdn: string;
  status: "pending" | "succeeded" | "failed";
  failure_reason: string | null;
  simulated: boolean;
  fulfilled_at: string | null;
  created_at: string;
  completed_at: string | null;
};

export type AnyPayment = Payment | Charge;
export const isCharge = (p: AnyPayment): p is Charge => "item" in p;

/** pay_overview(): what this account can pay for, and how it stands. */
export type Overview = {
  open: Record<ChargeItem, boolean>;
  premium: { active: boolean; expires_at: string | null };
  ads: { id: string; title: string; promotion_until: string | null; top_until: string | null }[];
  partner: { id: string; owed: number; currency: string } | null;
  payments: Charge[];
};

/** Null while the cloud doesn't have these charges yet: their cards read "Opens soon". */
export async function loadOverview(): Promise<Overview | null> {
  const { data, error } = await accountClient().rpc("pay_overview");
  if (error?.code === "PGRST202") return null;
  if (error) throw error;
  return data as Overview;
}

export type ChargeOrder = { item: ChargeItem; target_id?: string; quantity?: number; period?: Period; provider: Network; msisdn: string };

export const startCharge = (order: ChargeOrder) => call<{ payment: Charge }>({ action: "start_charge", ...order }).then((r) => r.payment);

export const count = (n: number, one: string) => `${n.toLocaleString("en-US")} ${one}${n === 1 ? "" : "s"}`;

export function paymentTitle(p: AnyPayment): string {
  if (!isCharge(p)) return `Doline Store ${planText(p)}`;
  switch (p.item) {
    case "market_premium":
      return `DolineMarket Premium, ${p.period === "year" ? "a year" : "a month"}`;
    case "ad_promotion":
      return `Promoted listing, ${count(p.quantity, "week")}`;
    case "ad_top":
      return `Top of search, ${count(p.quantity, "day")}`;
    case "rider_commission":
      return "Doline Rider commission";
  }
}

export function chargeRefusal(code: string): string {
  switch (code) {
    case "not_for_sale":
    case "unknown_item":
      return "This can't be bought yet.";
    case "unknown_target":
      return "That's no longer on your account. Reload the page and choose again.";
    case "already_premium":
      return "Your Premium has no end date, so there's nothing to pay.";
    case "nothing_owed":
      return "You don't owe any commission.";
    default:
      return refusalText(code);
  }
}

export const paymentFailure = (p: AnyPayment): string =>
  isCharge(p) && p.failure_reason === "unconfirmed"
    ? "The network hasn't told us whether this payment went through. If you were charged, what you paid for starts by itself once it confirms. Check your mobile money messages before paying again."
    : failureText(p.failure_reason);
