"use client";

import { useState } from "react";
import { accountClient } from "@/lib/plan-account";

/** The app reviewers' account has a password and no inbox to get a code in, as in the apps. */
const REVIEWER_EMAIL = "reviewer@dolinesystems.com";

function friendly(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("signups not allowed") || m.includes("user not found")) return "There's no Doline account with that email. Use the one you sign in to the app with.";
  if (m.includes("credentials")) return "That email and password don't match.";
  if (m.includes("expired") || m.includes("invalid")) return "That code is wrong or has expired. Check it, or send a new one.";
  if (m.includes("rate limit") || m.includes("security purposes")) return "Too many tries. Wait a minute, then try again.";
  if (m.includes("fetch")) return "Couldn't reach Doline. Check your connection.";
  return "Signing in didn't work. Try again in a moment.";
}

/**
 * Signing in with the Doline account, as the app does: Google, or a code by email. A code never
 * makes an account; those start in the app, with a shop. The page notices the new session itself.
 */
export function SignIn({ notice, what }: { notice?: string; what: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(notice ?? null);
  const address = email.trim().toLowerCase();
  const reviewer = address === REVIEWER_EMAIL;

  const run = async (work: () => Promise<{ error: { message: string } | null }>, done?: () => void) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const { error } = await work().catch(() => ({ error: { message: "fetch" } }));
    setBusy(false);
    if (error) setError(friendly(error.message));
    else done?.();
  };

  const auth = () => accountClient().auth;
  const google = () => run(() => auth().signInWithOAuth({ provider: "google", options: { redirectTo: `${location.origin}/` } }));
  const sendCode = () =>
    reviewer
      ? run(() => auth().signInWithPassword({ email: address, password }))
      : run(
          () => auth().signInWithOtp({ email: address, options: { shouldCreateUser: false } }),
          () => {
            setSentTo(address);
            setCode("");
          },
        );
  const verify = () => run(() => auth().verifyOtp({ email: sentTo!, token: code, type: "email" }));

  return (
    <div className="mx-auto flex w-full max-w-[440px] flex-col gap-6 rounded-md bg-surface p-6 sm:p-8">
      <div className="flex flex-col gap-2">
        <h1 className="m-0 text-[30px] leading-tight font-extrabold text-ink-strong">{sentTo ? "Enter your code" : "Sign in to pay"}</h1>
        <p className="m-0 leading-relaxed break-words text-ink-2">
          {sentTo ? `We sent a code to ${sentTo}.` : `Use the Doline account you sign in to the app with. You're paying for: ${what}.`}
        </p>
      </div>

      {error && (
        <p role="alert" className="m-0 rounded-sm bg-error-container p-3 text-sm text-on-error-container">
          {error}
        </p>
      )}

      {sentTo ? (
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            verify();
          }}
        >
          <label className="flex flex-col gap-1.5">
            <span className="label">Code</span>
            <input
              className="field text-center text-lg font-bold tracking-[0.3em]"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              autoFocus
              maxLength={10}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            />
          </label>
          <button className="btn btn-primary w-full" disabled={busy || code.length < 6}>
            {busy ? "Checking…" : "Sign in"}
          </button>
          <div className="flex flex-wrap justify-between gap-x-4">
            <button
              type="button"
              className="min-h-11 text-sm font-bold text-ink-2"
              onClick={() => {
                setSentTo(null);
                setError(null);
              }}
            >
              Change email
            </button>
            <button type="button" className="min-h-11 text-sm font-bold text-primary" disabled={busy} onClick={sendCode}>
              Send a new code
            </button>
          </div>
        </form>
      ) : (
        <>
          <button type="button" className="btn btn-tonal w-full" disabled={busy} onClick={google}>
            Continue with Google
          </button>
          <div className="flex items-center gap-3 text-sm text-ink-2">
            <span className="h-px flex-1 bg-outline-variant" /> or <span className="h-px flex-1 bg-outline-variant" />
          </div>
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              sendCode();
            }}
          >
            <label className="flex flex-col gap-1.5">
              <span className="label">Email</span>
              <input type="email" className="field" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            {reviewer && (
              <label className="flex flex-col gap-1.5">
                <span className="label">Password</span>
                <input type="password" className="field" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
              </label>
            )}
            <button className="btn btn-primary w-full" disabled={busy}>
              {busy ? "One moment…" : reviewer ? "Sign in" : "Email me a code"}
            </button>
          </form>
          <p className="m-0 text-sm leading-relaxed text-ink-2">
            No Doline account yet? Set one up in the app first.
          </p>
        </>
      )}
      <p className="m-0 text-[13px] text-ink-2">You stay signed in until you close this tab.</p>
    </div>
  );
}
