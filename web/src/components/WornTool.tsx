import { WORN_TOOL } from "@/lib/machine";

/** A maintenance reminder, separate from the model's prediction. */
export default function WornTool({ minutes }: { minutes: number }) {
  if (minutes < WORN_TOOL) return null;
  return (
    <p className="mt-3 border-l-4 border-brand pl-3">
      <span className="font-medium">Tool is worn, plan a replacement.</span> The model can&apos;t reliably predict tool wear
      failures, and nearly all of them happen after {WORN_TOOL} minutes.
    </p>
  );
}
