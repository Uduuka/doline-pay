import { createClient } from "@supabase/supabase-js";

export type Price = { amount: number; currency: string };
/** What the cards show. The cloud works out what is really charged; a missing price isn't for sale. */
export type Prices = {
  planFrom: Price | null;
  premiumMonth: Price | null;
  premiumYear: Price | null;
  promotionWeek: Price | null;
  topDay: Price | null;
};

export async function getPrices(): Promise<Prices> {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
  const [plans, market, other] = await Promise.all([
    db.from("plan_limits").select("monthly_price,currency").gt("monthly_price", 0).order("monthly_price").limit(1).maybeSingle(),
    db.from("market_plan_limits").select("monthly_price,yearly_price,currency").eq("plan", "premium").maybeSingle(),
    db.from("doline_pricings").select("key,amount,currency").in("key", ["market.promotion", "market.top"]),
  ]);
  const price = (amount: unknown, currency: unknown): Price | null => (Number(amount) > 0 ? { amount: Number(amount), currency: String(currency) } : null);
  const listed = (key: string) => {
    const r = other.data?.find((x) => x.key === key);
    return r ? price(r.amount, r.currency) : null;
  };
  return {
    planFrom: price(plans.data?.monthly_price, plans.data?.currency),
    premiumMonth: price(market.data?.monthly_price, market.data?.currency),
    premiumYear: price(market.data?.yearly_price, market.data?.currency),
    promotionWeek: listed("market.promotion"),
    topDay: listed("market.top"),
  };
}
