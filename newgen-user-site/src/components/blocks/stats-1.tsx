"use client";

import { useId } from "react";
import { motion, useReducedMotion } from "motion/react";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
const VIEWPORT = { once: true, margin: "-80px" } as const;

const chartData = [
  {
    label: "Spindle uptime",
    percentage: 64,
    color: "bg-[#FFAE18] text-[#101226]",
  },
  {
    label: "Tool change & probing",
    percentage: 23,
    color: "bg-[#00CCEC] text-[#101226]",
  },
  {
    label: "Planned service",
    percentage: 13,
    color: "bg-[#172638] text-[#F4F7FC]",
  },
];

export default function Stats1() {
  const id = useId();
  const reduce = useReducedMotion();
  const rise = (delay: number) => ({
    initial: { opacity: 0, y: reduce ? 0 : 16 },
    whileInView: { opacity: 1, y: 0 },
    viewport: VIEWPORT,
    transition: { duration: 0.6, ease: EASE, delay },
  });

  return (
    <section
      aria-labelledby={id}
      className="relative w-full overflow-hidden bg-[#080D18] px-4 py-24 text-[#F4F7FC] sm:px-6 sm:py-28 lg:px-8 lg:py-32"
    >
      <div className="mx-auto w-full max-w-[1400px]">
        <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-2 lg:gap-16">
          <div className="flex flex-col items-start">
            <motion.h2
              {...rise(0)}
              id={id}
              className="max-w-xl text-3xl font-medium leading-[1.06] tracking-tight text-balance text-[#F4F7FC] sm:text-5xl lg:text-6xl"
            >
              98.7% productive uptime, measured on the floor.
            </motion.h2>

            <motion.button
              {...rise(0.06)}
              type="button"
              className="mt-8 inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-full bg-[#FFAE18] px-5 text-sm font-semibold text-[#101226] transition-colors duration-200 hover:bg-[#ffc04b] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00CCEC] focus-visible:ring-offset-2 focus-visible:ring-offset-[#080D18] active:scale-[0.98]"
            >
              Model your production cell
            </motion.button>
          </div>

          <motion.div
            {...rise(0.12)}
            className="flex flex-col gap-6 rounded-2xl border border-[#879AB7]/25 bg-[#111B29] p-6"
          >
            <h3 className="text-xl font-medium tracking-tight text-[#F4F7FC] sm:text-2xl">
              Typical automated shift
            </h3>

            <div className="flex h-[400px] flex-col overflow-hidden rounded-lg sm:h-[500px] lg:h-[600px]">
              {chartData.map((item) => (
                <div
                  key={item.label}
                  className={`${item.color} flex items-start justify-between gap-4 px-6 py-6 sm:px-8 md:px-10`}
                  style={{ flexGrow: item.percentage }}
                >
                  <span className="text-lg font-medium tracking-tight sm:text-xl md:text-2xl">
                    {item.label}
                  </span>
                  <span className="text-3xl font-medium tracking-tight tabular-nums sm:text-4xl md:text-5xl lg:text-6xl">
                    {item.percentage}%
                  </span>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
