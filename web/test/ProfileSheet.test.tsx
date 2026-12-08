import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ProfileSheet } from "@/components/storyline/ProfileSheet";

describe("ProfileSheet", () => {
  it("shows the name as read-only text, with no field, title, close or save (STO-207)", () => {
    render(<ProfileSheet open onOpenChange={vi.fn()} name="Sam_2" balanceCents={10000} />);
    expect(screen.getByRole("dialog", { name: "Sam_2" })).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button")).toBeNull(); // no close X, no Save name
    expect(screen.queryByText("Your name")).toBeNull();
    expect(screen.getByText(/Your picks and balance live in this browser\. Clearing it or switching phones starts you over\./)).toBeInTheDocument();
  });

  it("shows the balance, the record and when the player started", () => {
    render(<ProfileSheet open onOpenChange={vi.fn()} name="Sam_2" balanceCents={8250} since="2026-11-15T03:30:00Z" record={{ won: 7, lost: 4 }} />);
    expect(screen.getByText("$82.50")).toBeInTheDocument();
    expect(screen.getByText("7–4")).toBeInTheDocument();
    expect(screen.getByText("Nov 14")).toBeInTheDocument(); // 10:30 PM ET on Nov 14
  });

  it("keeps the tiles in order: Balance, Record, Playing since", () => {
    render(<ProfileSheet open onOpenChange={vi.fn()} name="Sam_2" balanceCents={10000} since="2026-11-15T03:30:00Z" record={{ won: 1, lost: 2 }} />);
    const labels = screen.getAllByText(/^(Balance|Record|Playing since)$/).map((el) => el.textContent);
    expect(labels).toEqual(["Balance", "Record", "Playing since"]);
  });

  it("shows a 0–0 record for a player with nothing settled yet", () => {
    render(<ProfileSheet open onOpenChange={vi.fn()} name="Sam_2" balanceCents={10000} record={{ won: 0, lost: 0 }} />);
    expect(screen.getByText("0–0")).toBeInTheDocument();
  });

  it("leaves out only the Record tile when the record couldn't be loaded", () => {
    render(<ProfileSheet open onOpenChange={vi.fn()} name="Sam_2" balanceCents={10000} since="2026-11-15T03:30:00Z" record={null} />);
    expect(screen.queryByText("Record")).not.toBeInTheDocument();
    expect(screen.getByText("Playing since")).toBeInTheDocument();
  });

  it("leaves out only the Playing since tile when the start date is unknown", () => {
    render(<ProfileSheet open onOpenChange={vi.fn()} name="Sam_2" balanceCents={10000} record={{ won: 3, lost: 1 }} />);
    expect(screen.queryByText("Playing since")).not.toBeInTheDocument();
    expect(screen.getByText("Record")).toBeInTheDocument();
    expect(screen.getByText("Balance")).toBeInTheDocument();
  });

  it("closes on Escape (tap outside and swipe down are vaul's own)", async () => {
    const onOpenChange = vi.fn();
    render(<ProfileSheet open onOpenChange={onOpenChange} name="Sam_2" balanceCents={10000} />);
    await userEvent.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
