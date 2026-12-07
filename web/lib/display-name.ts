import type { NameStatus } from "@/components/storyline/NameField";

// Why (STO-35): the database owns the name rules (migration 20261207130000, check_display_name). This file
// only (a) mirrors the cheap length and character checks so the form reacts as you type, and (b) turns the
// database's error codes into the form's statuses. If the rules change, change the migration first; the
// server still rejects anything this lets through.
const MIN = 4;
const MAX = 20;

export function checkName(name: string): NameStatus {
  if (name.length < MIN) return "too-short";
  if (name.length > MAX) return "too-long";
  if (!/^[A-Za-z0-9_]+$/.test(name)) return "invalid-chars";
  return "valid";
}

const CODES: [string, Exclude<NameStatus, "valid">][] = [
  ["display_name_too_short", "too-short"],
  ["display_name_too_long", "too-long"],
  ["display_name_invalid_chars", "invalid-chars"],
  ["display_name_reserved", "reserved"],
  ["display_name_taken", "taken"],
  ["profiles_display_name_uniq", "taken"], // a raw unique-index error is still "taken"
];

/** The form status for a database error message, or null when it isn't a name error. */
export function statusFromError(message: string | undefined): Exclude<NameStatus, "valid"> | null {
  if (!message) return null;
  return CODES.find(([code]) => message.includes(code))?.[1] ?? null;
}

const FIRST = ["Swish", "Clutch", "Hoop", "Buzzer", "Fast", "Hot", "Deep", "Lob", "Rim", "Court", "Glass", "Dime"];
const SECOND = ["Fan", "King", "Hawk", "Wolf", "Ghost", "Pilot", "Drift", "Rocket", "Sniper", "Prophet"];

/** A friendly random name that always passes `checkName`, e.g. "SwishFan482". */
export function suggestName(random: () => number = Math.random): string {
  const pick = <T,>(xs: T[]) => xs[Math.floor(random() * xs.length)];
  return `${pick(FIRST)}${pick(SECOND)}${100 + Math.floor(random() * 900)}`;
}
