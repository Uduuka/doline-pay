"use client";

import { Icon } from "@/components/icons";
import { Wordmark } from "@/components/wordmark";
import { isCharge, paymentTitle, type AnyPayment } from "@/lib/charges";
import { day, dayAndTime, localNumber, money, networkLabel } from "@/lib/plan-account";

/** One paid payment as a receipt, which prints (or saves as a PDF) on a page of its own. */
export function Receipt({ payment: p, email, onClose }: { payment: AnyPayment; email: string; onClose: () => void }) {
  const lines: [string, string][] = [
    ["Paid on", dayAndTime(p.completed_at ?? p.created_at)],
    ["Account", email],
    ["For", paymentTitle(p)],
  ];
  if (!isCharge(p) && p.period_starts_at && p.period_ends_at) lines.push(["Covers", `${day(p.period_starts_at)} to ${day(p.period_ends_at)}`]);
  if (!isCharge(p) && Number(p.credit) > 0) lines.push(["Carried over", `${money(p.credit, p.currency)} unused on your last plan, added as extra days`]);
  lines.push(["Paid with", `${networkLabel(p.provider)}, ${localNumber(p.msisdn)}`], ["Receipt number", p.id]);

  return (
    <div className="flex flex-col gap-5">
      <button type="button" onClick={onClose} className="flex min-h-11 w-fit items-center gap-2 font-bold text-ink-2 hover:text-primary print:hidden">
        <span className="rotate-180">
          <Icon name="arrowRight" size={18} />
        </span>
        Payments
      </button>
      <article className="flex flex-col gap-6 rounded-md bg-surface p-6 sm:p-8">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <Wordmark />
            <span className="text-sm text-ink-2">Doline Technologies Limited, Kampala, Uganda</span>
          </div>
          <h1 className="m-0 text-2xl font-extrabold text-ink-strong">Receipt</h1>
        </header>
        {p.simulated && <p className="m-0 rounded-sm bg-amber-c p-3 text-sm font-bold text-ink">Test payment. No money was paid.</p>}
        <dl className="m-0 flex flex-col">
          {lines.map(([k, v]) => (
            <div key={k} className="flex flex-wrap gap-x-4 gap-y-0.5 border-b border-surface-variant py-3">
              <dt className="w-32 flex-none text-sm text-ink-2">{k}</dt>
              <dd className="m-0 min-w-0 flex-1 basis-52 font-bold break-words">{v}</dd>
            </div>
          ))}
          <div className="flex items-baseline justify-between gap-4 pt-5">
            <dt className="text-lg font-bold">Amount paid</dt>
            <dd className="m-0 text-2xl font-extrabold text-primary">{money(p.amount, p.currency)}</dd>
          </div>
        </dl>
      </article>
      <button type="button" className="btn btn-primary w-full print:hidden" onClick={() => window.print()}>
        <Icon name="printer" size={18} /> Print or save
      </button>
    </div>
  );
}
