"use client";

import { useState } from "react";

// Example position: $12,480 supplied, $4,665 borrowed, collateral worth $9,984 after
// liquidation thresholds, so a health factor of 2.14.
const WEIGHTED_COLLATERAL = 9984;
const DEBT = 4665;
const GAUGE_MIN = 0.75;
const GAUGE_SPAN = 2.25;

const ZONES = [
  { label: "Safe", chip: "bg-earn-soft text-earn" },
  { label: "Caution", chip: "bg-owe-soft text-owe" },
  { label: "Liquidation", chip: "bg-risk-soft text-risk" },
];

/** Hero demo: the dashboard's runway gauge and what-if slider on an example position. */
export default function RunwayDemo() {
  const [drop, setDrop] = useState(0);

  const hf = (WEIGHTED_COLLATERAL * (1 - drop / 100)) / DEBT;
  const zone = ZONES[hf >= 1.5 ? 0 : hf >= 1 ? 1 : 2];
  const room = hf > 1 ? Math.floor((1 - 1 / hf) * 100) : 0;
  const pos = Math.min(94, Math.max(6, ((hf - GAUGE_MIN) / GAUGE_SPAN) * 100));

  return (
    <div className="card flex min-w-0 flex-col gap-3.5 border-[1.5px] border-ink shadow-[4px_4px_0_#101814] max-md:p-4 md:gap-5 md:shadow-[6px_6px_0_#101814]">
      <div className="flex items-center justify-between gap-3">
        <p className="eyebrow">Try it · example position</p>
        <span className={`rounded-full px-3 py-1 text-sm font-semibold ${zone.chip}`}>{zone.label}</span>
      </div>
      <p aria-live="polite" className="font-display text-[21px] font-semibold leading-tight md:text-[26px]">
        {hf < 1
          ? "At this value, part of the collateral would be sold to repay the loan."
          : `Collateral can lose another ${room}% of its value before liquidation.`}
      </p>
      <div>
        <div className="relative pt-8">
          <div
            className="absolute top-0 flex -translate-x-1/2 flex-col items-center transition-[left] duration-200 motion-reduce:transition-none"
            style={{ left: `${pos}%` }}
          >
            <span className="whitespace-nowrap rounded-md bg-ink px-2 font-data text-sm font-medium text-white">
              {hf.toFixed(2)}
            </span>
            <span aria-hidden="true" className="h-[26px] w-0.5 bg-ink" />
          </div>
          <div aria-hidden="true" className="flex h-3.5 gap-[3px] rounded-lg outline-[1.5px] outline-offset-2 outline-ink outline-solid">
            <span className="basis-[11.1%] rounded-l-[7px] bg-zone-liquidation" />
            <span className="basis-[22.2%] bg-zone-caution" />
            <span className="flex-1 rounded-r-[7px] bg-lime" />
          </div>
        </div>
        <div aria-hidden="true" className="mt-2.5 flex text-[13px] text-ink-muted">
          <span className="basis-[11.1%]">Liq.</span>
          <span className="basis-[22.2%]">Caution</span>
          <span className="flex-1">Safe</span>
        </div>
      </div>
      <div className="flex flex-col gap-1 border-t border-line pt-3.5">
        <div className="flex justify-between gap-3">
          <label htmlFor="demo-drop" className="text-[15px] font-semibold">
            Drag: what if the collateral loses value?
          </label>
          <span className="font-data text-[15px]">−{drop}%</span>
        </div>
        <input
          id="demo-drop"
          type="range"
          min={0}
          max={70}
          step={1}
          value={drop}
          onChange={(e) => setDrop(Number(e.target.value))}
          aria-valuetext={`Collateral down ${drop}%, health factor ${hf.toFixed(2)}, ${zone.label}`}
          className="h-11 w-full cursor-pointer accent-ink"
        />
        <p className="text-[13px] text-ink-muted">
          Supplied <span className="font-data">$12,480.00</span>, borrowed{" "}
          <span className="font-data">$4,665.00</span>. The same gauge sits on your real dashboard.
        </p>
      </div>
    </div>
  );
}
