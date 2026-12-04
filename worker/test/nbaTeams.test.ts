import { test } from "node:test";
import assert from "node:assert/strict";
import { NBA_TEAMS, teamColors } from "../src/domain/nbaTeams.js";

test("every NBA team has a primary and secondary color as #RRGGBB (STO-148)", () => {
  assert.equal(NBA_TEAMS.length, 30);
  for (const t of NBA_TEAMS) {
    assert.match(t.primary, /^#[0-9A-F]{6}$/i, `${t.abbr} primary`);
    assert.match(t.secondary, /^#[0-9A-F]{6}$/i, `${t.abbr} secondary`);
  }
});

test("teamColors fails for a team that isn't in the table, so ingest can't write a team with no colors", () => {
  assert.throws(() => teamColors("XXX"), /Unknown team/);
  assert.deepEqual(teamColors("LAL"), { primary: "#552583", secondary: "#FDB927" });
});
