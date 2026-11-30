import { describe, expect, it } from "vitest";
import {
  buildNoteTimeline,
  eventsOnDay,
  lastDayOfUtcMonth,
  noteDayLabel,
  noteStateAtDay,
  ribbonSegments,
  safeShare,
  type NoteInput,
} from "./note-timeline";

// Nov 21, a 30-day month: 9 days left. Cash 4,950.00, the rest as in the dashboard mock.
function input(overrides: Partial<NoteInput> = {}): NoteInput {
  return {
    todayDay: 21,
    lastDay: 30,
    cashAgorot: 495_000,
    cardOwedAgorot: 42_000,
    envelopeReserveAgorot: 118_000,
    billsNotCoveredAgorot: 156_000,
    debtDueAgorot: 0,
    goalDueAgorot: 50_600,
    netWorthAgorot: 4_821_000,
    bills: [
      { name: "Rent", dueDay: 24, totalAgorot: 115_000, coveredByEnvelopeAgorot: 0, deductedAgorot: 115_000 },
      { name: "Phone", dueDay: 25, totalAgorot: 3_800, coveredByEnvelopeAgorot: 0, deductedAgorot: 3_800 },
      { name: "Internet", dueDay: 27, totalAgorot: 5_900, coveredByEnvelopeAgorot: 0, deductedAgorot: 5_900 },
      { name: "Streamflix", dueDay: 28, totalAgorot: 1_379, coveredByEnvelopeAgorot: 0, deductedAgorot: 1_379 },
      { name: "Electricity", dueDay: 29, totalAgorot: 21_200, coveredByEnvelopeAgorot: 0, deductedAgorot: 21_200 },
      { name: "Insurance", dueDay: 30, totalAgorot: 8_721, coveredByEnvelopeAgorot: 0, deductedAgorot: 8_721 },
    ],
    income: [],
    ...overrides,
  };
}

describe("buildNoteTimeline", () => {
  it("computes today's safe figure and the days left", () => {
    const t = buildNoteTimeline(input());
    expect(t.daysLeft).toBe(9);
    expect(t.safeAgorot).toBe(128_400);
  });

  it("floors the daily allowance so it never promises more than the safe figure", () => {
    const t = buildNoteTimeline(input());
    expect(t.allowancePerDayAgorot).toBe(14_266); // 128,400 / 9 = 14,266.67
    expect(t.allowancePerDayAgorot * t.daysLeft).toBeLessThanOrEqual(t.safeAgorot);
  });

  it("gives no allowance when nothing is safe to spend, or on the last day of the month", () => {
    expect(buildNoteTimeline(input({ cashAgorot: 100_000 })).allowancePerDayAgorot).toBe(0);
    const last = buildNoteTimeline(input({ todayDay: 30 }));
    expect(last.daysLeft).toBe(0);
    expect(last.allowancePerDayAgorot).toBe(0);
  });

  it("places bills by the days after today and sorts them", () => {
    const t = buildNoteTimeline(input());
    expect(t.bills.map((b) => [b.name, b.dayIndex])).toEqual([
      ["Rent", 3],
      ["Phone", 4],
      ["Internet", 6],
      ["Streamflix", 7],
      ["Electricity", 8],
      ["Insurance", 9],
    ]);
  });

  it("puts an overdue bill tomorrow: late is not paid", () => {
    const t = buildNoteTimeline(
      input({ bills: [{ name: "Gym", dueDay: 15, totalAgorot: 9_000, coveredByEnvelopeAgorot: 0, deductedAgorot: 9_000 }], billsNotCoveredAgorot: 9_000 }),
    );
    expect(t.bills[0]).toMatchObject({ dayIndex: 1, overdue: true });
  });

  it("rejects an amount that is not a whole number of agorot", () => {
    expect(() => buildNoteTimeline(input({ cashAgorot: 4_950.5 }))).toThrow(RangeError);
  });

  it("rejects a day that is not in the month", () => {
    expect(() => buildNoteTimeline(input({ todayDay: 31 }))).toThrow(RangeError);
    expect(() => buildNoteTimeline(input({ todayDay: 0 }))).toThrow(RangeError);
  });
});

describe("noteStateAtDay", () => {
  it("is today's figures on day 0", () => {
    const state = noteStateAtDay(buildNoteTimeline(input()), 0);
    expect(state.cashAgorot).toBe(495_000);
    expect(state.safeAgorot).toBe(128_400);
    expect(state.spentAgorot).toBe(0);
  });

  it("does not change safe to spend when a counted bill is paid", () => {
    const t = buildNoteTimeline(input());
    const before = noteStateAtDay(t, 2);
    const after = noteStateAtDay(t, 3); // Rent lands
    expect(before.safeAgorot).toBe(128_400);
    expect(after.safeAgorot).toBe(128_400);
    expect(after.cashAgorot).toBe(495_000 - 115_000);
    expect(after.billsNotCoveredAgorot).toBe(156_000 - 115_000);
  });

  it("takes a bill's envelope-held part from the envelope reserve, not from bills to come", () => {
    const t = buildNoteTimeline(
      input({
        envelopeReserveAgorot: 118_000,
        billsNotCoveredAgorot: 156_000,
        bills: [{ name: "Water", dueDay: 23, totalAgorot: 10_000, coveredByEnvelopeAgorot: 6_000, deductedAgorot: 4_000 }],
      }),
    );
    const after = noteStateAtDay(t, 2);
    expect(after.envelopeReserveAgorot).toBe(112_000);
    expect(after.billsNotCoveredAgorot).toBe(152_000);
    expect(after.cashAgorot).toBe(485_000);
    expect(after.safeAgorot).toBe(t.safeAgorot);
  });

  it("keeps safe to spend equal to today's minus spending, plus income that arrived (the invariant)", () => {
    const t = buildNoteTimeline(input({ income: [{ name: "Salary", dueDay: 28, totalAgorot: 320_000 }] }));
    for (let d = 0; d <= t.daysLeft; d += 1) {
      for (const spendAllowance of [false, true]) {
        const s = noteStateAtDay(t, d, { spendAllowance });
        expect(s.safeAgorot).toBe(t.safeAgorot - s.spentAgorot + s.incomeArrivedAgorot);
      }
    }
  });

  it("counts down to about nothing at month end when the daily allowance is spent", () => {
    const t = buildNoteTimeline(input());
    const end = noteStateAtDay(t, 9, { spendAllowance: true });
    expect(end.spentAgorot).toBe(9 * 14_266);
    expect(end.safeAgorot).toBe(128_400 - 9 * 14_266);
    expect(end.safeAgorot).toBeGreaterThanOrEqual(0);
    expect(end.safeAgorot).toBeLessThan(9);
  });

  it("lets expected income land on its day and raise safe to spend", () => {
    const t = buildNoteTimeline(input({ income: [{ name: "Salary", dueDay: 28, totalAgorot: 320_000 }] }));
    expect(noteStateAtDay(t, 6).safeAgorot).toBe(128_400);
    expect(noteStateAtDay(t, 7).safeAgorot).toBe(128_400 + 320_000);
    expect(noteStateAtDay(t, 7).incomeArrivedAgorot).toBe(320_000);
  });

  it("moves net worth by what leaves and arrives, not by reserved money", () => {
    const t = buildNoteTimeline(input());
    expect(noteStateAtDay(t, 3).netWorthAgorot).toBe(4_821_000 - 115_000);
  });

  it("clamps the day into the month", () => {
    const t = buildNoteTimeline(input());
    expect(noteStateAtDay(t, -4).day).toBe(0);
    expect(noteStateAtDay(t, 99).day).toBe(9);
  });

  it("shows a negative safe figure as negative when more is promised than there is", () => {
    const t = buildNoteTimeline(input({ cashAgorot: 100_000 }));
    expect(noteStateAtDay(t, 0).safeAgorot).toBe(100_000 - 42_000 - 118_000 - 156_000 - 50_600);
    expect(noteStateAtDay(t, 0).safeAgorot).toBeLessThan(0);
  });
});

describe("eventsOnDay", () => {
  it("lists the bills and income that land on exactly that day", () => {
    const t = buildNoteTimeline(input({ income: [{ name: "Salary", dueDay: 24, totalAgorot: 320_000 }] }));
    const day3 = eventsOnDay(t, 3);
    expect(day3.bills.map((b) => b.name)).toEqual(["Rent"]);
    expect(day3.income.map((s) => s.name)).toEqual(["Salary"]);
    expect(eventsOnDay(t, 5)).toEqual({ bills: [], income: [] });
  });
});

describe("ribbonSegments", () => {
  it("splits the cash into shares that add up to 100", () => {
    const segs = ribbonSegments(noteStateAtDay(buildNoteTimeline(input()), 0));
    expect(segs.map((s) => s.key)).toEqual(["card", "envelopes", "bills", "goals", "safe"]);
    expect(segs.reduce((sum, s) => sum + s.widthPercent, 0)).toBeCloseTo(100, 9);
    expect(segs.find((s) => s.key === "safe")?.agorot).toBe(128_400);
  });

  it("leaves out parts that are zero", () => {
    const segs = ribbonSegments(noteStateAtDay(buildNoteTimeline(input({ cardOwedAgorot: 0, goalDueAgorot: 0 })), 0));
    expect(segs.map((s) => s.key)).toEqual(["envelopes", "bills", "safe"]);
  });

  it("gives a negative safe figure no width, and an empty bar when there is nothing at all", () => {
    const over = ribbonSegments(noteStateAtDay(buildNoteTimeline(input({ cashAgorot: 100_000 })), 0));
    expect(over.find((s) => s.key === "safe")).toBeUndefined();
    const none = ribbonSegments(
      noteStateAtDay(
        buildNoteTimeline(
          input({ cashAgorot: 0, cardOwedAgorot: 0, envelopeReserveAgorot: 0, billsNotCoveredAgorot: 0, goalDueAgorot: 0, bills: [], income: [] }),
        ),
        0,
      ),
    );
    expect(none).toEqual([]);
  });
});

describe("safeShare", () => {
  it("is the free part of the cash, between 0 and 1", () => {
    expect(safeShare(noteStateAtDay(buildNoteTimeline(input()), 0))).toBeCloseTo(128_400 / 495_000, 9);
    expect(safeShare(noteStateAtDay(buildNoteTimeline(input({ cashAgorot: 100_000 })), 0))).toBe(0);
    expect(safeShare(noteStateAtDay(buildNoteTimeline(input({ cashAgorot: 0 })), 0))).toBe(0);
  });
});

describe("dates", () => {
  it("labels the calendar day after today, in UTC, across a month boundary", () => {
    const today = new Date("2026-11-21T09:30:00Z");
    expect(noteDayLabel(today, 0)).toEqual({ weekday: "Sat", monthDay: "Nov 21" });
    expect(noteDayLabel(today, 3)).toEqual({ weekday: "Tue", monthDay: "Nov 24" });
    expect(noteDayLabel(today, 10)).toEqual({ weekday: "Tue", monthDay: "Dec 1" });
  });

  it("finds the last day of any month, leap years included", () => {
    expect(lastDayOfUtcMonth(new Date("2026-11-21T00:00:00Z"))).toBe(30);
    expect(lastDayOfUtcMonth(new Date("2028-02-10T00:00:00Z"))).toBe(29);
    expect(lastDayOfUtcMonth(new Date("2027-02-10T00:00:00Z"))).toBe(28);
    expect(lastDayOfUtcMonth(new Date("2026-12-31T23:59:00Z"))).toBe(31);
  });
});
