import { createClient, FunctionsHttpError, type SupabaseClient } from "@supabase/supabase-js";
import { MONTHS_PER_YEAR_PRICE, PLAN_LABELS, type PlanCode } from "@/lib/pricing";

/**
 * Buying a store plan. Copied from doline-store-web; change them together. It holds: the signed-in client, the `plan-payments` edge function
 * (doline-supabase) and the owner's payments. The cloud works out the price and does the paying;
 * nothing here can put an account on a plan. Wording and number rules match the apps'
 * (dolineStore, PlanPayments.kt): change them together.
 */

let client: SupabaseClient | null = null;

/**
 * The browser's one signed-in client. The session is kept for this tab only, so closing it signs
 * out: shops share phones and computers.
 */
export function accountClient(): SupabaseClient {
  client ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { flowType: "pkce", storage: window.sessionStorage, persistSession: true, detectSessionInUrl: true },
  });
  return client;
}

export type PaidPlan = Exclude<PlanCode, "free">;
export const PAID_PLANS: PaidPlan[] = ["duka", "business", "chain"];
export type Period = "month" | "year";
export type Country = "UG" | "KE";
export type Network = "mtn" | "airtel" | "mpesa";
/** Uganda's. Kenya has only M-Pesa. */
export const NETWORKS: { code: Network; label: string; prefixes: string[] }[] = [
  { code: "mtn", label: "MTN MoMo", prefixes: ["76", "77", "78", "79", "39"] },
  { code: "airtel", label: "Airtel Money", prefixes: ["70", "74", "75", "20"] },
];
export const networkLabel = (code: string) => (code === "mpesa" ? "M-Pesa" : (NETWORKS.find((n) => n.code === code)?.label ?? "Mobile money"));

/** A plan's prices and limits, as `plan_limits` has them now. */
export type PlanRow = {
  plan: PlanCode;
  monthly_price: number;
  extra_store_price: number | null;
  currency: string;
  stores: number | null;
  devices: number | null;
  devices_per_store: boolean;
  staff: number | null;
  items: number | null;
  listings: number | null;
};

export type MyPlan = {
  plan: PlanCode;
  status: "trial" | "active" | "grace" | string;
  period: Period | null;
  expires_at: string | null;
  grace_ends_at: string | null;
  usage: { stores: number; devices: number; staff: number; items: number; listings: number };
};

export type Payment = {
  id: string;
  plan: PlanCode;
  period: Period;
  extra_stores: number;
  amount: number;
  credit: number;
  currency: string;
  provider: Network;
  msisdn: string;
  status: "pending" | "succeeded" | "failed";
  failure_reason: string | null;
  simulated: boolean;
  period_starts_at: string | null;
  period_ends_at: string | null;
  created_at: string;
  completed_at: string | null;
};

/** `kenya` is missing from a cloud that doesn't take M-Pesa yet. */
export type PaymentConfig = { available: boolean; simulated: boolean; providers: Network[]; kenya?: { available: boolean; simulated: boolean } };

export type Account = { plan: MyPlan; extraStores: number; plans: PlanRow[]; /** The same plans at Kenya's prices; empty when there are none. */ kenyaPlans: PlanRow[]; payments: Payment[] };

/** Refused before it started, or the cloud couldn't be reached. `code` is the function's. */
export class PaymentRefused extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

export async function call<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await accountClient().functions.invoke("plan-payments", { body: { client: "web", ...body } });
  if (!error) return data as T;
  if (error instanceof FunctionsHttpError) {
    const answer = await (error.context as Response).json().catch(() => null);
    throw new PaymentRefused(typeof answer?.error === "string" ? answer.error : "server_error");
  }
  throw new PaymentRefused("offline");
}

export const paymentConfig = () => call<PaymentConfig>({ action: "config" });

export type Order = { plan: PaidPlan; period: Period; extra_stores: number; provider: Network; msisdn: string };

export const startPayment = (order: Order) => call<{ payment: Payment }>({ action: "start", ...order }).then((r) => r.payment);

export const paymentStatus = (id: string) => call<{ payment: Payment }>({ action: "status", payment_id: id }).then((r) => r.payment);

/** The account's plan, what plans cost now, and its latest payments. RLS returns only its own rows. */
export async function loadAccount(): Promise<Account> {
  const db = accountClient();
  const [plan, sub, plans, payments, kenya] = await Promise.all([
    db.rpc("my_plan"),
    db.from("subscriptions").select("extra_stores").maybeSingle(),
    db.from("plan_limits").select("plan,monthly_price,extra_store_price,currency,stores,devices,devices_per_store,staff,items,listings").order("rank"),
    db
      .from("plan_payments")
      .select("id,plan,period,extra_stores,amount,credit,currency,provider,msisdn,status,failure_reason,simulated,period_starts_at,period_ends_at,created_at,completed_at")
      .order("created_at", { ascending: false })
      .limit(20),
    // Not having these must not stop the page: Uganda's prices are in plan_limits.
    db.from("doline_pricings").select("key,amount,currency").like("key", "store.%_kes"),
  ]);
  const error = plan.error ?? sub.error ?? plans.error ?? payments.error;
  if (error) throw error;
  const mine = plan.data as MyPlan;
  const rows = (plans.data ?? []) as PlanRow[];
  return {
    plan: mine,
    extraStores: mine.plan === "chain" ? ((sub.data?.extra_stores as number | undefined) ?? 0) : 0,
    plans: rows,
    kenyaPlans: atKenyaPrices(rows, (kenya.data ?? []) as { key: string; amount: number; currency: string }[]),
    payments: (payments.data ?? []) as Payment[],
  };
}

function atKenyaPrices(rows: PlanRow[], prices: { key: string; amount: number; currency: string }[]): PlanRow[] {
  const of = (key: string) => prices.find((p) => p.key === `store.${key}_kes`);
  return rows.flatMap((r) => {
    const p = of(r.plan);
    if (!p || !(Number(p.amount) > 0)) return [];
    return [{ ...r, monthly_price: Number(p.amount), currency: p.currency, extra_store_price: r.plan === "chain" ? (of("chain_extra_store")?.amount ?? null) : null }];
  });
}

// ------------------------------------------------------------------ numbers and prices

/**
 * A number as 2567XXXXXXXX or 2547XXXXXXXX, however it was typed; null when it isn't a whole one. 07XX is
 * written the same way in both countries, so the country has to be known.
 */
export function parseNumber(raw: string, country: Country = "UG"): string | null {
  const d = raw.replace(/\D/g, "");
  if (country === "KE") {
    const rest = d.startsWith("254") ? d.slice(3) : d.startsWith("0") ? d.slice(1) : d;
    return /^[17]\d{8}$/.test(rest) ? `254${rest}` : null;
  }
  const national = d.startsWith("256") ? d.slice(3) : d.startsWith("0") ? d.slice(1) : d;
  return national.length === 9 ? `256${national}` : null;
}

export const networkOf = (msisdn: string): Network | null =>
  msisdn.startsWith("254") ? "mpesa" : (NETWORKS.find((n) => n.prefixes.includes(msisdn.slice(3, 5)))?.code ?? null);

/** "0772 123 456". */
export const localNumber = (msisdn: string) => `0${msisdn.slice(3, 6)} ${msisdn.slice(6, 9)} ${msisdn.slice(9)}`;

/** What the cloud will charge (private.plan_price): a year is ten months, extra stores included. */
export function priceOf(row: PlanRow, period: Period, extraStores: number): number {
  const month = Number(row.monthly_price) + (row.plan === "chain" ? Number(row.extra_store_price ?? 0) * extraStores : 0);
  return month * (period === "year" ? MONTHS_PER_YEAR_PRICE : 1);
}

export const money = (n: number, currency: string) => `${currency} ${Math.round(Number(n)).toLocaleString("en-US")}`;

/** Days as Uganda counts them, wherever the page is opened. */
export const day = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Kampala" });
export const dayAndTime = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Kampala" });

export const extraStoresText = (n: number) => `${n} extra ${n === 1 ? "store" : "stores"}`;

export const planText = (p: Pick<Payment, "plan" | "period" | "extra_stores">) =>
  `${PLAN_LABELS[p.plan] ?? p.plan}, ${p.period === "year" ? "a year" : "a month"}${p.extra_stores > 0 ? `, with ${extraStoresText(p.extra_stores)}` : ""}`;

/** What the account already uses beyond `row`'s limits: "12 staff (3 allowed)". */
export function overLimits(row: PlanRow, extraStores: number, usage: MyPlan["usage"]): string[] {
  const stores = row.stores == null ? null : row.stores + (row.plan === "chain" ? extraStores : 0);
  const devices = row.devices == null ? null : row.devices_per_store ? row.devices * (stores ?? 1) : row.devices;
  const checks: [number, number | null, string][] = [
    [usage.stores, stores, "stores"],
    [usage.devices, devices, "devices"],
    [usage.staff, row.staff, "staff"],
    [usage.items, row.items, "items"],
    [usage.listings, row.listings, "DolineMarket listings"],
  ];
  return checks
    .filter(([used, limit]) => limit != null && used > limit)
    .map(([used, limit, what]) => `${used.toLocaleString("en-US")} ${what} (${limit!.toLocaleString("en-US")} allowed)`);
}

// ------------------------------------------------------------------ what to tell the owner

export const PAYMENTS_NOT_OPEN = "Paying by mobile money opens soon. Until then, contact us to change your plan.";

export function refusalText(code: string): string {
  switch (code) {
    case "bad_number":
      return "That isn't a whole mobile number. Check it and try again.";
    case "wrong_network":
      return "That number isn't on the network you chose. Pick the other one, or another number.";
    case "payments_not_open":
      return PAYMENTS_NOT_OPEN;
    case "payment_in_progress":
      return "A payment is already waiting on a phone. Approve or decline it there first, then try again in a few minutes.";
    case "plan_not_for_sale":
    case "unknown_plan":
      return "That plan can't be bought. Pick another.";
    case "not_signed_in":
      return "Your sign-in has ended. Sign in again to pay.";
    case "offline":
      return "Couldn't reach Doline. Check your connection. If a prompt arrives on your phone, the payment did start.";
    default:
      return "The payment couldn't be started. Try again in a moment.";
  }
}

/** "Nothing was charged" is said only when the cloud knows it. */
export function failureText(reason: string | null): string {
  switch (reason) {
    case "declined":
      return "The payment was declined on the phone. Nothing was charged.";
    case "insufficient_funds":
      return "There wasn't enough money on that line. Top up, then try again.";
    case "timeout":
      return "The prompt ran out before it was approved. Check your mobile money messages, and try again if you weren't charged.";
    case "unconfirmed":
      return "The network hasn't told us whether this payment went through. If you were charged, your plan starts by itself once it confirms. Check your mobile money messages before paying again.";
    case "unknown_number":
      return "That number isn't registered for mobile money.";
    case "not_configured":
    case "provider_unreachable":
      return "The mobile money network couldn't be reached. Nothing was charged; try again later.";
    case "provider_refused":
      return "The mobile money network didn't accept the payment. Nothing was charged; try again later.";
    default:
      return "The payment didn't go through. Check your mobile money messages before trying again.";
  }
}
