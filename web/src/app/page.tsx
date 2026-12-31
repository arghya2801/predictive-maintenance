import Link from "next/link";
import FailureDots from "@/components/FailureDots";
import metrics from "@/data/metrics.json";

export default function Home() {
  const current = metrics.comparison.find((c) => c.name === "New gradient boosting")!;
  return (
    <div className="grid grid-cols-1 gap-16">
      <section className="grid items-start gap-10 lg:grid-cols-2">
        <div>
          <h1 className="text-5xl sm:text-6xl">Predict machine failures from sensor readings</h1>
          <p className="mt-6 max-w-prose text-lg">
            This model reads a machine tool&apos;s speed, torque, tool wear and temperatures, and warns when it is likely to
            fail.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/simulate" className="rounded bg-brand px-5 py-3 font-medium text-panel">
              Break the machine yourself
            </Link>
            <Link href="/dashboard" className="rounded border border-brand px-5 py-3 font-medium text-brand">
              Watch the live replay
            </Link>
          </div>
        </div>
        <div className="grid gap-6 bg-panel p-5 sm:p-7">
          <FailureDots {...current} name="Failures caught" />
          <p>
            Tested on {metrics.rows.heldOut.toLocaleString("en-US")} readings it had never seen, with{" "}
            {current.falseAlarms === 0 ? "no false alarms" : `${current.falseAlarms} false alarms`}. Each dot is a real failure in
            the data: <span className="font-medium text-brand">● caught</span>,{" "}
            <span className="font-medium text-alert">○ missed</span>.
          </p>
          <p className="text-sm text-muted">
            Across repeated tests on the training data, it catches about {Math.round(metrics.crossValidatedRecall * 100)}% of
            failures.
          </p>
        </div>
      </section>
      <section className="grid gap-8 md:grid-cols-3">
        {[
          ["/dashboard", "Live replay", "Watch test readings arrive one by one, and check each alert against what really happened."],
          ["/simulate", "Try it yourself", "Change speed, torque, wear and temperature, and see where the model expects a failure."],
          ["/model", "Results", "What the model catches, what it misses, and how the alert level changes the cost."],
        ].map(([href, title, text]) => (
          <div key={href} className="border-t-2 border-brand pt-4">
            <h2 className="text-2xl">
              <Link href={href} className="hover:underline">
                {title}
              </Link>
            </h2>
            <p className="mt-2">{text}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
