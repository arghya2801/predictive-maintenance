import type { Metadata } from "next";
import { Barlow, Barlow_Semi_Condensed } from "next/font/google";
import Nav from "@/components/Nav";
import "./globals.css";

const barlow = Barlow({ variable: "--font-barlow", subsets: ["latin"], weight: ["400", "500", "600"] });
const condensed = Barlow_Semi_Condensed({ variable: "--font-barlow-condensed", subsets: ["latin"], weight: "600" });

export const metadata: Metadata = {
  title: { default: "Predictive maintenance", template: "%s | Predictive maintenance" },
  description: "A model that predicts machine failures from sensor readings, with a live replay and a simulator.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${barlow.variable} ${condensed.variable} antialiased`}>
      <body className="flex min-h-dvh flex-col">
        <Nav />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-12">{children}</main>
        <footer className="border-t border-line">
          <p className="mx-auto max-w-6xl px-4 py-6 text-sm text-muted sm:px-6">
            A student project on a synthetic dataset. No real machines are connected.{" "}
            <a className="underline" href="https://github.com/arghya2801/predictive-maintenance">
              Source on GitHub
            </a>
          </p>
        </footer>
      </body>
    </html>
  );
}
