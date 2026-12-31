"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const pages = [
  ["/dashboard", "Live replay"],
  ["/simulate", "Try it yourself"],
  ["/model", "Results"],
  ["/blog", "Blog"],
  ["/about", "About"],
];

export default function Nav() {
  const path = usePathname();
  return (
    <header className="border-b border-line bg-panel">
      <nav
        aria-label="Main"
        className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-1 px-4 py-3 sm:px-6"
      >
        <Link href="/" className="mr-auto py-1 font-display text-xl font-semibold text-brand">
          Predictive maintenance
        </Link>
        <div className="flex flex-wrap gap-x-5">
          {pages.map(([href, label]) => (
            <Link
              key={href}
              href={href}
              aria-current={path === href ? "page" : undefined}
              className="border-b-2 border-transparent py-1 hover:border-line aria-[current=page]:border-brand"
            >
              {label}
            </Link>
          ))}
        </div>
      </nav>
    </header>
  );
}
