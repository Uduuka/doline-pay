import { Icon } from "@/components/icons";
import type { Overview } from "@/lib/charges";
import { type CardId, cardOpen, cardPrice, CARDS, cardStatus } from "@/lib/cards";
import type { Account } from "@/lib/plan-account";
import type { Prices } from "@/lib/prices";

/** Every charge, by app. Signed out, all but unpriced ones can be chosen: what's open shows after signing in. */
export function CardGrid({ prices, account, overview, signedIn, onPick }: { prices: Prices; account: Account | null; overview: Overview | null; signedIn: boolean; onPick: (id: CardId) => void }) {
  const apps = [...new Set(CARDS.map((c) => c.app))];
  return (
    <div className="flex flex-col gap-8">
      {apps.map((app) => (
        <section key={app} className="flex flex-col gap-3">
          <h2 className="m-0 text-xl font-bold text-ink-strong">{app}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {CARDS.filter((c) => c.app === app).map((c) => {
              const price = cardPrice(c.id, prices);
              const open = !!price && (!signedIn || cardOpen(c.id, overview));
              return (
                <button
                  key={c.id}
                  type="button"
                  disabled={!open}
                  onClick={() => onPick(c.id)}
                  className="flex min-h-[148px] cursor-pointer flex-col gap-1 rounded-md bg-surface p-5 text-left shadow-card transition-colors enabled:hover:bg-surface-low disabled:cursor-default disabled:shadow-none"
                >
                  <span className="flex items-center gap-3">
                    <span className={open ? "text-primary" : "text-outline"}>
                      <Icon name={c.icon} size={24} />
                    </span>
                    <span className="font-display text-xl font-extrabold text-ink-strong">{c.name}</span>
                  </span>
                  <span className="text-[15px] leading-relaxed text-ink-2">{cardStatus(c.id, account, overview) ?? c.about}</span>
                  <span className="mt-auto flex items-center justify-between gap-3 pt-3">
                    <span className={`font-bold ${open ? "text-primary" : "text-ink-2"}`}>{open ? price : "Opens soon"}</span>
                    {open && (
                      <span className="text-primary">
                        <Icon name="arrowRight" size={20} />
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
