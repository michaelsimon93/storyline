import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NameField, type NameStatus } from "@/components/storyline/NameField";

describe("NameField", () => {
  it.each<[Exclude<NameStatus, "valid">, string]>([
    ["too-short", "Use at least 4 characters."],
    ["too-long", "Use 20 characters or fewer."],
    ["invalid-chars", "Use letters, numbers and underscores only."],
    ["taken", "That name is taken."],
    ["reserved", "That name isn't available."],
  ])("%s has its own message, announced politely, and marks the input invalid", (status, message) => {
    render(<NameField value="x" status={status} />);
    expect(screen.getByText(message)).toHaveAttribute("aria-live", "polite");
    expect(screen.getByLabelText("Display name")).toBeInvalid();
    expect(screen.getByLabelText("Display name")).toHaveAccessibleDescription(message);
  });

  it("valid: no error, input not invalid", () => {
    render(<NameField value="hoop_dreams" status="valid" />);
    expect(screen.getByLabelText("Display name")).toBeValid();
  });

  it("has a labelled shuffle button when the caller offers suggestions, and none otherwise", () => {
    const { rerender } = render(<NameField value="x" status="valid" onShuffle={() => {}} />);
    expect(screen.getByRole("button", { name: "Suggest another name" })).toBeInTheDocument();
    rerender(<NameField value="x" status="valid" />);
    expect(screen.queryByRole("button", { name: "Suggest another name" })).not.toBeInTheDocument();
  });
});
