import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { COLUMNS } from "@/lib/load-deck";
import { MY_PICKS_COLUMNS } from "@/lib/load-my-picks";

// Why: the real proof that these columns exist and are readable is the SQL scenario, which runs against the
// migrated schema (STO-161: STO-16 shipped reading a dropped column because the web tests use made-up rows).
// This test keeps the two lists from drifting: every column the loader selects must be in that scenario's select.
const sql = readFileSync(resolve(process.cwd(), "../supabase/tests/scenario_01_core.sql"), "utf8");

describe("web loader columns match the SQL read-contract", () => {
  it.each([...Object.entries(COLUMNS).map(([t, l]) => [`deck ${t}`, t, l]), ...Object.entries(MY_PICKS_COLUMNS).map(([t, l]) => [`my picks ${t}`, t, l])])("%s", (_name, table, list) => {
    const m = sql.match(new RegExp(`from \\(select ([^)]*) from ${table}\\) x`));
    expect(m, `scenario_01_core.sql has no "web deck" select from ${table}`).not.toBeNull();
    const proven = new Set(m![1].split(",").map((c) => c.trim()));
    for (const col of list.split(",").map((c) => c.trim())) expect(proven, `${table}.${col}`).toContain(col);
  });
});
