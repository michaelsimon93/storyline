import { describe, expect, it } from "vitest";
import { checkName, statusFromError, suggestName } from "@/lib/display-name";

describe("display-name", () => {
  it.each([
    ["abc", "too-short"],
    ["a".repeat(21), "too-long"],
    ["sam!!", "invalid-chars"],
    ["Sam Adams", "invalid-chars"],
    ["Sam_2", "valid"],
  ])("checkName(%j) is %s", (name, status) => expect(checkName(name)).toBe(status));

  it.each([
    ["display_name_too_short", "too-short"],
    ["display_name_too_long", "too-long"],
    ["display_name_invalid_chars", "invalid-chars"],
    ["display_name_reserved", "reserved"],
    ["display_name_taken", "taken"],
    ['duplicate key value violates unique constraint "profiles_display_name_uniq"', "taken"],
  ])("maps %s to %s", (message, status) => expect(statusFromError(message)).toBe(status));

  it("does not treat other errors as name errors", () => {
    expect(statusFromError("profile_exists")).toBeNull();
    expect(statusFromError("not_authenticated")).toBeNull();
    expect(statusFromError(undefined)).toBeNull();
  });

  it("every suggestion passes the name rules", () => {
    for (let i = 0; i < 500; i++) expect(checkName(suggestName())).toBe("valid");
    expect(checkName(suggestName(() => 0.999999))).toBe("valid"); // largest words and number
  });
});
