export type KasviaRole = "admin" | "treasurer" | "secretary";

const rolePermissions: Record<string, KasviaRole[]> = {
  members_create: ["admin", "secretary"],
  members_edit: ["admin", "secretary"],
  members_deactivate: ["admin"],
  savings_record: ["admin", "treasurer"],
  savings_void: ["admin"],
  loans_apply: ["admin", "secretary", "treasurer"],
  loans_approve: ["admin"],
  loans_disburse: ["admin", "treasurer"],
  repayments_record: ["admin", "treasurer"],
  fines_record: ["admin", "treasurer"],
  welfare_record: ["admin", "treasurer"],
  expenses_record: ["admin", "treasurer"],
  meetings_record: ["admin", "secretary"],
  reports_view: ["admin", "treasurer", "secretary"],
  reports_financial: ["admin", "treasurer"],
  cycles_manage: ["admin"],
  users_manage: ["admin"],
  settings_manage: ["admin"],
  audit_view: ["admin"],
};

export function roleCan(role: KasviaRole | null | undefined, action: string) {
  return role ? (rolePermissions[action] ?? []).includes(role) : false;
}

export function isLastAdministrator(role: string, administratorCount: number) {
  return role === "admin" && administratorCount <= 1;
}

export function formatKES(value: number | string | null | undefined) {
  const amount = Number(value ?? 0);
  return `KSh ${amount.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function calculateLoanInterest(
  principalValue: number,
  rateValue: number,
  method: string,
  periodsValue: number,
) {
  const principal = Number(principalValue) || 0;
  const rate = Number(rateValue) || 0;
  const periods = Number(periodsValue) || 1;
  let interest = 0;

  if (method === "Declining balance") {
    let balance = principal;
    const principalPerPeriod = principal / periods;
    for (let period = 0; period < periods; period += 1) {
      interest += balance * (rate / 100);
      balance -= principalPerPeriod;
    }
  } else {
    interest = principal * (rate / 100);
  }

  const roundedInterest = Math.round(interest * 100) / 100;
  return {
    interest: roundedInterest,
    total: Math.round((principal + roundedInterest) * 100) / 100,
  };
}

export function splitRepayment(
  amountValue: number,
  remainingInterestValue: number,
  outstandingBalanceValue: number,
) {
  const amount = Number(amountValue);
  const remainingInterest = Math.max(0, Number(remainingInterestValue));
  const outstandingBalance = Number(outstandingBalanceValue);
  if (!Number.isFinite(amount) || amount <= 0)
    throw new Error("Enter a positive repayment amount.");
  if (amount > outstandingBalance + 0.01)
    throw new Error("Repayment exceeds the remaining balance.");
  const interestPortion = Math.min(amount, remainingInterest);
  const principalPortion = amount - interestPortion;
  return {
    interestPortion: Math.round(interestPortion * 100) / 100,
    principalPortion: Math.round(principalPortion * 100) / 100,
    balance: Math.max(0, Math.round((outstandingBalance - amount) * 100) / 100),
  };
}

export function calculateExpectedCash(totals: {
  savings: number;
  repayments: number;
  fines: number;
  welfareContributions: number;
  welfarePayments: number;
  loanDisbursements: number;
  expenses: number;
}) {
  return (
    totals.savings +
    totals.repayments +
    totals.fines +
    totals.welfareContributions -
    totals.welfarePayments -
    totals.loanDisbursements -
    totals.expenses
  );
}

export function makeRecordId(kind: "member" | "transaction" | "loan" | "receipt" | "meeting") {
  const suffix = crypto.randomUUID().replaceAll("-", "").slice(0, 8).toUpperCase();
  if (kind === "member") return `VSL-${suffix}`;
  if (kind === "meeting") return `MTG-${suffix}`;
  if (kind === "loan") return `LOAN-${new Date().getFullYear()}-${suffix}`;
  if (kind === "receipt") return `RCT-${new Date().getFullYear()}-${suffix}`;
  return `TXN-${new Date().getFullYear()}-${suffix}`;
}

export function todayISO() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}
