/** The site's name. It serves every Doline app, so it carries no one app's logo. */
export function Wordmark({ className = "text-primary" }: { className?: string }) {
  return (
    <span className={`font-display text-[24px] font-extrabold tracking-[-0.01em] whitespace-nowrap ${className}`}>
      Doline <span className="font-semibold">Payments</span>
    </span>
  );
}
