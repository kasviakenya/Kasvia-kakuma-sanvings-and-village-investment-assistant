// One-time officer registration codes. Codes are never stored; only their SHA-256 fingerprint is.
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I

export function normalizeInviteCode(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function isWellFormedInviteCode(value: string) {
  const code = normalizeInviteCode(value);
  return code.length === 10 && [...code].every((char) => ALPHABET.includes(char));
}

export function generateInviteCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  const code = Array.from(bytes, (byte) => ALPHABET[byte % ALPHABET.length]).join("");
  return `${code.slice(0, 5)}-${code.slice(5)}`;
}

export async function hashInviteCode(value: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`kasvia-invite:${normalizeInviteCode(value)}`),
  );
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
