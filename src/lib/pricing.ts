/** The Doline Store plans, named as the apps and doline-store-web name them. */
export type PlanCode = "free" | "duka" | "business" | "chain";

/** A year costs this many months. */
export const MONTHS_PER_YEAR_PRICE = 10;

export const PLAN_LABELS: Record<PlanCode, string> = { free: "Free", duka: "Duka", business: "Business", chain: "Enterprise" };
