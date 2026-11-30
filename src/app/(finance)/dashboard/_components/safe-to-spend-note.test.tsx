import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { agorot } from "../../../../lib/money";
import { computeSafeToSpend, type PendingBill } from "../../../../lib/safe-to-spend";
import { SafeToSpendNote } from "./safe-to-spend-note";

const a = agorot;

function bill(overrides: Partial<PendingBill> = {}): PendingBill {
  return {
    merchantKey: "landlord",
    displayName: "Landlord",
    categoryId: "rent",
    occurrences: 1,
    amountEachAgorot: a(400_000),
    totalAgorot: a(400_000),
    dueDate: new Date("2026-10-25T00:00:00Z"),
    overdue: false,
    ...overrides,
  };
}

// Oct 10, a 31-day month: 21 days left.
const AS_OF = new Date("2026-10-10T12:00:00Z");

function card(input: Partial<Parameters<typeof computeSafeToSpend>[0]> = {}, asOf: Date = AS_OF) {
  const result = computeSafeToSpend({
    cashAgorot: a(1_000_000),
    cardOwedAgorot: a(0),
    pendingBills: [],
    envelopes: [],
    goalsDue: [],
    ...input,
  });
  return render(<SafeToSpendNote {...result} month="2026-10" asOf={asOf} netWorthAgorot={5_000_000} />);
}

// jsdom has no matchMedia or canvas. The note asks for reduced motion (so numbers do not roll and nothing
// loops) and draws on a canvas it cannot get here, which is exactly the path a real reduced-motion browser takes.
beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("reduce"),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })),
  );
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("SafeToSpendNote", () => {
  it("shows the figure as the headline", () => {
    card({ cardOwedAgorot: a(250_000) });
    expect(screen.getByTestId("safe-to-spend-value")).toHaveTextContent("₪7,500.00");
    expect(screen.queryByText("Over-committed")).not.toBeInTheDocument();
  });

  it("shows a negative figure as negative with a badge, never as zero", () => {
    card({ cashAgorot: a(100_000), pendingBills: [bill()] });
    const value = screen.getByTestId("safe-to-spend-value");
    expect(value).toHaveTextContent("-₪3,000.00");
    expect(value).toHaveClass("text-negative");
    expect(screen.getByText("Over-committed")).toBeInTheDocument();
  });

  it("spells the calculation out line by line", () => {
    card({ cardOwedAgorot: a(100_000), envelopes: [{ categoryId: "g", categoryName: "Groceries", balanceAgorot: a(200_000) }] });
    for (const label of [
      "Cash in checking and savings",
      "Credit card balances owed",
      "Envelope money still unspent",
      "Bills still due this month",
      "Debt minimum payments due",
      "Goal contributions due this month",
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.getByText("How this is calculated")).toBeInTheDocument();
  });

  it("says when a bill is already held by its envelope", () => {
    card({
      envelopes: [{ categoryId: "rent", categoryName: "Rent", balanceAgorot: a(450_000) }],
      pendingBills: [bill()],
    });
    expect(screen.getByText("Paid from its envelope, so it is not deducted again.")).toBeInTheDocument();
  });

  it("says when a bill's charge is late", () => {
    card({ pendingBills: [bill({ overdue: true, dueDate: new Date("2026-10-05T00:00:00Z") })] });
    expect(screen.getByText(/expected Oct 5, not charged yet/)).toBeInTheDocument();
  });

  it("explains an over-budget envelope without adding anything back", () => {
    card({ envelopes: [{ categoryId: "d", categoryName: "Dining", balanceAgorot: a(-30_000) }] });
    const section = screen.getByText("Over budget").parentElement!;
    expect(within(section).getByText("Dining")).toBeInTheDocument();
    expect(within(section).getByText(/never adds anything back/)).toBeInTheDocument();
  });

  it("lists a debt's minimum, and says when a recurring bill already covers it", () => {
    card({
      debtsDue: [
        { debtId: "d1", name: "Student loan", minimumAgorot: a(40_000), paidThisMonthAgorot: a(10_000), dueAgorot: a(30_000), handledByBill: null },
        { debtId: "d2", name: "Car loan", minimumAgorot: a(90_000), paidThisMonthAgorot: a(0), dueAgorot: a(0), handledByBill: "Car loan payment" },
      ],
    });
    expect(screen.getByTestId("safe-to-spend-value")).toHaveTextContent("₪9,700.00");
    const section = screen.getByText("Debt payments this month").parentElement!;
    expect(within(section).getByText("Student loan")).toBeInTheDocument();
    expect(within(section).getByText(/paid as the recurring bill "Car loan payment", so not counted again/)).toBeInTheDocument();
  });

  it("reports income still expected beside the figure without adding it in", () => {
    card({ expectedIncome: [bill({ merchantKey: "employer", displayName: "Employer", totalAgorot: a(800_000) })] });
    expect(screen.getByTestId("safe-to-spend-value")).toHaveTextContent("₪10,000.00");
    const note = screen.getByTestId("safe-to-spend-expected-income");
    expect(note).toHaveTextContent("₪8,000.00 of income still expected this month (Employer, Oct 25)");
    expect(note).toHaveTextContent("you would have ₪18,000.00");
  });

  it("says plainly when savings are kept as a reserve", () => {
    card({ savingsCounted: false, savingsAgorot: a(500_000) });
    expect(screen.getByText("Cash in checking")).toBeInTheDocument();
    expect(screen.queryByText("Cash in checking and savings")).not.toBeInTheDocument();
    expect(screen.getByText(/kept as a reserve and not counted/)).toBeInTheDocument();
  });

  it("omits the bills, goals and over-budget sections when there is nothing to show", () => {
    card();
    expect(screen.queryByText("Debt payments this month")).not.toBeInTheDocument();
    expect(screen.queryByTestId("safe-to-spend-expected-income")).not.toBeInTheDocument();
    expect(screen.queryByText("Bills still to come")).not.toBeInTheDocument();
    expect(screen.queryByText("Goals this month")).not.toBeInTheDocument();
    expect(screen.queryByText("Over budget")).not.toBeInTheDocument();
  });

  describe("the note", () => {
    function twoBills() {
      return [
        bill({ merchantKey: "rent", displayName: "Rent", categoryId: null, amountEachAgorot: a(300_000), totalAgorot: a(300_000), dueDate: new Date("2026-10-13T00:00:00Z") }),
        bill({ merchantKey: "phone", displayName: "Phone", categoryId: null, amountEachAgorot: a(10_000), totalAgorot: a(10_000), dueDate: new Date("2026-10-15T00:00:00Z") }),
      ];
    }

    it("is a region named Safe to spend and shows the date it runs until", () => {
      card();
      const region = screen.getByRole("region", { name: /Safe to spend/ });
      expect(within(region).getByRole("heading", { name: "Safe to spend until Oct 31" })).toBeInTheDocument();
    });

    it("carries no inline style attribute, which this app's CSP would block", () => {
      const { container } = card({ cardOwedAgorot: a(250_000), pendingBills: twoBills() });
      expect(container.querySelectorAll("[style]")).toHaveLength(0);
    });

    /** The figure printed under a corner's label ("Cash", "Net worth"). */
    function corner(label: string): string | null {
      return screen.getByText(label).nextElementSibling?.textContent ?? null;
    }

    it("shows cash and net worth in the corners and a text description of the ribbon", () => {
      card({ cardOwedAgorot: a(250_000) });
      expect(corner("Cash")).toBe("₪10,000.00");
      expect(corner("Net worth")).toBe("₪50,000.00");
      expect(screen.getByRole("img", { name: /Your cash divided: .*Card balance ₪2,500.00.*Safe to spend ₪7,500.00/ })).toBeInTheDocument();
    });

    it("runs the slider from today to the end of the month", () => {
      card();
      const slider = screen.getByRole("slider", { name: /Move through the month/ });
      expect(slider).toHaveAttribute("min", "0");
      expect(slider).toHaveAttribute("max", "21");
      expect(slider).toHaveAttribute("aria-valuetext", "Sat Oct 10");
    });

    /** A bill's chip in the row of stamps (the breakdown lists the same names, so scope to the row). */
    function chip(name: string): HTMLElement {
      const row = screen.getByRole("list", { name: "Bills and income before the month ends" });
      return within(row).getByText(name).closest("li")!;
    }

    it("stamps a bill PAID on its day and leaves safe to spend where it was", () => {
      card({ pendingBills: twoBills() });
      const before = screen.getByTestId("safe-to-spend-value").textContent;
      const slider = screen.getByRole("slider", { name: /Move through the month/ });

      fireEvent.change(slider, { target: { value: "2" } });
      expect(slider).toHaveAttribute("aria-valuetext", "Mon Oct 12");
      expect(chip("Rent")).toHaveTextContent("due");

      fireEvent.change(slider, { target: { value: "3" } });
      expect(slider).toHaveAttribute("aria-valuetext", "Tue Oct 13");
      expect(chip("Rent")).toHaveTextContent("paid");
      expect(chip("Phone")).toHaveTextContent("due");
      expect(screen.getByText(/Rent leaves your account \(₪3,000.00\)\. It was already set aside, so safe to spend does not move\./)).toBeInTheDocument();
      expect(screen.getByTestId("safe-to-spend-value").textContent).toBe(before);
    });

    it("takes the paid bill off cash but not off safe to spend", () => {
      card({ pendingBills: twoBills() });
      expect(corner("Cash")).toBe("₪10,000.00");
      fireEvent.change(screen.getByRole("slider"), { target: { value: "3" } });
      expect(corner("Cash")).toBe("₪7,000.00");
      expect(corner("Net worth")).toBe("₪47,000.00");
    });

    it("counts safe to spend down when the daily allowance is spent, and says so", () => {
      card();
      const before = screen.getByTestId("safe-to-spend-value").textContent;
      fireEvent.click(screen.getByLabelText("Spend my daily allowance each day"));
      fireEvent.change(screen.getByRole("slider"), { target: { value: "10" } });
      expect(screen.getByTestId("safe-to-spend-value").textContent).not.toBe(before);
      expect(screen.getByText(/You have spent .* of your daily allowance so far\./)).toBeInTheDocument();
    });

    it("lets expected income land on its day and raise the figure", () => {
      card({ expectedIncome: [bill({ merchantKey: "employer", displayName: "Employer", totalAgorot: a(800_000), dueDate: new Date("2026-10-25T00:00:00Z") })] });
      expect(screen.getByTestId("safe-to-spend-value")).toHaveTextContent("₪10,000.00");
      fireEvent.change(screen.getByRole("slider"), { target: { value: "15" } });
      expect(screen.getByTestId("safe-to-spend-value")).toHaveTextContent("₪18,000.00");
      expect(screen.getByText(/Employer arrives, \+₪8,000.00\. Safe to spend rises to ₪18,000.00\./)).toBeInTheDocument();
    });

    it("disables the slider on the last day of the month", () => {
      card({}, new Date("2026-10-31T12:00:00Z"));
      expect(screen.getByRole("slider")).toBeDisabled();
      expect(screen.getByText("Today is the last day of the month.")).toBeInTheDocument();
    });

    it("says so when no bills or income are expected", () => {
      card();
      expect(screen.getByText("No bills or income are expected before the month ends.")).toBeInTheDocument();
    });

    it("keeps the working one click away on the note", () => {
      card({ cardOwedAgorot: a(250_000) });
      act(() => {
        screen.getByText("How this is calculated").click();
      });
      expect(screen.getByText("Credit card balances owed")).toBeInTheDocument();
    });
  });
});
