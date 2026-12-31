import type { Metadata } from "next";
import { SensorExplorer, ThresholdExplorer } from "@/components/ResultCharts";
import metrics from "@/data/metrics.json";
import { SENSORS, dollars } from "@/lib/machine";

export const metadata: Metadata = { title: "Results" };

const score = (n: number) => n.toFixed(3);

function Bars({ rows }: { rows: [string, number][] }) {
  const max = Math.max(...rows.map(([, n]) => n));
  return (
    <dl className="grid gap-3">
      {rows.map(([name, n]) => (
        <div key={name}>
          <div className="flex justify-between gap-4">
            <dt>{name}</dt>
            <dd className="font-medium tabular-nums">{n.toLocaleString("en-US")}</dd>
          </div>
          <div className="mt-1 h-2 rounded-r bg-series" style={{ width: `${(n / max) * 100}%` }} />
        </div>
      ))}
    </dl>
  );
}

function Confusion({ name, cells }: { name: string; cells: number[][] }) {
  const [[quiet, falseAlarms], [missed, caught]] = cells;
  return (
    <table className="w-full text-left">
      <caption className="pb-2 text-left font-medium">{name}</caption>
      <thead className="border-b border-line text-sm text-muted">
        <tr>
          <th className="py-2 font-medium">What happened</th>
          <th className="font-medium">No alert</th>
          <th className="font-medium">Alert</th>
        </tr>
      </thead>
      <tbody>
        <tr className="border-b border-line">
          <th className="py-2 font-normal">No failure</th>
          <td>{quiet.toLocaleString("en-US")}</td>
          <td>{falseAlarms}</td>
        </tr>
        <tr className="border-b border-line">
          <th className="py-2 font-normal">Failure</th>
          <td className="font-semibold text-alert">{missed} missed</td>
          <td className="font-semibold text-brand">{caught} caught</td>
        </tr>
      </tbody>
    </table>
  );
}

export default function ModelPage() {
  const { notebook, comparison, correlation, rows } = metrics;
  const [noModel, , , current, publishedRules] = comparison;
  return (
    <div className="grid grid-cols-1 gap-14">
      <header>
        <h1 className="text-4xl sm:text-5xl">How well it works</h1>
        <p className="mt-4 max-w-prose text-lg">
          The model caught {current.caught} of {current.failures} failures in {rows.heldOut.toLocaleString("en-US")} readings it
          had never seen, with {current.falseAlarms === 0 ? "no" : current.falseAlarms} false alarms.
        </p>
      </header>

      <section className="grid gap-6">
        <div>
          <h2 className="text-3xl">Is it worth using?</h2>
          <p className="mt-2 max-w-prose">
            Assume a missed failure costs ${metrics.failureCost.toLocaleString("en-US")} and a maintenance visit $
            {metrics.visitCost.toLocaleString("en-US")}. Both are made-up but plausible figures. This is what the same test
            readings would have cost.
          </p>
        </div>
        <div className="overflow-x-auto bg-panel p-4">
          <table className="w-full min-w-xl text-left">
            <thead className="border-b border-line text-sm text-muted">
              <tr>
                {["Approach", "Failures caught", "False alarms", "Cost"].map((h) => (
                  <th key={h} className="py-2 pr-4 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[noModel, current, publishedRules].map((c) => (
                <tr key={c.name} className={`border-b border-line ${c === current ? "font-semibold" : ""}`}>
                  <th className={`py-2 pr-4 ${c === current ? "font-semibold" : "font-normal"}`}>
                    {c === current ? "This model" : c.name}
                  </th>
                  <td>
                    {c.caught} of {c.failures}
                  </td>
                  <td>{c.falseAlarms}</td>
                  <td>{dollars(c.cost)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="border-l-4 border-brand pl-5">
          <h3 className="text-xl">Why the simple rules do better here</h3>
          <p className="mt-2 max-w-prose">
            The dataset is synthetic, and its authors published the rules behind most failures. Checking those rules directly
            catches {publishedRules.caught} of {publishedRules.failures}, against {current.caught} for the model.
            The model had to work them out from examples. That is only useful when nobody has written the rules down, which is the usual case with real machines.
          </p>
        </div>
      </section>

      <section className="grid gap-6">
        <div>
          <h2 className="text-3xl">When should it raise an alert?</h2>
          <p className="mt-2 max-w-prose">
            A low threshold catches more failures and sends more technicians out for nothing. We set {metrics.threshold * 100}%
            using training data only. Move it to see what would have changed on the test readings.
          </p>
        </div>
        <div className="bg-panel p-5">
          <ThresholdExplorer />
        </div>
      </section>

      <section className="grid gap-8 lg:grid-cols-2">
        <div>
          <h2 className="text-3xl">What it still misses</h2>
          <p className="mt-3 max-w-prose">
            Tool wear failures look close to random in this dataset, so no model we tried catches many. The test has only{" "}
            {comparison[0].failures} failures, so a few either way is luck. Repeated cross-validation on the training data gives
            a catch rate of about {Math.round(metrics.crossValidatedRecall * 100)}%.
          </p>
        </div>
        <table className="w-full self-start bg-panel text-left">
          <thead className="border-b border-line text-sm text-muted">
            <tr>
              <th className="p-3 font-medium">Cause of failure</th>
              <th className="p-3 font-medium">Caught</th>
            </tr>
          </thead>
          <tbody>
            {metrics.causes.map((c) => (
              <tr key={c.cause} className="border-b border-line">
                <th className="p-3 font-normal">{c.cause === "No Failure" ? "Not recorded" : c.cause}</th>
                <td className="p-3">
                  {c.caught} of {c.total}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="grid gap-6">
        <div>
          <h2 className="text-3xl">Inside the data</h2>
          <p className="mt-2 max-w-prose">
            {rows.total.toLocaleString("en-US")} readings, {rows.failures} of them failures. These charts use all of it.
          </p>
        </div>
        <div className="bg-panel p-5">
          <SensorExplorer />
        </div>
        <div className="grid gap-6 lg:grid-cols-[2fr_3fr]">
          <div className="bg-panel p-5">
            <h3 className="mb-4 text-xl">Recorded causes</h3>
            <Bars rows={Object.entries(metrics.failureTypes)} />
            <p className="mt-4 text-sm text-muted">
              Random failures are listed as a cause, but the dataset doesn&apos;t count them as failures.
            </p>
          </div>
          <div className="overflow-x-auto bg-panel p-5">
            <h3 className="mb-4 text-xl">How the sensors move together</h3>
            <table className="w-full min-w-lg text-center text-sm">
              <thead>
                <tr>
                  <td />
                  {correlation.columns.map((c) => (
                    <th key={c} className="p-2 font-medium">
                      {SENSORS[c].label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {correlation.values.map((row, i) => (
                  <tr key={correlation.columns[i]}>
                    <th className="p-2 text-left font-medium">{SENSORS[correlation.columns[i]].label}</th>
                    {row.map((v, j) => (
                      <td
                        key={j}
                        className="p-2"
                        style={{
                          background: `color-mix(in oklab, var(${v < 0 ? "--alert" : "--series"}) ${Math.abs(v) * 45}%, var(--panel))`,
                        }}
                      >
                        {v.toFixed(2)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-4 text-sm text-muted">
              1 means two sensors rise together, -1 means one falls as the other rises, and 0 means no link.
            </p>
          </div>
        </div>
      </section>

      <section className="grid gap-6">
        <div>
          <h2 className="text-3xl">From the original notebook</h2>
          <p className="mt-2 max-w-prose">
            The project started by comparing 15 types of model, scored here as averages over 10 folds. Gradient boosting came
            first, and it is the type used on this site. The current version has more inputs and a tuned alert level.
          </p>
        </div>
        <div className="overflow-x-auto bg-panel p-4">
          <table className="w-full min-w-2xl text-left">
            <thead className="border-b border-line text-sm text-muted">
              <tr>
                {["Model", "Accuracy", "AUC", "Recall", "Precision", "F1"].map((h) => (
                  <th key={h} className="py-2 pr-4 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {notebook.models.map((m) => (
                <tr key={m.name} className="border-b border-line">
                  <th className="py-1.5 pr-4 font-normal">
                    {m.name}
                    {m.name === "Gradient Boosting Classifier" && <strong className="text-brand"> (used here)</strong>}
                  </th>
                  <td>{score(m.accuracy)}</td>
                  <td>{score(m.auc)}</td>
                  <td>{score(m.recall)}</td>
                  <td>{score(m.precision)}</td>
                  <td>{score(m.f1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="max-w-xl bg-panel p-5">
          <Confusion name="The notebook's gradient boosting, on its own test set" cells={notebook.confusion.gradientBoosting} />
        </div>
      </section>
    </div>
  );
}
