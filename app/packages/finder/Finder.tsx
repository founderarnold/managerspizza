"use client";
import { useState } from "react";
import Link from "next/link";
import { SimpleLeadForm } from "@/components/SimpleLeadForm";

const fields = [
  ["Goal", "Sell pizzas", "Produce in bulk", "Supply a province", "Operate a vending machine", "Supply a network"],
  ["Starting budget", "Keep upfront costs low", "Invest in equipment", "Expand an existing operation"],
  ["Space", "Home kitchen", "Retail counter", "Production or storage site"],
  ["Experience", "First business", "Already trading"],
  ["Equipment", "Need equipment", "Already equipped"],
];
const paths = [
  ["Pizza reseller", "Start with preorders and ask about a Trial / Pahiram agreement, deposit and returns."],
  ["Commissary partner", "Check batch size, sanitation, freezer capacity and dispatch temperatures."],
  ["Provincial distributor", "Ask about territory availability, minimum volume and refrigerated delivery routes."],
  ["Pizza vendo", "Confirm power, foot traffic, refilling and servicing arrangements."],
  ["Networking company", "Discuss member ordering, direct referrals and settlement reports."],
];
export default function Finder() {
  const [choices, set] = useState([0, 0, 0, 0, 0]);
  const [goal, budget, space, experience, kit] = choices;
  const summary = fields.map(([q, ...options], i) => q + " — " + options[choices[i]]).join("\n");
  return (
    <div className="grid items-start gap-6 md:grid-cols-2">
      <div className="card grid gap-5 p-6">
        {fields.map(([label, ...opts], i) => (
          <label className="label" key={label}>
            {i + 1}. {label}
            <select
              className="field"
              value={choices[i]}
              onChange={(e) => set(choices.map((v, j) => (j === i ? +e.target.value : v)))}
            >
              {opts.map((x, k) => (
                <option key={x} value={k}>
                  {x}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <section className="rounded-3xl bg-ink p-6 text-white">
        <div aria-live="polite">
          <p className="text-sm font-bold text-brand-yellow">Suggested discussion</p>
          <h2 className="my-3 text-3xl font-bold">{paths[goal][0]}</h2>
          <p>{paths[goal][1]}</p>
          <ul className="my-5 list-disc space-y-2 pl-5 text-sm">
            <li>
              {
                [
                  "Compare rental and deposit costs before buying.",
                  "Request an itemized equipment quote.",
                  "Ask for delivery capacity and volume terms.",
                ][budget]
              }
            </li>
            <li>
              {
                [
                  "Check permits and safe storage at home.",
                  "Measure counter and freezer space.",
                  "Confirm loading access and power requirements.",
                ][space]
              }
            </li>
            <li>
              {experience ? "Bring your weekly sales figures." : "Ask for starter training."}{" "}
              {kit ? "Check equipment compatibility." : "Include equipment in the estimate."}
            </li>
          </ul>
        </div>
        <p className="text-sm text-white/80">
          Availability, training, fees and freight require branch confirmation.
        </p>
        <Link href="/start-a-business" className="mt-4 inline-block underline">
          Compare business options
        </Link>
      </section>
      <details className="card p-5 md:col-span-2">
        <summary className="cursor-pointer font-bold">Request a consultation with my preferences</summary>
        <SimpleLeadForm
          kind="consultation"
          submitLabel="Request consultation"
          withSchedule
          preferences={summary}
        />
      </details>
    </div>
  );
}
