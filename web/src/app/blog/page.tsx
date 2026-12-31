import type { Metadata } from "next";
import Link from "next/link";
import FailureDots from "@/components/FailureDots";
import metrics from "@/data/metrics.json";

export const metadata: Metadata = {
  title: "How we tested and improved the model",
  description: "From a college notebook that caught 3 of 68 failures to the model on this site.",
};

const dollars = (n: number) => `$${Math.round(n / 1000).toLocaleString("en-US")}k`;

const steps = [
  ["The setup the notebook saved", 2230],
  ["Switch to gradient boosting", 1574],
  ["Add tool wear times torque", 1423],
  ["Add speed and torque", 1021],
] as const;

export default function Blog() {
  const [, saved, notebook, current, rules] = metrics.comparison;
  return (
    <article className="mx-auto grid w-full max-w-prose gap-12 text-lg">
      <header>
        <h1 className="text-4xl sm:text-5xl">How we tested and improved the model</h1>
        <p className="mt-4">
          Our college notebook reported 97% accuracy. When we came back to it, we found that the model it saved caught{" "}
          {saved.caught} of {saved.failures} failures. This is how we got to {current.caught}.
        </p>
      </header>

      <section className="grid gap-6 bg-panel p-5 sm:p-7">
        <FailureDots {...saved} name="Model the notebook saved" />
        <FailureDots {...notebook} name="Notebook's gradient boosting" />
        <FailureDots {...current} name="Model on this site" />
        <p className="text-base text-muted">
          All three were trained on the same 8,000 readings and tested on the same 2,000. Each dot is a real failure, and filled
          dots were caught.
        </p>
      </section>

      <section>
        <h2 className="text-3xl">Why 97% meant so little</h2>
        <p className="mt-3">
          Only 339 of the 10,000 readings are failures. A model that never raises an alert is right 96.6% of the time, so
          accuracy hid how many failures we missed.
        </p>
      </section>

      <section>
        <h2 className="text-3xl">A scoring function that always returned zero</h2>
        <p className="mt-3">
          The notebook compared 15 models, and gradient boosting came first. We then ranked them again by cost, using our own
          scoring function. PyCaret, the library doing the comparison, passed that function an argument it didn&apos;t accept.
          Each call failed, and PyCaret recorded the failure as a score of 0.
        </p>
        <p className="mt-3">
          All 15 models tied, and the notebook saved the first one listed, logistic regression. With the function fixed,
          gradient boosting scored 98,410 and logistic regression 7,840, where higher is better.
        </p>
      </section>

      <section>
        <h2 className="text-3xl">What helped</h2>
        <p className="mt-3">
          The notebook had also dropped speed and torque, which most failures depend on. We tested one change at a time on the
          8,000 training readings and compared the cost of missed failures and wasted visits.
        </p>
        <table className="mt-5 w-full bg-panel text-left text-base">
          <thead className="border-b border-line text-sm text-muted">
            <tr>
              <th className="p-3 font-medium">Change</th>
              <th className="p-3 font-medium">Cost</th>
            </tr>
          </thead>
          <tbody>
            {steps.map(([change, cost]) => (
              <tr key={change} className="border-b border-line">
                <th className="p-3 font-normal">{change}</th>
                <td className="p-3">{dollars(cost * 1000)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-5">
          Giving failures more weight made things worse. Five tuned versions cost no less, and neither did seven other types of
          model.
        </p>
      </section>

      <section>
        <h2 className="text-3xl">An improvement we turned down</h2>
        <p className="mt-3">
          Adding the raw temperatures looked slightly better at first. But 84 of the 89 heat failures in the training readings
          sit close together in the data, so the model could have been memorizing that stretch. When we tested on separate
          blocks of readings, the version without raw temperatures cost less, so we left them out.
        </p>
      </section>

      <section>
        <h2 className="text-3xl">Fixing what the simulator showed us</h2>
        <p className="mt-3">
          The new model caught 63 of 68 failures with 8 false alarms. Then we tried it in the simulator, and it expected
          failures for worn tools at high speed, where the dataset&apos;s own rules say the machine is safe. It had almost no
          readings like that to learn from.
        </p>
        <p className="mt-3">
          We made it base each decision on at least 20 readings. Wrong alerts in those conditions fell from 63% to 16%, and the
          simulator now warns you when the model is guessing. On the test readings, false alarms went from 8 to{" "}
          {current.falseAlarms} and failures caught from 63 to {current.caught}. That costs a little more, {dollars(current.cost)}{" "}
          instead of $197k, but we trust it more in conditions it hasn&apos;t seen.
        </p>
      </section>

      <section>
        <h2 className="text-3xl">Where it still falls short</h2>
        <p className="mt-3">
          Three simple rules published with the dataset catch {rules.caught} of {rules.failures} with no false alarms, which beats
          our model. Tool wear failures look close to random, and the model caught none of the 4 in the test. We also used the
          test readings for two versions of the model, so they are no longer a completely fresh test.
        </p>
        <p className="mt-3">
          The <Link className="underline underline-offset-4" href="/model">results page</Link> has the full numbers, and the{" "}
          <a
            className="underline underline-offset-4"
            href="https://github.com/arghya2801/predictive-maintenance/blob/main/notebook/FINDINGS.md"
          >
            test notes
          </a>{" "}
          list every experiment.
        </p>
      </section>
    </article>
  );
}
