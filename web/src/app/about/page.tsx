import type { Metadata } from "next";

export const metadata: Metadata = { title: "About" };

const link = "underline decoration-line underline-offset-4 hover:decoration-current";

export default function About() {
  return (
    <div className="grid max-w-prose gap-10">
      <section>
        <h1 className="text-4xl">About this project</h1>
        <p className="mt-4 text-lg">
          This began as a team project for our college&apos;s EPICS course. The original had a React site, an Express API, a
          Python model and an Arduino temperature sensor. The parts were never fully connected.
        </p>
        <p className="mt-4 text-lg">
          This version is a rebuild that connects everything, with a new model, API and site.
        </p>
        <p className="mt-4">
          <a className={link} href="https://github.com/Epics-IoT-Project-Devs">
            The original team&apos;s repositories
          </a>
        </p>
      </section>
      <section>
        <h2 className="text-2xl">How it works</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li>A gradient boosting model, trained with scikit-learn on 8,000 readings.</li>
          <li>A FastAPI service that scores readings and draws the risk map.</li>
          <li>A Postgres table holding 2,000 test readings and their scores.</li>
          <li>This Next.js site.</li>
        </ul>
      </section>
      <section>
        <h2 className="text-2xl">What it can&apos;t do</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li>The data is synthetic, so these results say little about a real factory.</li>
          <li>It misses most tool wear failures, which look close to random in this dataset.</li>
          <li>The dataset has no machine IDs. The replay groups readings by product line instead.</li>
          <li>The costs are the original notebook&apos;s hypothetical figures.</li>
        </ul>
      </section>
      <section>
        <h2 className="text-2xl">Data</h2>
        <p className="mt-3">
          The{" "}
          <a className={link} href="https://www.kaggle.com/datasets/shivamb/machine-predictive-maintenance-classification">
            Machine Predictive Maintenance Classification
          </a>{" "}
          dataset on Kaggle: 10,000 readings, 339 of them failures.
        </p>
      </section>
    </div>
  );
}
