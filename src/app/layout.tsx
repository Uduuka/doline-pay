import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { Bricolage_Grotesque, Figtree } from "next/font/google";
import { Wordmark } from "@/components/wordmark";
import "./globals.css";

const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage", display: "swap" });
const body = Figtree({ subsets: ["latin"], variable: "--font-figtree", display: "swap" });

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  title: "Doline Payments",
  description: "Pay for Doline Store, DolineMarket and Doline Rider with MTN MoMo or Airtel Money.",
  robots: { index: false }, // Until payments are open to everyone.
};

export const viewport: Viewport = { themeColor: "#013984", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body className="flex min-h-screen flex-col bg-ground font-sans antialiased print:bg-surface">
        <header className="bg-ground print:hidden">
          <div className="mx-auto flex min-h-[72px] max-w-[880px] items-center px-4 sm:px-6">
            <a href="/" className="no-underline">
              <Wordmark />
            </a>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[880px] flex-1 px-4 pt-4 pb-20 sm:px-6 print:p-0">{children}</main>
        <footer className="bg-primary text-primary-container print:hidden">
          <div className="mx-auto flex max-w-[880px] flex-col gap-3 px-4 py-8 text-sm sm:px-6">
            <p className="m-0">Doline never asks for your mobile money PIN. Enter it only on your own phone.</p>
            <p className="m-0 flex flex-wrap gap-x-5">
              <a className="py-2 text-white" href="https://wa.me/256777921033">WhatsApp +256 777 921 033</a>
              <a className="py-2 text-white" href="mailto:info@dolinesystems.com">info@dolinesystems.com</a>
              <a className="py-2 text-white" href="https://www.dolinesystems.com">dolinesystems.com</a>
              <a className="py-2 text-white" href="https://store.dolinesystems.com/privacy">Doline Store Privacy Policy</a>
            </p>
            <p className="m-0 text-[13px]">© {new Date().getFullYear()} Doline Technologies Limited, Kampala, Uganda</p>
          </div>
        </footer>
        <Analytics />
      </body>
    </html>
  );
}
