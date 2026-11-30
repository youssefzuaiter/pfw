"use client";

import { useMemo, useState, type ChangeEvent } from "react";
import { Badge } from "../../../../components/badge/badge";
import { useReportingMoney } from "../../../../components/currency/reporting-currency-provider";
import { EngravingCanvas } from "../../../../components/note/engraving-canvas";
import { usePrefersReducedMotion } from "../../../../lib/hooks/use-prefers-reduced-motion";
import { useRollingNumber } from "../../../../lib/hooks/use-rolling-number";
import { agorot } from "../../../../lib/money";
import {
  buildNoteTimeline,
  eventsOnDay,
  lastDayOfUtcMonth,
  noteDayLabel,
  noteStateAtDay,
  ribbonSegments,
  safeShare,
  type RibbonKey,
} from "../../../../lib/note-timeline";
import type { SafeToSpendResult } from "../../../../lib/safe-to-spend";
import { SafeToSpendBreakdown } from "./safe-to-spend-breakdown";

export type SafeToSpendNoteProps = SafeToSpendResult & {
  /** `YYYY-MM`, the UTC month the figure is for. */
  month: string;
  /** The moment the figures are as of. */
  asOf: Date;
  netWorthAgorot: number;
};

/**
 * Whole-percent width classes. The ribbon's widths are data, but this app's
 * CSP blocks inline `style=` attributes (AGENTS.md §3x), and the card must
 * carry none (`tests/e2e/safe-to-spend.spec.ts`), so each width is one of
 * these literal classes, which Tailwind can see and a stylesheet can serve.
 */
const WIDTH = ["w-[0%]", "w-[1%]", "w-[2%]", "w-[3%]", "w-[4%]", "w-[5%]", "w-[6%]", "w-[7%]", "w-[8%]", "w-[9%]", "w-[10%]", "w-[11%]", "w-[12%]", "w-[13%]", "w-[14%]", "w-[15%]", "w-[16%]", "w-[17%]", "w-[18%]", "w-[19%]", "w-[20%]", "w-[21%]", "w-[22%]", "w-[23%]", "w-[24%]", "w-[25%]", "w-[26%]", "w-[27%]", "w-[28%]", "w-[29%]", "w-[30%]", "w-[31%]", "w-[32%]", "w-[33%]", "w-[34%]", "w-[35%]", "w-[36%]", "w-[37%]", "w-[38%]", "w-[39%]", "w-[40%]", "w-[41%]", "w-[42%]", "w-[43%]", "w-[44%]", "w-[45%]", "w-[46%]", "w-[47%]", "w-[48%]", "w-[49%]", "w-[50%]", "w-[51%]", "w-[52%]", "w-[53%]", "w-[54%]", "w-[55%]", "w-[56%]", "w-[57%]", "w-[58%]", "w-[59%]", "w-[60%]", "w-[61%]", "w-[62%]", "w-[63%]", "w-[64%]", "w-[65%]", "w-[66%]", "w-[67%]", "w-[68%]", "w-[69%]", "w-[70%]", "w-[71%]", "w-[72%]", "w-[73%]", "w-[74%]", "w-[75%]", "w-[76%]", "w-[77%]", "w-[78%]", "w-[79%]", "w-[80%]", "w-[81%]", "w-[82%]", "w-[83%]", "w-[84%]", "w-[85%]", "w-[86%]", "w-[87%]", "w-[88%]", "w-[89%]", "w-[90%]", "w-[91%]", "w-[92%]", "w-[93%]", "w-[94%]", "w-[95%]", "w-[96%]", "w-[97%]", "w-[98%]", "w-[99%]", "w-[100%]"] as const;

const SEGMENT: Record<RibbonKey, { label: string; swatch: string }> = {
  card: { label: "Card balance", swatch: "note-hatch-card" },
  envelopes: { label: "In envelopes", swatch: "note-hatch-envelopes" },
  bills: { label: "Bills to come", swatch: "note-hatch-bills" },
  debts: { label: "Debt payments", swatch: "note-hatch-debts" },
  goals: { label: "Goals this month", swatch: "note-hatch-goals" },
  safe: { label: "Safe to spend", swatch: "bg-accent" },
};

/** "$1,284.00" as ["$1,284", ".00"], so the cents can be set small. Anything else stays whole. */
function splitCents(text: string): [string, string] {
  const match = /^(.*?)([.,]\d{2})$/.exec(text);
  return match ? [match[1], match[2]] : [text, ""];
}

/**
 * The dashboard's Safe-to-Spend figure, printed as a banknote.
 *
 * The figure is the headline (`src/lib/safe-to-spend.ts` has the formula), the
 * engraving behind it breathes with how much of your cash is free, and the
 * ribbon shows where the rest of the cash is already spoken for. The slider
 * walks through the rest of the month using your real bills and expected
 * income (`src/lib/note-timeline.ts`): each bill is stamped PAID on its day,
 * and the point it makes is that paying a bill you already set aside does not
 * move safe to spend. Only your own spending, or income arriving, does.
 *
 * The line-by-line working stays one click away, on the note.
 */
export function SafeToSpendNote(props: SafeToSpendNoteProps) {
  const { isOverCommitted, expectedIncome, asOf, netWorthAgorot } = props;
  const money = useReportingMoney();
  const reduced = usePrefersReducedMotion();
  const [day, setDay] = useState(0);
  const [moved, setMoved] = useState({ from: 0, to: 0 });
  const [spendAllowance, setSpendAllowance] = useState(false);

  const timeline = useMemo(
    () =>
      buildNoteTimeline({
        todayDay: asOf.getUTCDate(),
        lastDay: lastDayOfUtcMonth(asOf),
        cashAgorot: Number(props.cashAgorot),
        cardOwedAgorot: Number(props.cardOwedAgorot),
        envelopeReserveAgorot: Number(props.envelopeReserveAgorot),
        billsNotCoveredAgorot: Number(props.billsNotCoveredAgorot),
        debtDueAgorot: Number(props.debtDueAgorot),
        goalDueAgorot: Number(props.goalDueAgorot),
        netWorthAgorot,
        bills: props.bills.map((bill) => ({
          name: bill.displayName,
          dueDay: bill.dueDate.getUTCDate(),
          totalAgorot: Number(bill.totalAgorot),
          coveredByEnvelopeAgorot: Number(bill.coveredByEnvelopeAgorot),
          deductedAgorot: Number(bill.deductedAgorot),
        })),
        income: expectedIncome.map((income) => ({
          name: income.displayName,
          dueDay: income.dueDate.getUTCDate(),
          totalAgorot: Number(income.totalAgorot),
        })),
      }),
    [asOf, netWorthAgorot, expectedIncome, props.bills, props.cashAgorot, props.cardOwedAgorot, props.envelopeReserveAgorot, props.billsNotCoveredAgorot, props.debtDueAgorot, props.goalDueAgorot],
  );

  const state = noteStateAtDay(timeline, day, { spendAllowance });
  const shown = useRollingNumber(state.safeAgorot, reduced);
  const fmt = (value: number, signed = false) => money.format(agorot(value), { showPositiveSign: signed });
  const [whole, cents] = splitCents(fmt(shown));
  // The figure is sized from the NOTE's width (container units) and from how many characters it has,
  // so a seven-figure balance in shekels still fits the note instead of being clipped by it.
  const numeralSize =
    whole.length <= 6
      ? "text-[clamp(4rem,22cqw,10.5rem)]"
      : whole.length <= 9
        ? "text-[clamp(3.25rem,15cqw,7.5rem)]"
        : "text-[clamp(2.5rem,10.5cqw,5.5rem)]";

  const label = noteDayLabel(asOf, day);
  const endLabel = noteDayLabel(asOf, timeline.daysLeft);
  const segments = ribbonSegments(state);
  const todays = eventsOnDay(timeline, day);
  const tickEvery = Math.max(1, Math.ceil(timeline.daysLeft / 10));

  const ribbonDescription = segments.map((segment) => `${SEGMENT[segment.key].label} ${fmt(segment.agorot)}`).join(", ");

  const sentences: string[] = [];
  if (timeline.daysLeft === 0) sentences.push("Today is the last day of the month.");
  else if (day === 0) sentences.push("Drag the slider to see what the rest of the month does to your money.");
  for (const bill of todays.bills) {
    sentences.push(`${bill.name} leaves your account (${fmt(bill.totalAgorot)}). It was already set aside, so safe to spend does not move.`);
  }
  for (const income of todays.income) {
    sentences.push(`${income.name} arrives, ${fmt(income.totalAgorot, true)}. Safe to spend rises to ${fmt(state.safeAgorot)}.`);
  }
  if (spendAllowance && day > 0) sentences.push(`You have spent ${fmt(state.spentAgorot)} of your daily allowance so far.`);
  if (day > 0 && todays.bills.length === 0 && todays.income.length === 0 && !spendAllowance) sentences.push("A quiet day. Nothing leaves your account.");

  const perDay =
    state.safeAgorot <= 0
      ? "Nothing is left to spend freely this month."
      : day >= timeline.daysLeft
        ? "That is the end of the month."
        : `About ${fmt(Math.floor(state.safeAgorot / (timeline.daysLeft - day)))} a day for the next ${timeline.daysLeft - day} day${timeline.daysLeft - day === 1 ? "" : "s"}.`;

  function handleDay(event: ChangeEvent<HTMLInputElement>) {
    const next = Number(event.target.value);
    setMoved({ from: day, to: next });
    setDay(next);
  }

  function handleSpend(event: ChangeEvent<HTMLInputElement>) {
    setSpendAllowance(event.target.checked);
  }

  const nextIncome = expectedIncome[0];

  return (
    <section
      aria-labelledby="safe-to-spend-heading"
      className="@container relative isolate overflow-hidden rounded-3xl border border-engrave/50 bg-note shadow-2xl shadow-black/40 after:pointer-events-none after:absolute after:inset-2.5 after:rounded-2xl after:border after:border-engrave/30 after:content-['']"
    >
      <EngravingCanvas share={safeShare(state)} phase={timeline.daysLeft > 0 ? day / timeline.daysLeft : 0} />

      <div className="relative z-10 flex flex-col items-center gap-5 px-5 py-9 text-center md:px-16">
        <div className="flex w-full justify-between gap-4 text-left">
          <div>
            <p className="font-caps text-xs tracking-[0.2em] text-engrave uppercase">Cash</p>
            <p className="font-numeral text-lg font-bold whitespace-nowrap text-accent min-[420px]:text-2xl md:text-3xl">{fmt(state.cashAgorot)}</p>
          </div>
          <div className="text-right">
            <p className="font-caps text-xs tracking-[0.2em] text-engrave uppercase">Net worth</p>
            <p className="font-numeral text-lg font-bold whitespace-nowrap text-accent min-[420px]:text-2xl md:text-3xl">{fmt(state.netWorthAgorot)}</p>
          </div>
        </div>

        <div className="relative px-2">
          <div aria-hidden="true" className="absolute -inset-x-10 -inset-y-8 -z-10 bg-[radial-gradient(closest-side,var(--pfw-note-deep),transparent)] opacity-90" />
          <div className="flex flex-wrap items-center justify-center gap-3">
            <h2 id="safe-to-spend-heading" className="font-caps text-xs tracking-[0.2em] text-engrave uppercase md:text-sm">
              Safe to spend until {endLabel.monthDay}
            </h2>
            {isOverCommitted ? <Badge variant="critical">Over-committed</Badge> : null}
          </div>
          <p
            data-testid="safe-to-spend-value"
            className={`font-numeral ${numeralSize} leading-[0.95] font-extrabold tracking-tight [text-shadow:0_2px_0_var(--pfw-note-deep),0_14px_30px_rgba(0,0,0,0.4)] ${state.safeAgorot < 0 ? "text-negative" : "text-accent"}`}
          >
            <span>{whole}</span>
            {cents ? <small className="ml-1 text-[0.26em] font-semibold text-muted">{cents}</small> : null}
          </p>
          <p className="mx-auto mt-2 max-w-[34ch] text-lg text-fg">{perDay}</p>
          {isOverCommitted ? (
            <p className="mx-auto mt-1 max-w-[44ch] text-sm text-muted">More is promised than you have for the rest of the month. Move or cover something to get back above zero.</p>
          ) : null}
          {props.expectedIncomeAgorot > 0 ? (
            <p data-testid="safe-to-spend-expected-income" className="mx-auto mt-1 max-w-[52ch] text-sm text-muted">
              Not counted: {fmt(Number(props.expectedIncomeAgorot))} of income still expected this month
              {nextIncome ? ` (${nextIncome.displayName}, ${nextIncome.dueDate.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })})` : ""}. If it arrives, you would have{" "}
              {fmt(Number(props.safeToSpendWithExpectedIncomeAgorot))}.
            </p>
          ) : null}
        </div>

        <div className="w-full max-w-4xl">
          <div role="img" aria-label={`Your cash divided: ${ribbonDescription}`} className="flex h-9 gap-[3px] rounded-lg border border-engrave/30 bg-note-deep/60 p-[3px]">
            {segments.map((segment) => (
              <div
                key={segment.key}
                className={`${WIDTH[Math.min(100, Math.max(1, Math.round(segment.widthPercent)))]} min-w-0 shrink rounded-[5px] transition-[width] duration-500 ${SEGMENT[segment.key].swatch}`}
              />
            ))}
          </div>
          <ul className="mt-3 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm">
            {segments.map((segment) => (
              <li key={segment.key} className={`inline-flex items-center gap-2 ${segment.key === "safe" ? "font-semibold text-accent" : "text-fg"}`}>
                <span aria-hidden="true" className={`h-3 w-5 rounded-sm border border-engrave/30 ${SEGMENT[segment.key].swatch}`} />
                {SEGMENT[segment.key].label}
                <span className="font-tabular-figures text-xs">{fmt(segment.agorot)}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="w-full max-w-4xl text-left">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <label htmlFor="note-day" className="font-caps text-sm tracking-[0.14em] text-accent">
              <span className="sr-only">Move through the month. </span>
              {day === 0 ? "Today, " : ""}
              {label.weekday} {label.monthDay}
            </label>
            <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-fg">
              <input type="checkbox" checked={spendAllowance} onChange={handleSpend} className="h-5 w-5 accent-accent" />
              Spend my daily allowance each day
            </label>
          </div>
          <input
            id="note-day"
            type="range"
            min={0}
            max={timeline.daysLeft}
            step={1}
            value={day}
            disabled={timeline.daysLeft === 0}
            onChange={handleDay}
            aria-describedby="note-narration"
            aria-valuetext={`${label.weekday} ${label.monthDay}`}
            className="note-range"
          />
          <div aria-hidden="true" className="-mt-1 flex justify-between px-1 font-tabular-figures text-[11px] text-engrave">
            {Array.from({ length: timeline.daysLeft + 1 }, (_, i) => (
              <span key={i} className="w-6 text-center">
                {i % tickEvery === 0 || i === timeline.daysLeft ? noteDayLabel(asOf, i).monthDay.replace(/^[A-Za-z]+ /, "") : ""}
              </span>
            ))}
          </div>
          <p id="note-narration" aria-live="polite" className="mt-2 min-h-[3em] text-[15px] text-fg">
            {sentences.join(" ")}
          </p>
        </div>

        {timeline.bills.length + timeline.income.length > 0 ? (
          <ul aria-label="Bills and income before the month ends" className="flex w-full max-w-4xl flex-wrap justify-center gap-2.5">
            {timeline.bills.map((bill) => {
              const paid = bill.dayIndex <= day;
              const justPaid = !reduced && paid && bill.dayIndex > moved.from && bill.dayIndex <= moved.to;
              return (
                <li key={`bill-${bill.name}-${bill.dueDay}`} className={`relative max-w-[9.5rem] flex-1 basis-32 rounded-[10px] border px-3 py-2.5 text-left leading-tight ${paid ? "border-accent text-fg" : "border-dashed border-engrave/50 text-engrave"}`}>
                  <span className="block text-sm font-semibold">{bill.name}</span>
                  <span className="font-tabular-figures text-[11px]">{noteDayLabel(asOf, bill.dayIndex).monthDay}</span>
                  <span className="mt-0.5 block font-tabular-figures text-[13px] text-fg">{fmt(bill.totalAgorot)}</span>
                  <span aria-hidden="true" className={`absolute top-1.5 right-1.5 -rotate-[10deg] rounded border-2 border-accent bg-note-deep/80 px-1.5 font-caps text-[10px] tracking-[0.14em] text-accent ${paid ? "opacity-100" : "opacity-0"} ${justPaid ? "uv-stamp" : ""}`}>
                    PAID
                  </span>
                  <span className="sr-only">{paid ? "paid" : "due"}</span>
                </li>
              );
            })}
            {timeline.income.map((income) => {
              const arrived = income.dayIndex <= day;
              return (
                <li key={`income-${income.name}-${income.dueDay}`} className={`relative max-w-[9.5rem] flex-1 basis-32 rounded-[10px] border px-3 py-2.5 text-left leading-tight ${arrived ? "border-accent text-fg" : "border-dashed border-accent/50 text-engrave"}`}>
                  <span className="block text-sm font-semibold text-accent">{income.name}</span>
                  <span className="font-tabular-figures text-[11px]">{noteDayLabel(asOf, income.dayIndex).monthDay}</span>
                  <span className="mt-0.5 block font-tabular-figures text-[13px] text-fg">{fmt(income.totalAgorot, true)}</span>
                  <span className="sr-only">{arrived ? "received" : "expected"}</span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-muted">No bills or income are expected before the month ends.</p>
        )}

        <p className="font-tabular-figures text-xs tracking-[0.14em] text-engrave uppercase">
          Series {asOf.getUTCFullYear()} · Day {asOf.getUTCDate() + day} of {lastDayOfUtcMonth(asOf)}
        </p>

        <div className="w-full max-w-4xl rounded-2xl bg-note-deep/70 px-4 pb-3 text-left">
          <SafeToSpendBreakdown {...props} />
        </div>
      </div>
    </section>
  );
}
