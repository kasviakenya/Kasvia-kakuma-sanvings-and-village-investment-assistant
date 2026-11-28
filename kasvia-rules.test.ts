import { describe, expect, it } from "vitest";

import {
  calculateExpectedCash,
  calculateLoanInterest,
  isLastAdministrator,
  roleCan,
  splitRepayment,
} from "@/lib/kasvia";

describe("KASVIA role permissions", () => {
  it("protects the last Administrator from removal or demotion", () => {
    expect(isLastAdministrator("admin", 1)).toBe(true);
    expect(isLastAdministrator("admin", 2)).toBe(false);
    expect(isLastAdministrator("secretary", 1)).toBe(false);
  });
  it("keeps loan approval Administrator-only", () => {
    expect(roleCan("admin", "loans_approve")).toBe(true);
    expect(roleCan("treasurer", "loans_approve")).toBe(false);
    expect(roleCan("secretary", "loans_approve")).toBe(false);
  });

  it("allows Treasurers to record savings but only Administrators to void them", () => {
    expect(roleCan("treasurer", "savings_record")).toBe(true);
    expect(roleCan("treasurer", "savings_void")).toBe(false);
    expect(roleCan("admin", "savings_void")).toBe(true);
  });

  it("limits financial reports and cash reconciliation to officers with finance access", () => {
    expect(roleCan("admin", "reports_financial")).toBe(true);
    expect(roleCan("treasurer", "reports_financial")).toBe(true);
    expect(roleCan("secretary", "reports_financial")).toBe(false);
  });

  it("allows only Administrators to manage officer invitations and roles", () => {
    expect(roleCan("admin", "users_manage")).toBe(true);
    expect(roleCan("treasurer", "users_manage")).toBe(false);
    expect(roleCan("secretary", "users_manage")).toBe(false);
  });
});

describe("KASVIA loan rules", () => {
  it("uses the configured flat interest rate", () => {
    expect(calculateLoanInterest(10000, 10, "Flat interest", 3)).toEqual({
      interest: 1000,
      total: 11000,
    });
  });

  it("charges declining balance interest on each reducing period balance", () => {
    expect(calculateLoanInterest(10000, 10, "Declining balance", 3)).toEqual({
      interest: 2000,
      total: 12000,
    });
  });

  it("applies each repayment to remaining interest before principal", () => {
    expect(splitRepayment(1200, 500, 5000)).toEqual({
      interestPortion: 500,
      principalPortion: 700,
      balance: 3800,
    });
  });

  it("rejects a repayment above the outstanding balance", () => {
    expect(() => splitRepayment(1001, 100, 1000)).toThrow(
      "Repayment exceeds the remaining balance.",
    );
  });

  it("calculates expected cash from all income and outflow categories", () => {
    expect(
      calculateExpectedCash({
        savings: 12000,
        repayments: 2400,
        fines: 300,
        welfareContributions: 1800,
        welfarePayments: 500,
        loanDisbursements: 5000,
        expenses: 700,
      }),
    ).toBe(10300);
  });
});
