"use client";

import { useId, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, X } from "lucide-react";

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const announcement = {
  title: "Applications lab now booking Q1 trials.",
  detail: "Bring a part, material, and cycle-time target. Leave with a proven process.",
  link: "Request a trial",
  href: "#solutions",
};

export default function Banner1() {
  const id = useId();
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(true);

  return (
    <section
      aria-labelledby={id}
      className="relative w-full overflow-hidden bg-[#FFAE18] text-[#101226]"
    >
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="bar"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.35, ease: EASE }}
            className="border-b border-[#101226]/20 px-4 sm:px-6 lg:px-8"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5, ease: EASE, delay: 0.1 }}
              className="relative mx-auto flex h-12 w-full max-w-[1400px] items-center gap-4 pr-10 sm:justify-center sm:px-12"
            >
              <p
                id={id}
                className="min-w-0 truncate text-sm text-[#101226]/75"
              >
                <span className="font-semibold text-[#101226]">{announcement.title}</span>
                <span className="hidden md:inline"> {announcement.detail}</span>
              </p>
              <a
                href={announcement.href}
                className="group inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full text-sm font-semibold text-[#101226] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00CCEC] focus-visible:ring-offset-2"
              >
                {announcement.link}
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5"
                  strokeWidth={1.75}
                />
              </a>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Dismiss announcement"
                className="absolute -right-3.5 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-[#101226]/65 transition-colors duration-200 hover:bg-[#101226]/10 hover:text-[#101226] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#00CCEC]"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
