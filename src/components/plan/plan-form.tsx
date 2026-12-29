"use client";

import { useState } from "react";
import { Icon } from "@/components/icons";
import {
  type Account,
  type Country,
  day,
  extraStoresText,
  localNumber,
  money,
  type Network,
  networkLabel,
  networkOf,
  NETWORKS,
  type Order,
  overLimits,
  PAID_PLANS,
  type PaidPlan,
  parseNumber,
  type PaymentConfig,
  PAYMENTS_NOT_OPEN,
  type Period,
  type PlanRow,
  priceOf,
} from "@/lib/plan-account";
import { PLAN_LABELS } from "@/lib/pricing";

/** No country means Uganda. */
export type Choice = { country?: Country; plan: PaidPlan; period: Period; extraStores: number; network: Network | null; number: string };

/* Copied from doline-store-web: change them together. */
const MAX_EXTRA_STORES = 50;

type Props = {
  account: Account;
  choice: Choice;
  onChange: (c: Choice) => void;
  config: PaymentConfig | null;
  unreachable: boolean;
  onRetry: () => void;
  starting: boolean;
  error: string | null;
  onPay: (order: Order) => void;
};

/** Plan, period, extra stores, network and number, then Pay. The caller keeps the choice, so a failed payment comes back to it. */
export function PlanForm({ account, choice, onChange, config, unreachable, onRetry, starting, error, onPay }: Props) {
  const [touched, setTouched] = useState(false);
  const set = (c: Partial<Choice>) => onChange({ ...choice, ...c });
  const kenyaOpen = !!config?.kenya?.available && account.kenyaPlans.length > 0;
  const country: Country = choice.country === "KE" && kenyaOpen ? "KE" : "UG";
  const kenya = country === "KE";
  /** What this caller can do in the chosen country. */
  const here = kenya ? config!.kenya! : config;
  const rows = PAID_PLANS.map((p) => (kenya ? account.kenyaPlans : account.plans).find((r) => r.plan === p)).filter((r): r is PlanRow => !!r);
  const row = rows.find((r) => r.plan === choice.plan);
  const extra = choice.plan === "chain" ? choice.extraStores : 0;
  const price = row ? priceOf(row, choice.period, extra) : null;

  const msisdn = parseNumber(choice.number, country);
  const ofNumber = msisdn ? networkOf(msisdn) : null;
  const chosen = kenya ? "mpesa" : (choice.network ?? ofNumber);
  const mismatch = !kenya && !!ofNumber && !!choice.network && ofNumber !== choice.network;
  const closed = !kenya && !!chosen && !!config?.available && !config.providers.includes(chosen);

  const mine = account.plan;
  const running = mine.plan !== "free" && mine.status === "active";
  const same = running && mine.plan === choice.plan && account.extraStores === extra;
  const endless = running && !mine.expires_at;
  const over = row ? overLimits(row, extra, mine.usage) : [];
  const ready = !!here?.available && !!row && !!msisdn && !!ofNumber && !mismatch && !closed && !endless && !starting;

  // A greyed-out Pay says what it's waiting for.
  const payLabel = starting
    ? "Starting…"
    : endless
      ? "Nothing to pay"
      : here && !here.available
        ? "Payments open soon"
        : closed
          ? "Choose the other network"
          : config && (!ofNumber || mismatch)
            ? "Enter a number to pay"
            : row && price != null
              ? `Pay ${money(price, row.currency)}`
              : "Pay";

  const blank = !choice.number.trim();
  const numberBad = closed || (!blank && (touched || !!msisdn) && (!ofNumber || mismatch));
  const hint = closed
    ? `${networkLabel(chosen!)} isn't open yet. Use the other network for now.`
    : blank || (!msisdn && !touched)
      ? "The phone with this number gets a prompt to approve with its PIN."
      : !msisdn
        ? `Enter the whole number, like ${kenya ? "0712 345 678" : "0772 123 456"}.`
        : !ofNumber
          ? "That doesn't look like an MTN or Airtel number."
          : mismatch
            ? `That's an ${networkLabel(ofNumber)} number.`
            : `${networkLabel(ofNumber)} · ${localNumber(msisdn)}`;

  const when =
    same && mine.expires_at
      ? `Added to the end of your plan, after ${day(mine.expires_at)}.`
      : mine.status === "trial"
        ? "Starts as soon as it's paid, in place of the rest of your free trial."
        : running
          ? "Starts as soon as it's paid. Time you've paid for and not used is added as extra days."
          : "Starts as soon as it's paid.";

  return (
    <form
      className="card flex flex-col gap-7 sm:p-7"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) onPay({ plan: choice.plan, period: choice.period, extra_stores: extra, provider: ofNumber!, msisdn: msisdn! });
      }}
    >
      <h2 className="m-0 text-2xl font-extrabold text-ink-strong">{running ? "Renew or change plan" : "Choose a plan"}</h2>

      {kenyaOpen && (
        <Chips<Country>
          legend="Pay from"
          value={country}
          options={[
            { value: "UG", label: "Uganda" },
            { value: "KE", label: "Kenya" },
          ]}
          onPick={(c) => {
            if (c === country) return;
            setTouched(false);
            set({ country: c, network: null, number: "" }); // 07XX means another number there
          }}
        />
      )}

      <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
        <legend className="label mb-2 p-0">Plan</legend>
        {rows.map((r) => (
          <label
            key={r.plan}
            className={`flex cursor-pointer items-start gap-3 rounded-sm border p-4 ${choice.plan === r.plan ? "border-primary bg-primary-container" : "border-outline-variant"}`}
          >
            <input
              type="radio"
              name="plan"
              className="mt-0.5 size-5 flex-none accent-primary"
              checked={choice.plan === r.plan}
              onChange={() => set({ plan: r.plan as PaidPlan })}
            />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex flex-wrap justify-between gap-x-3 font-bold text-ink-strong">
                <span>
                  {PLAN_LABELS[r.plan]}
                  {running && mine.plan === r.plan ? " (your plan)" : ""}
                </span>
                <span>{money(r.monthly_price, r.currency)} a month</span>
              </span>
              <span className="text-sm text-ink-2">{summary(r)}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <Chips<Period>
        legend="Pay"
        value={choice.period}
        options={[
          { value: "month", label: "Monthly" },
          { value: "year", label: "Yearly · 2 months free" },
        ]}
        onPick={(period) => set({ period })}
      />

      {row?.plan === "chain" && row.extra_store_price != null && (
        <div className="flex flex-col gap-2">
          <span className="label" id="extra-stores">
            Extra stores
          </span>
          <div role="group" aria-labelledby="extra-stores" className="flex items-center gap-4">
            <button type="button" aria-label="One store fewer" className="btn btn-tonal w-[46px] px-0" disabled={extra <= 0} onClick={() => set({ extraStores: extra - 1 })}>
              <Icon name="minus" />
            </button>
            <output aria-live="polite" className="min-w-6 text-center text-xl font-extrabold">
              {extra}
            </output>
            <button
              type="button"
              aria-label="One store more"
              className="btn btn-tonal w-[46px] px-0"
              disabled={extra >= MAX_EXTRA_STORES}
              onClick={() => set({ extraStores: extra + 1 })}
            >
              <Icon name="plus" />
            </button>
          </div>
          <span className="text-sm text-ink-2">
            {row.stores} stores included; each one more is {money(row.extra_store_price, row.currency)} a month.
          </span>
        </div>
      )}

      {!kenya && (
        <Chips<Network>
          legend="Mobile money"
          value={chosen}
          options={NETWORKS.map((n) => ({ value: n.code, label: n.label }))}
          onPick={(network) => set({ network })}
        />
      )}

      <label className="flex flex-col gap-1.5">
        <span className="label">{kenya ? "M-Pesa number to charge" : "Number to charge"}</span>
        <input
          className="field"
          type="tel"
          autoComplete="tel"
          placeholder={kenya ? "0712 345 678" : "0772 123 456"}
          maxLength={20}
          value={choice.number}
          aria-invalid={numberBad}
          aria-describedby="number-hint"
          onBlur={() => setTouched(true)}
          onChange={(e) => set({ number: e.target.value.replace(/[^\d+ ]/g, "") })}
        />
        <span id="number-hint" className={`text-sm ${numberBad ? "text-error" : "text-ink-2"}`}>
          {hint}
        </span>
      </label>

      {over.length > 0 && (
        <p className="m-0 rounded-sm bg-amber-c p-4 text-sm leading-relaxed text-ink">
          <strong>You use more than {PLAN_LABELS[choice.plan]} allows:</strong> {over.join(", ")}. You&apos;d keep what you have but couldn&apos;t add more, and
          devices over the limit would need signing out.
        </p>
      )}

      <div className="flex flex-col gap-1.5 rounded-sm bg-surface-low p-4">
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-bold">Total</span>
          <span className="text-2xl font-extrabold text-primary">{row && price != null ? money(price, row.currency) : "…"}</span>
        </div>
        <span className="text-sm leading-relaxed text-ink-2">
          {PLAN_LABELS[choice.plan]}, {choice.period === "year" ? "a year" : "a month"}
          {extra > 0 ? `, with ${extraStoresText(extra)}` : ""}. {when}
        </span>
      </div>

      {endless ? (
        <Note>Your plan has no end date, so there&apos;s nothing to pay. Contact us to change it.</Note>
      ) : unreachable ? (
        <div className="flex flex-wrap items-center justify-between gap-x-3 rounded-sm bg-error-container px-4 py-2 text-sm text-on-error-container">
          Couldn&apos;t reach Doline to start a payment.
          <button type="button" className="min-h-11 font-bold underline" onClick={onRetry}>
            Try again
          </button>
        </div>
      ) : here && !here.available ? (
        <Note>{PAYMENTS_NOT_OPEN}</Note>
      ) : here?.simulated ? (
        <Note>Test mode: {kenya ? "use Safaricom's test number, not your own." : "no money moves."}</Note>
      ) : null}

      {error && (
        <p ref={bringIntoView} role="alert" className="m-0 rounded-sm bg-error-container p-4 text-sm leading-relaxed text-on-error-container">
          {error}
        </p>
      )}

      <button className="btn btn-primary w-full max-sm:tracking-normal" disabled={!ready}>
        {payLabel}
      </button>
    </form>
  );
}

/** A ref for what a payment's progress shows: on a phone the form is long, and it would appear off the screen. */
export function bringIntoView(el: HTMLElement | null) {
  el?.scrollIntoView({ block: "center" });
}

function summary(r: PlanRow): string {
  const count = (n: number | null, one: string, many: string) => (n == null ? `unlimited ${many}` : `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`);
  const text = [
    count(r.stores, "store", "stores"),
    count(r.devices, "device", "devices") + (r.devices_per_store && r.devices != null ? " a store" : ""),
    count(r.staff, "staff", "staff"),
    count(r.items, "item", "items"),
  ].join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

type ChipsProps<T extends string> = { legend: string; value: T | null; options: { value: T; label: string }[]; onPick: (v: T) => void };

export function Chips<T extends string>({ legend, value, options, onPick }: ChipsProps<T>) {
  return (
    <div role="group" aria-label={legend} className="flex flex-col gap-2">
      <span className="label">{legend}</span>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            className={`chip ${value === o.value ? "bg-primary text-white" : "bg-ground text-ink"}`}
            onClick={() => onPick(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Note({ children }: { children: React.ReactNode }) {
  return <p className="m-0 rounded-sm bg-primary-container p-4 text-sm leading-relaxed text-on-primary-container">{children}</p>;
}
