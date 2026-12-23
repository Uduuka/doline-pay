"use client";

import { useState } from "react";
import { Chips } from "@/components/plan/plan-form";
import { localNumber, type Network, networkLabel, networkOf, NETWORKS, parseNumber, type PaymentConfig } from "@/lib/plan-account";

export type PayFrom = { network: Network | null; number: string };

/** The number to charge once it's whole, on the chosen network and that network is open; else null. */
export function readPayFrom({ network, number }: PayFrom, config: PaymentConfig | null) {
  const msisdn = parseNumber(number);
  const of = msisdn ? networkOf(msisdn) : null;
  const chosen = network ?? of;
  const mismatch = !!of && !!network && of !== network;
  const closed = !!chosen && !!config?.available && !config.providers.includes(chosen);
  return { msisdn, of, chosen, mismatch, closed, ready: msisdn && of && !mismatch && !closed ? { provider: of, msisdn } : null };
}

/** Network and number, with the same wording and checks as the store plan's form. */
export function MobileMoney({ value, config, onChange }: { value: PayFrom; config: PaymentConfig | null; onChange: (v: PayFrom) => void }) {
  const [touched, setTouched] = useState(false);
  const { msisdn, of, chosen, mismatch, closed } = readPayFrom(value, config);
  const blank = !value.number.trim();
  const bad = closed || (!blank && (touched || !!msisdn) && (!of || mismatch));
  const hint = closed
    ? `${networkLabel(chosen!)} isn't open yet. Use the other network for now.`
    : blank || (!msisdn && !touched)
      ? "The phone with this number gets a prompt to approve with its PIN."
      : !msisdn
        ? "Enter the whole number, like 0772 123 456."
        : !of
          ? "That doesn't look like an MTN or Airtel number."
          : mismatch
            ? `That's an ${networkLabel(of)} number.`
            : `${networkLabel(of)} · ${localNumber(msisdn)}`;
  return (
    <>
      <Chips<Network>
        legend="Mobile money"
        value={chosen}
        options={NETWORKS.map((n) => ({ value: n.code, label: n.label }))}
        onPick={(network) => onChange({ ...value, network })}
      />
      <label className="flex flex-col gap-1.5">
        <span className="label">Number to charge</span>
        <input
          className="field"
          type="tel"
          autoComplete="tel"
          placeholder="0772 123 456"
          maxLength={20}
          value={value.number}
          aria-invalid={bad}
          aria-describedby="number-hint"
          onBlur={() => setTouched(true)}
          onChange={(e) => onChange({ ...value, number: e.target.value.replace(/[^\d+ ]/g, "") })}
        />
        <span id="number-hint" className={`text-sm ${bad ? "text-error" : "text-ink-2"}`}>
          {hint}
        </span>
      </label>
    </>
  );
}
