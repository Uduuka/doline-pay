"use client";

import { useState } from "react";
import { Icon } from "@/components/icons";
import { MobileMoney, type PayFrom, readPayFrom } from "@/components/pay/mobile-money";
import { bringIntoView, Chips, Note } from "@/components/plan/plan-form";
import type { CardId } from "@/lib/cards";
import { type ChargeItem, type ChargeOrder, type Overview } from "@/lib/charges";
import { day, money, type PaymentConfig, type Period } from "@/lib/plan-account";
import type { Price, Prices } from "@/lib/prices";

type Props = {
  card: Exclude<CardId, "plan">;
  overview: Overview;
  prices: Prices;
  config: PaymentConfig | null;
  unreachable: boolean;
  onRetry: () => void;
  payFrom: PayFrom;
  onPayFrom: (v: PayFrom) => void;
  starting: boolean;
  error: string | null;
  onPay: (order: ChargeOrder) => void;
};

/** One form for every charge but a store plan: what is being bought, the number to charge, the total. */
export function ChargeForm({ card, overview: o, prices, config, unreachable, onRetry, payFrom, onPayFrom, starting, error, onPay }: Props) {
  const [pickedPeriod, setPeriod] = useState<Period>("month");
  // Only what has a price is offered, so no choice can close the form.
  const period: Period = prices.premiumYear ? pickedPeriod : "month";
  const [boost, setBoost] = useState<"ad_promotion" | "ad_top">(o.open.ad_promotion && prices.promotionWeek ? "ad_promotion" : "ad_top");
  const [quantity, setQuantity] = useState(1);
  const targets = card === "boost" ? o.ads : [];
  const [picked, setPicked] = useState<string | null>(null);
  const target = picked ?? (targets.length === 1 ? targets[0].id : null);

  const item: ChargeItem = card === "premium" ? "market_premium" : card === "commission" ? "rider_commission" : boost;
  const unit: Price | null =
    card === "premium"
      ? period === "year"
        ? prices.premiumYear
        : prices.premiumMonth
      : card === "commission"
        ? o.partner && o.partner.owed > 0
          ? { amount: o.partner.owed, currency: o.partner.currency }
          : null
        : boost === "ad_top"
          ? prices.topDay
          : prices.promotionWeek;
  const total = unit && unit.amount * quantity;

  // Why there is nothing to pay, when there isn't.
  const nothing =
    card === "commission" && !o.partner
      ? "This account isn't a Doline Rider partner. Sign in with the one you drive with."
      : card === "commission" && !unit
        ? "You don't owe any commission."
        : card === "premium" && o.premium.active && !o.premium.expires_at
          ? "Your Premium has no end date, so there's nothing to pay."
          : card === "boost" && !o.ads.length
            ? "You have no active listings. Post one in DolineMarket first."
            : !o.open[item] || !unit
              ? "This isn't open yet."
              : null;
  if (nothing) return <div className="card"><Note>{nothing}</Note></div>;

  const ad = o.ads.find((a) => a.id === target);
  const runsUntil = card === "premium" ? o.premium.active && o.premium.expires_at : card === "boost" && ad ? (boost === "ad_top" ? ad.top_until : ad.promotion_until) : null;
  const when =
    card === "commission"
      ? "Clears everything you owe today."
      : runsUntil
        ? `Added to the end of what you have, after ${day(runsUntil)}.`
        : "Starts as soon as it's paid.";

  const from = readPayFrom(payFrom, config);
  const needsTarget = card === "boost";
  const ready = !!config?.available && !!from.ready && !(needsTarget && !target) && !starting;
  const label = starting
    ? "Starting…"
    : config && !config.available
      ? "Payments open soon"
      : needsTarget && !target
        ? "Choose a listing"
        : from.closed
          ? "Choose the other network"
          : !from.ready
            ? "Enter a number to pay"
            : `Pay ${money(total!, unit!.currency)}`;

  return (
    <form
      className="card flex flex-col gap-7 sm:p-7"
      onSubmit={(e) => {
        e.preventDefault();
        if (!ready) return;
        onPay({
          item,
          ...from.ready!,
          ...(card === "premium" ? { period } : { target_id: card === "commission" ? o.partner!.id : target! }),
          ...(needsTarget ? { quantity } : {}),
        });
      }}
    >
      {card === "premium" && (
        <Chips<Period>
          legend="Pay"
          value={period}
          options={[{ value: "month", label: "Monthly" }, ...(prices.premiumYear ? [{ value: "year" as const, label: "Yearly" }] : [])]}
          onPick={setPeriod}
        />
      )}

      {needsTarget && (
        <label className="flex flex-col gap-1.5">
          <span className="label">Listing</span>
          <select className="field" value={target ?? ""} onChange={(e) => setPicked(e.target.value)}>
            <option value="" disabled>
              Choose one
            </option>
            {targets.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </label>
      )}

      {card === "boost" && (
        <Chips<"ad_promotion" | "ad_top">
          legend="Where it shows"
          value={boost}
          options={[
            ...(o.open.ad_promotion && prices.promotionWeek ? [{ value: "ad_promotion" as const, label: `Promoted · ${money(prices.promotionWeek.amount, prices.promotionWeek.currency)} a week` }] : []),
            ...(o.open.ad_top && prices.topDay ? [{ value: "ad_top" as const, label: `Top of search · ${money(prices.topDay.amount, prices.topDay.currency)} a day` }] : []),
          ]}
          onPick={(b) => {
            setBoost(b);
            setQuantity(1);
          }}
        />
      )}

      {needsTarget && (
        <Stepper
          label={boost === "ad_top" ? "Days" : "Weeks"}
          value={quantity}
          max={boost === "ad_top" ? 30 : 12}
          onChange={setQuantity}
        />
      )}

      <MobileMoney value={payFrom} config={config} onChange={onPayFrom} />

      <div className="flex flex-col gap-1.5 rounded-sm bg-surface-low p-4">
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-bold">Total</span>
          <span className="text-2xl font-extrabold text-primary">{money(total!, unit!.currency)}</span>
        </div>
        <span className="text-sm leading-relaxed text-ink-2">{when}</span>
      </div>

      {unreachable ? (
        <div className="flex flex-wrap items-center justify-between gap-x-3 rounded-sm bg-error-container px-4 py-2 text-sm text-on-error-container">
          Couldn&apos;t reach Doline to start a payment.
          <button type="button" className="min-h-11 font-bold underline" onClick={onRetry}>
            Try again
          </button>
        </div>
      ) : config?.available && config.simulated ? (
        <Note>Test mode: no money moves.</Note>
      ) : null}

      {error && (
        <p ref={bringIntoView} role="alert" className="m-0 rounded-sm bg-error-container p-4 text-sm leading-relaxed text-on-error-container">
          {error}
        </p>
      )}

      <button className="btn btn-primary w-full max-sm:tracking-normal" disabled={!ready}>
        {label}
      </button>
    </form>
  );
}

function Stepper({ label, value, max, onChange }: { label: string; value: number; max: number; onChange: (n: number) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="label" id="quantity">
        {label}
      </span>
      <div role="group" aria-labelledby="quantity" className="flex items-center gap-4">
        <button type="button" aria-label="One fewer" className="btn btn-tonal w-[46px] px-0" disabled={value <= 1} onClick={() => onChange(value - 1)}>
          <Icon name="minus" />
        </button>
        <output aria-live="polite" className="min-w-6 text-center text-xl font-extrabold">
          {value}
        </output>
        <button type="button" aria-label="One more" className="btn btn-tonal w-[46px] px-0" disabled={value >= max} onClick={() => onChange(value + 1)}>
          <Icon name="plus" />
        </button>
      </div>
    </div>
  );
}
