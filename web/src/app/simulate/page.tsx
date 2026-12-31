import type { Metadata } from "next";
import Simulator from "@/components/Simulator";

export const metadata: Metadata = { title: "Try it yourself" };

export default function Page() {
  return <Simulator />;
}
