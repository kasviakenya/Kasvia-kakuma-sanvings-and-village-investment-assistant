import { describe, expect, it } from "vitest";
import { generateInviteCode, hashInviteCode, isWellFormedInviteCode } from "@/lib/invite-code";

describe("one-time invitation codes", () => {
  it("generates 10-character codes formatted XXXXX-XXXXX", () => {
    const code = generateInviteCode();
    expect(code).toMatch(/^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
    expect(isWellFormedInviteCode(code)).toBe(true);
  });
  it("hashes the same code identically regardless of case or dashes, never storing it plainly", async () => {
    const hash = await hashInviteCode("ABCDE-23456");
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(await hashInviteCode("abcde23456")).toBe(hash);
    expect(hash).not.toContain("ABCDE");
  });
  it("rejects malformed codes", () => {
    expect(isWellFormedInviteCode("ABCD-1234")).toBe(false);
    expect(isWellFormedInviteCode("ABCDE-0O1I2")).toBe(false);
  });
});
