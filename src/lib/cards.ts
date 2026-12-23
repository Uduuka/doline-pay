import type { IconName } from "@/components/icons";
import { count, type Overview } from "@/lib/charges";
import { type Account, day, money } from "@/lib/plan-account";
import type { Prices } from "@/lib/prices";
import { PLAN_LABELS } from "@/lib/pricing";

export type CardId = "plan" | "premium" | "boost" | "commission";
export type Card = { id: CardId; app: string; name: string; about: string; icon: IconName };

export const CARDS: Card[] = [
  { id: "plan", app: "Doline Store", name: "Store plan", about: "Duka, Business or Enterprise for your shop.", icon: "sell" },
  { id: "premium", app: "DolineMarket", name: "Premium", about: "More listings and photos, and a badge.", icon: "bolt" },
  { id: "boost", app: "DolineMarket", name: "Boost a listing", about: "Promoted, or at the top of search.", icon: "megaphone" },
  { id: "commission", app: "Doline Rider", name: "Commission", about: "What you owe on finished trips.", icon: "users" },
];

/** The price on a card. Null: not for sale yet. */
export function cardPrice(id: CardId, p: Prices): string | null {
  const from = (x: { amount: number; currency: string } | null, per: string) => (x ? `${money(x.amount, x.currency)} ${per}` : null);
  switch (id) {
    case "plan": {
      const t = from(p.planFrom, "a month");
      return t && `From ${t}`;
    }
    case "premium":
      return from(p.premiumMonth, "a month");
    case "boost": {
      const t = from(p.topDay, "a day") ?? from(p.promotionWeek, "a week");
      return t && `From ${t}`;
    }
    case "commission":
      return "Pay your balance";
  }
}

/** How the signed-in account stands on it, in place of the description. */
export function cardStatus(id: CardId, account: Account | null, o: Overview | null): string | null {
  if (id === "plan") {
    if (!account) return null;
    const { plan, status, expires_at } = account.plan;
    if (plan === "free") return "You're on Free.";
    const until = expires_at ? day(expires_at) : null;
    return `${PLAN_LABELS[plan]}${status === "trial" ? " trial" : ""}${until ? (status === "grace" ? `, ended ${until}` : ` until ${until}`) : ""}.`;
  }
  if (!o) return null;
  switch (id) {
    case "premium":
      return o.premium.active ? `Premium${o.premium.expires_at ? ` until ${day(o.premium.expires_at)}` : ""}.` : "You're on Free.";
    case "boost":
      return o.ads.length ? `${count(o.ads.length, "active listing")}.` : "No active listings.";
    case "commission":
      return !o.partner ? null : o.partner.owed > 0 ? `You owe ${money(o.partner.owed, o.partner.currency)}.` : "Nothing owed.";
  }
}

export function cardOpen(id: CardId, o: Overview | null): boolean {
  if (id === "plan") return true;
  if (!o) return false;
  switch (id) {
    case "premium":
      return o.open.market_premium;
    case "boost":
      return o.open.ad_promotion || o.open.ad_top;
    case "commission":
      return o.open.rider_commission;
  }
}
