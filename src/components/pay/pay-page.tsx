"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { CardGrid } from "@/components/pay/card-grid";
import { ChargeForm } from "@/components/pay/charge-form";
import type { PayFrom } from "@/components/pay/mobile-money";
import { History, Paid, Waiting } from "@/components/pay/progress";
import { type Choice, PlanForm } from "@/components/plan/plan-form";
import { Receipt } from "@/components/plan/receipt";
import { SignIn } from "@/components/plan/sign-in";
import { type CardId, cardOpen, CARDS } from "@/lib/cards";
import { type AnyPayment, chargeRefusal, loadOverview, type Overview, paymentFailure, startCharge } from "@/lib/charges";
import { type Account, accountClient, call, loadAccount, type PaymentConfig, paymentConfig, PaymentRefused, startPayment } from "@/lib/plan-account";
import type { Prices } from "@/lib/prices";

const POLL_MS = 3_000;
/** After this long with no answer, say so; the asking carries on. */
const LONG_WAIT_MS = 120_000;
/** The cloud closes a payment it has no answer for after an hour, so an older one isn't waited for. */
const RESUME_MS = 60 * 60_000;
/** The chosen card, kept through Google's sign-in and back. */
const CHOSEN = "doline-pay-card";

type Checkout =
  | { step: "choosing"; error: string | null }
  | { step: "starting" }
  | { step: "waiting"; payment: AnyPayment; since: number }
  | { step: "paid"; payment: AnyPayment };
type Who = { id: string; email: string };

const asCard = (v: string | null) => CARDS.find((c) => c.id === v)?.id ?? null;

/** Every card, then signing in, then paying for the one chosen. /?for=premium opens one directly. */
export function PayPage({ prices }: { prices: Prices }) {
  const [who, setWho] = useState<Who | null | undefined>(undefined); // undefined: not known yet
  const [notice, setNotice] = useState<string>();
  const [card, setCard] = useState<CardId | null>(null);

  const choose = useCallback((id: CardId | null) => {
    setCard(id);
    if (id) sessionStorage.setItem(CHOSEN, id);
    else sessionStorage.removeItem(CHOSEN);
    window.scrollTo(0, 0);
  }, []);

  useEffect(() => {
    const query = new URLSearchParams(location.search);
    const linked = asCard(query.get("for"));
    if (linked) sessionStorage.setItem(CHOSEN, linked);
    setCard(linked ?? asCard(sessionStorage.getItem(CHOSEN)));
    // Google's answer when signing in was refused or cancelled.
    const refused = query.has("error") || location.hash.includes("error=");
    if (refused) setNotice("Signing in with Google didn't work. Try again, or use your email.");
    if (refused || linked) history.replaceState(null, "", location.pathname);
    const { data } = accountClient().auth.onAuthStateChange((_event, session) => {
      const now = session ? { id: session.user.id, email: session.user.email ?? "" } : null;
      // The same account's token refreshing must not reload the page under a payment.
      setWho((was) => (was && now && was.id === now.id ? was : now));
    });
    return () => data.subscription.unsubscribe();
  }, []);

  if (who) return <SignedIn key={who.id} who={who} prices={prices} card={card} onCard={choose} />;
  if (who === null && card)
    return (
      <div className="flex flex-col gap-3">
        <Back onClick={() => choose(null)} />
        <SignIn key={notice} notice={notice} what={title(card)} />
      </div>
    );
  return (
    <div className="flex flex-col gap-8">
      <Intro />
      <CardGrid prices={prices} account={null} overview={null} signedIn={false} onPick={choose} />
    </div>
  );
}

const title = (id: CardId) => {
  const c = CARDS.find((x) => x.id === id)!;
  return `${c.app}: ${c.name}`;
};

function Intro() {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="m-0 text-[34px] leading-tight font-extrabold text-ink-strong sm:text-[42px]">What are you paying for?</h1>
      <p className="m-0 text-lg text-ink-2">Pay with MTN MoMo or Airtel Money.</p>
    </div>
  );
}

function Back({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-11 w-fit items-center gap-2 font-bold text-ink-2 hover:text-primary">
      <span className="rotate-180">
        <Icon name="arrowRight" size={18} />
      </span>
      All payments
    </button>
  );
}

function SignedIn({ who, prices, card, onCard }: { who: Who; prices: Prices; card: CardId | null; onCard: (id: CardId | null) => void }) {
  const [account, setAccount] = useState<Account | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [failed, setFailed] = useState(false);
  const [config, setConfig] = useState<PaymentConfig | null>(null);
  const [unreachable, setUnreachable] = useState(false);
  const [checkout, setCheckout] = useState<Checkout>({ step: "choosing", error: null });
  const [plan, setPlan] = useState<Omit<Choice, keyof PayFrom> | null>(null);
  const [payFrom, setPayFrom] = useState<PayFrom>({ network: null, number: "" });
  const [receipt, setReceipt] = useState<AnyPayment | null>(null);
  const starting = useRef(false);

  const load = useCallback(async () => {
    try {
      const [a, o] = await Promise.all([loadAccount(), loadOverview()]);
      setAccount(a);
      setOverview(o);
      return { a, o };
    } catch {
      setFailed(true); // shown only when there's nothing loaded yet
      return null;
    }
  }, []);

  const askConfig = useCallback(() => {
    setUnreachable(false);
    paymentConfig().then(setConfig, () => setUnreachable(true));
  }, []);

  useEffect(() => {
    askConfig();
    load().then((r) => {
      if (!r) return;
      const mine = r.a.plan;
      // Starts in the country of the latest plan payment, even one that failed: it may be tried again.
      const country = r.a.payments[0]?.provider === "mpesa" ? "KE" : "UG";
      setPlan((c) => c ?? { country, plan: mine.plan === "free" ? "duka" : mine.plan, period: mine.period ?? "month", extraStores: r.a.extraStores });
      // Reopened while a prompt is still on the phone: carry on waiting for it.
      const waiting = merge(r.a, r.o).find((x) => x.status === "pending" && Date.now() - Date.parse(x.created_at) < RESUME_MS);
      if (waiting) setCheckout((c) => (c.step === "choosing" ? { step: "waiting", payment: waiting, since: Date.parse(waiting.created_at) } : c));
    });
  }, [askConfig, load]);

  const waitingId = checkout.step === "waiting" ? checkout.payment.id : null;
  useEffect(() => {
    if (!waitingId) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const ask = async () => {
      // A dropped connection isn't a failed payment: keep asking.
      const p = await call<{ payment: AnyPayment }>({ action: "status", payment_id: waitingId }).then((r) => r.payment, () => null);
      if (stopped) return;
      if (p && p.status !== "pending") {
        setCheckout(p.status === "succeeded" ? { step: "paid", payment: p } : { step: "choosing", error: paymentFailure(p) });
        load();
        return;
      }
      // Redraws, so a long wait shows, and what the network has said so far.
      setCheckout((c) => (c.step === "waiting" ? { ...c, payment: p ?? c.payment } : c));
      timer = setTimeout(ask, POLL_MS);
    };
    timer = setTimeout(ask, POLL_MS);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [waitingId, load]);

  const pay = async (start: () => Promise<AnyPayment>) => {
    if (starting.current) return; // a double tap must not ask twice
    starting.current = true;
    setCheckout({ step: "starting" });
    try {
      const payment = await start();
      if (payment.status === "pending") setCheckout({ step: "waiting", payment, since: Date.now() });
      else if (payment.status === "succeeded") setCheckout({ step: "paid", payment });
      else setCheckout({ step: "choosing", error: paymentFailure(payment) });
    } catch (e) {
      setCheckout({ step: "choosing", error: chargeRefusal(e instanceof PaymentRefused ? e.code : "server_error") });
    } finally {
      starting.current = false;
    }
    load();
  };

  const clear = () => setCheckout({ step: "choosing", error: null });
  const pick = (id: CardId | null) => {
    clear();
    // Only store plans are paid for from Kenya, and 07XX is another person's number in Uganda.
    if (plan?.country === "KE") setPayFrom({ network: null, number: "" });
    onCard(id);
  };
  const openReceipt = (p: AnyPayment) => {
    setReceipt(p);
    window.scrollTo(0, 0);
  };

  if (receipt) return <Narrow><Receipt payment={receipt} email={who.email} onClose={() => setReceipt(null)} /></Narrow>;
  if (!account || !plan)
    return failed ? (
      <div className="card flex flex-col items-start gap-4">
        <p className="m-0">Couldn&apos;t load your account. Check your connection.</p>
        <button type="button" className="btn btn-primary" onClick={() => location.reload()}>
          Try again
        </button>
      </div>
    ) : (
      <p role="status" className="m-0 py-20 text-center text-ink-2">
        Loading…
      </p>
    );

  const error = checkout.step === "choosing" ? checkout.error : null;
  const form = { config, unreachable, onRetry: askConfig, starting: checkout.step === "starting", error };
  const fromHere = (v: PayFrom) => {
    setPayFrom(v);
    if (error) clear();
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <span className="min-w-0 text-sm break-words text-ink-2">Signed in as {who.email}</span>
        {/* This tab only: without a scope it would sign the account out of the shop's devices too. */}
        <button type="button" className="min-h-11 text-sm font-bold text-primary" onClick={() => accountClient().auth.signOut({ scope: "local" })}>
          Sign out
        </button>
      </div>

      {checkout.step === "waiting" ? (
        <Narrow>
          <Waiting
            payment={checkout.payment}
            long={Date.now() - checkout.since > LONG_WAIT_MS}
            onLeave={() => {
              pick(null);
              load();
            }}
          />
        </Narrow>
      ) : checkout.step === "paid" ? (
        <Narrow>
          <Paid payment={checkout.payment} onReceipt={() => openReceipt(checkout.payment)} onDone={() => pick(null)} />
        </Narrow>
      ) : card ? (
        <Narrow>
          <Back onClick={() => pick(null)} />
          <h1 className="m-0 mb-4 text-[30px] leading-tight font-extrabold text-ink-strong">{title(card)}</h1>
          {card === "plan" ? (
            <PlanForm
              {...form}
              account={account}
              choice={{ ...plan, ...payFrom }}
              onChange={({ network, number, ...rest }) => {
                setPlan(rest);
                fromHere({ network, number });
              }}
              onPay={(order) => pay(() => startPayment(order))}
            />
          ) : overview && cardOpen(card, overview) ? (
            <ChargeForm key={card} {...form} card={card} overview={overview} prices={prices} payFrom={payFrom} onPayFrom={fromHere} onPay={(order) => pay(() => startCharge(order))} />
          ) : (
            <p className="card m-0">This opens soon.</p>
          )}
        </Narrow>
      ) : (
        <>
          <Intro />
          {error && (
            <p role="alert" className="m-0 rounded-sm bg-error-container p-4 text-sm leading-relaxed text-on-error-container">
              {error}
            </p>
          )}
          <CardGrid prices={prices} account={account} overview={overview} signedIn onPick={pick} />
          <History payments={merge(account, overview)} onReceipt={openReceipt} />
        </>
      )}
    </div>
  );
}

const Narrow = ({ children }: { children: React.ReactNode }) => <div className="mx-auto w-full max-w-[640px]">{children}</div>;

/** Plan payments and charges together, newest first. */
function merge(a: Account, o: Overview | null): AnyPayment[] {
  return [...a.payments, ...(o?.payments ?? [])].sort((x, y) => Date.parse(y.created_at) - Date.parse(x.created_at)).slice(0, 20);
}
