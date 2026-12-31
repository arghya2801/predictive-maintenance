import type { Metadata } from "next";
import LiveReplay from "@/components/LiveReplay";

export const metadata: Metadata = { title: "Live replay" };

export default function Page() {
  return <LiveReplay />;
}
