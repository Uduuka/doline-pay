"use client";

import { Icon } from "@/components/icons";
import { bringIntoView, Note } from "@/components/plan/plan-form";
import { type AnyPayment, isCharge, paymentFailure, paymentTitle } from "@/lib/charges";
import { day, localNumber, money, networkLabel } from "@/lib/plan-account";

export function Waiting({ payment: p, long, onLeave }: { payment: AnyPayment; long: boolean; onLeave: () => void }) {
  // The network says nobody answered, but the cloud is still making sure (plan-payments, MPESA_TIMEOUT_MINUTES).
  const checking = p.status === "pending" && p.failure_reason === "timeout";
  return (
    <section ref={bringIntoView} role="status" className="card flex flex-col gap-4 sm:p-7">
      <div className="flex items-center gap-3">
        <span className="size-7 flex-none animate-spin rounded-full border-4 border-primary-container border-t-primary" aria-hidden="true" />
        <h2 className="m-0 text-2xl font-extrabold text-ink-strong">{checking ? "Checking your payment" : "Approve on your phone"}</h2>
      </div>
      {checking ? (
        <>
          <p className="m-0 leading-relaxed">
            {networkLabel(p.provider)} says nobody answered the prompt on <strong>{localNumber(p.msisdn)}</strong> for{" "}
            <strong>{money(p.amount, p.currency)}</strong>. We&apos;re making sure it wasn&apos;t paid, which takes about 10 minutes.
          </p>
          <Note>Don&apos;t pay again yet, or you could be charged twice.</Note>
        </>
      ) : (
        <>
          <p className="m-0 leading-relaxed">
            {networkLabel(p.provider)} has sent a prompt to <strong>{localNumber(p.msisdn)}</strong> for <strong>{money(p.amount, p.currency)}</strong>. Enter
            your PIN there to pay for {paymentTitle(p)}.
          </p>
          <p className="m-0 text-sm text-ink-2">No prompt yet? Check the phone is on, has signal and the number is right.</p>
        </>
      )}
      {long && !checking && <Note>Still waiting for the phone. If you approved it, it can take a few minutes. Don&apos;t pay again yet.</Note>}
      <button type="button" className="btn btn-tonal w-full" onClick={onLeave}>
        Leave it waiting
      </button>
      <p className="m-0 text-sm text-ink-2">
        {checking ? "If you leave, we keep checking. If it was paid, what you paid for starts by itself." : "If you leave, the payment still goes through once it's approved."}
      </p>
    </section>
  );
}

const undelivered = (p: AnyPayment) => isCharge(p) && p.status === "succeeded" && !p.fulfilled_at;
const UNDELIVERED = "Your payment arrived, but what it was for is no longer on your account. Contact us for a refund, with the receipt number.";

export function Paid({ payment: p, onReceipt, onDone }: { payment: AnyPayment; onReceipt: () => void; onDone: () => void }) {
  return (
    <section ref={bringIntoView} role="status" className="card flex flex-col gap-4 sm:p-7">
      <div className="flex items-center gap-3 text-success">
        <Icon name="check" size={30} strokeWidth={3} />
        <h2 className="m-0 text-2xl font-extrabold text-ink-strong">{p.simulated ? "Paid (test)" : "Paid"}</h2>
      </div>
      <p className="m-0 leading-relaxed">
        {money(p.amount, p.currency)} by {networkLabel(p.provider)} for {paymentTitle(p)}
        {!isCharge(p) && p.period_ends_at ? `. It runs until ${day(p.period_ends_at)}` : ""}.
        {!isCharge(p) && Number(p.credit) > 0 ? ` That includes extra days for ${money(p.credit, p.currency)} you hadn't used.` : ""}
      </p>
      {undelivered(p) && <Note>{UNDELIVERED}</Note>}
      <div className="flex flex-wrap gap-3">
        <button type="button" className="btn btn-primary flex-1" onClick={onReceipt}>
          See receipt
        </button>
        <button type="button" className="btn btn-tonal flex-1" onClick={onDone}>
          Done
        </button>
      </div>
    </section>
  );
}

const STATUS = {
  succeeded: ["Paid", "bg-success-container text-on-success-container"],
  failed: ["Failed", "bg-error-container text-on-error-container"],
  pending: ["Waiting", "bg-primary-container text-on-primary-container"],
  unconfirmed: ["Not confirmed", "bg-amber-c text-ink"],
} as const;

export function History({ payments, onReceipt }: { payments: AnyPayment[]; onReceipt: (p: AnyPayment) => void }) {
  if (!payments.length) return null;
  return (
    <section className="card flex flex-col gap-2 sm:p-7">
      <h2 className="m-0 text-xl font-bold text-ink-strong">Your payments</h2>
      <ul className="m-0 flex list-none flex-col p-0">
        {payments.map((p) => {
          const [label, style] = STATUS[p.status === "failed" && p.failure_reason === "unconfirmed" ? "unconfirmed" : p.status];
          return (
            <li key={p.id} className="flex flex-col gap-1 border-b border-surface-variant py-4 last:border-b-0">
              <div className="flex items-start justify-between gap-3">
                <span className="font-bold">{paymentTitle(p)}</span>
                <span className={`pill ${style}`}>{label}</span>
              </div>
              <span className="text-sm text-ink-2">
                {[money(p.amount, p.currency), networkLabel(p.provider), day(p.created_at), ...(p.simulated ? ["test"] : [])].join(" · ")}
              </span>
              {p.status === "failed" && <span className="text-sm leading-relaxed text-ink-2">{paymentFailure(p)}</span>}
              {undelivered(p) && <span className="text-sm leading-relaxed text-error">{UNDELIVERED}</span>}
              {p.status === "succeeded" && (
                <button type="button" className="min-h-11 w-fit text-sm font-bold text-primary" onClick={() => onReceipt(p)}>
                  Receipt
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
