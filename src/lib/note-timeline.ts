/**
 * The Safe-to-Spend note's time slider: what the rest of the month does to
 * the money, day by day. Pure functions over the figures `computeSafeToSpend`
 * already produced (AGENTS.md §3b convention: no DAL, no DB, no clock).
 *
 * Every figure is an integer number of agorot (law #1). The one place a
 * division happens is the daily allowance, which is floored, so it never
 * promises more than the safe figure holds.
 *
 * THE INVARIANT this module exists to make visible: paying a bill that was
 * already counted does NOT change safe to spend. When a bill is paid, cash
 * falls by its full amount, and the same amount leaves the reserved side
 * (the part an envelope held leaves the envelope reserve, the rest leaves
 * "bills still to come"), so `cash - everything reserved` is unchanged. The
 * only things that move safe to spend are money you spend on top of the
 * plan (the daily allowance) and income that actually arrives.
 *
 *   safe(day) = safe(today) - spent(day) + incomeArrived(day)
 *
 * Income still expected is NOT in today's figure (a paycheck that has not
 * arrived is not spendable), and lands on the slider on its day.
 */

export type NoteBill = {
  name: string;
  /** Day of the month (UTC) the bill is expected. */
  dueDay: number;
  totalAgorot: number;
  /** How much of it an envelope already holds (leaves the envelope reserve when paid). */
  coveredByEnvelopeAgorot: number;
  /** How much of it is counted in "bills still to come" (leaves that line when paid). */
  deductedAgorot: number;
};

export type NoteIncome = {
  name: string;
  dueDay: number;
  totalAgorot: number;
};

export type NoteInput = {
  /** Day of the month (UTC) the figures are as of. */
  todayDay: number;
  /** Last day of that month. */
  lastDay: number;
  cashAgorot: number;
  cardOwedAgorot: number;
  envelopeReserveAgorot: number;
  billsNotCoveredAgorot: number;
  debtDueAgorot: number;
  goalDueAgorot: number;
  netWorthAgorot: number;
  bills: readonly NoteBill[];
  income: readonly NoteIncome[];
};

export type PlacedBill = NoteBill & {
  /** 1..daysLeft: how many days after today it lands. A bill whose day has already passed is overdue and lands tomorrow: late is not paid. */
  dayIndex: number;
  overdue: boolean;
};

export type PlacedIncome = NoteIncome & { dayIndex: number; overdue: boolean };

export type NoteTimeline = {
  input: NoteInput;
  /** Days from today to the end of the month. The slider runs 0..daysLeft. */
  daysLeft: number;
  bills: PlacedBill[];
  income: PlacedIncome[];
  /** Safe to spend today. */
  safeAgorot: number;
  /** What one day of spending can be without running out by month end. Floored. */
  allowancePerDayAgorot: number;
};

export type NoteState = {
  day: number;
  cashAgorot: number;
  cardOwedAgorot: number;
  envelopeReserveAgorot: number;
  billsNotCoveredAgorot: number;
  debtDueAgorot: number;
  goalDueAgorot: number;
  safeAgorot: number;
  netWorthAgorot: number;
  /** Spending on top of the plan so far (the daily allowance, when switched on). */
  spentAgorot: number;
  /** Income that has arrived by this day. */
  incomeArrivedAgorot: number;
};

function assertMoney(label: string, value: number): void {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${label} must be a whole number of agorot, got ${value}`);
  }
}

function place<T extends { dueDay: number }>(items: readonly T[], todayDay: number, daysLeft: number): (T & { dayIndex: number; overdue: boolean })[] {
  return items
    .map((item) => {
      const overdue = item.dueDay <= todayDay;
      const raw = overdue ? 1 : item.dueDay - todayDay;
      return { ...item, dayIndex: Math.min(raw, Math.max(daysLeft, 1)), overdue };
    })
    .sort((a, b) => a.dayIndex - b.dayIndex || a.dueDay - b.dueDay);
}

export function buildNoteTimeline(input: NoteInput): NoteTimeline {
  for (const [label, value] of [
    ["cash", input.cashAgorot],
    ["card owed", input.cardOwedAgorot],
    ["envelope reserve", input.envelopeReserveAgorot],
    ["bills", input.billsNotCoveredAgorot],
    ["debts", input.debtDueAgorot],
    ["goals", input.goalDueAgorot],
    ["net worth", input.netWorthAgorot],
  ] as const) {
    assertMoney(label, value);
  }
  if (!Number.isInteger(input.todayDay) || !Number.isInteger(input.lastDay) || input.todayDay < 1 || input.lastDay < input.todayDay) {
    throw new RangeError(`today (${input.todayDay}) must be a day between 1 and the last day of the month (${input.lastDay})`);
  }
  const daysLeft = input.lastDay - input.todayDay;
  const safeAgorot =
    input.cashAgorot - input.cardOwedAgorot - input.envelopeReserveAgorot - input.billsNotCoveredAgorot - input.debtDueAgorot - input.goalDueAgorot;
  return {
    input,
    daysLeft,
    bills: place(input.bills, input.todayDay, daysLeft),
    income: place(input.income, input.todayDay, daysLeft),
    safeAgorot,
    allowancePerDayAgorot: daysLeft > 0 && safeAgorot > 0 ? Math.floor(safeAgorot / daysLeft) : 0,
  };
}

/** The money on `day` (0 = today). With `spendAllowance`, you also spend the daily allowance on each day that has passed. */
export function noteStateAtDay(timeline: NoteTimeline, day: number, options: { spendAllowance?: boolean } = {}): NoteState {
  const d = Math.max(0, Math.min(timeline.daysLeft, Math.round(day)));
  let paidTotal = 0;
  let paidCovered = 0;
  let paidDeducted = 0;
  for (const bill of timeline.bills) {
    if (bill.dayIndex <= d && bill.dayIndex <= timeline.daysLeft) {
      paidTotal += bill.totalAgorot;
      paidCovered += bill.coveredByEnvelopeAgorot;
      paidDeducted += bill.deductedAgorot;
    }
  }
  let incomeArrived = 0;
  for (const income of timeline.income) {
    if (income.dayIndex <= d && income.dayIndex <= timeline.daysLeft) incomeArrived += income.totalAgorot;
  }
  const spent = options.spendAllowance ? d * timeline.allowancePerDayAgorot : 0;
  const i = timeline.input;
  const cash = i.cashAgorot - paidTotal - spent + incomeArrived;
  const envelopes = i.envelopeReserveAgorot - paidCovered;
  const bills = i.billsNotCoveredAgorot - paidDeducted;
  return {
    day: d,
    cashAgorot: cash,
    cardOwedAgorot: i.cardOwedAgorot,
    envelopeReserveAgorot: envelopes,
    billsNotCoveredAgorot: bills,
    debtDueAgorot: i.debtDueAgorot,
    goalDueAgorot: i.goalDueAgorot,
    safeAgorot: cash - i.cardOwedAgorot - envelopes - bills - i.debtDueAgorot - i.goalDueAgorot,
    netWorthAgorot: i.netWorthAgorot - paidTotal - spent + incomeArrived,
    spentAgorot: spent,
    incomeArrivedAgorot: incomeArrived,
  };
}

/** What happens on exactly `day`: bills that leave the account and income that arrives. */
export function eventsOnDay(timeline: NoteTimeline, day: number): { bills: PlacedBill[]; income: PlacedIncome[] } {
  return {
    bills: timeline.bills.filter((b) => b.dayIndex === day),
    income: timeline.income.filter((s) => s.dayIndex === day),
  };
}

export type RibbonKey = "card" | "envelopes" | "bills" | "debts" | "goals" | "safe";

export type RibbonSegment = { key: RibbonKey; agorot: number; widthPercent: number };

/**
 * The cash split into what is already spoken for and what is free, as shares
 * of one bar. Parts that are zero or negative are left out, so a negative safe
 * figure has no width (the bar is only as wide as what there is to divide).
 */
export function ribbonSegments(state: NoteState): RibbonSegment[] {
  const parts: { key: RibbonKey; agorot: number }[] = [
    { key: "card", agorot: state.cardOwedAgorot },
    { key: "envelopes", agorot: state.envelopeReserveAgorot },
    { key: "bills", agorot: state.billsNotCoveredAgorot },
    { key: "debts", agorot: state.debtDueAgorot },
    { key: "goals", agorot: state.goalDueAgorot },
    { key: "safe", agorot: state.safeAgorot },
  ];
  const visible = parts.filter((p) => p.agorot > 0);
  const total = visible.reduce((sum, p) => sum + p.agorot, 0);
  if (total === 0) return [];
  return visible.map((p) => ({ ...p, widthPercent: (p.agorot / total) * 100 }));
}

/** 0..1: how much of the cash is free. Drives the engraving. */
export function safeShare(state: NoteState): number {
  if (state.cashAgorot <= 0) return 0;
  return Math.max(0, Math.min(1, state.safeAgorot / state.cashAgorot));
}

/** The calendar date `day` days after `today` (UTC), as the label the slider shows. */
export function noteDayLabel(today: Date, day: number): { weekday: string; monthDay: string } {
  const date = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + day));
  return {
    weekday: date.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" }),
    monthDay: date.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }),
  };
}

/** Last day (1..31) of the UTC month `date` falls in. */
export function lastDayOfUtcMonth(date: Date): number {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
}
