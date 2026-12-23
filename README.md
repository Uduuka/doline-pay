# Doline Payments (pay.dolinesystems.com)

One site for everything Doline charges by mobile money, a card for each: store plans,
DolineMarket Premium, boosted listings and Doline Rider commission. Next.js, TypeScript and Tailwind
CSS v4, on the Doline cloud (`doline-supabase`). It has no server code of its own: the `plan-payments`
function works out prices, sends the prompt and hands over what was paid for.

    cp .env.example .env.local
    npm install
    npm run dev          # http://localhost:3000
    npm run typecheck && npm run build

## Setting it up

1. Apply the `charge_payments` migration, then deploy `plan-payments`. Until then, every card but the
   store plan reads "Opens soon" once signed in.
2. Host it (Vercel, like doline-store-web) with the three variables in `.env.example`, and
   `NEXT_PUBLIC_SITE_URL=https://pay.dolinesystems.com`. Point the `pay` subdomain at the host.
3. In Supabase, Authentication > URL Configuration > Redirect URLs, add
   `https://pay.dolinesystems.com/`. Google's sign-in needs it; codes by email don't.
4. Open an item to everyone: `update charge_items set for_sale = true where item = 'market_premium';`
   Before that only payment testers can buy it.

`/?for=plan`, `premium`, `boost` or `commission` opens one card, for links in emails.
Google Play doesn't let the Android apps link to a page that leads to payment for digital goods, so
don't link here from them.

`plan-account.ts`, `plan-form.tsx`, `sign-in.tsx` and `receipt.tsx` came from doline-store-web's
`/plan`. Once this site is live, make that page redirect to `/?for=plan` and delete its copies.
