import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { EditNameSheet } from "@/components/storyline/EditNameSheet";
import { WelcomeScreen } from "@/components/storyline/WelcomeScreen";

describe("WelcomeScreen", () => {
  it("is pre-filled with the suggestion and submits it", async () => {
    const onSubmit = vi.fn().mockResolvedValue({ ok: true });
    render(<WelcomeScreen suggestion="SwishFan482" onSubmit={onSubmit} />);
    expect(screen.getByLabelText("Display name")).toHaveValue("SwishFan482");
    await userEvent.click(screen.getByRole("button", { name: "Play now" }));
    expect(onSubmit).toHaveBeenCalledWith("SwishFan482");
  });

  it("shuffle puts another valid name in the field", async () => {
    render(<WelcomeScreen suggestion="SwishFan482" onSubmit={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "Suggest another name" }));
    expect(screen.getByLabelText("Display name")).not.toHaveValue("");
    expect(screen.getByRole("button", { name: "Play now" })).toBeEnabled();
  });

  it("explains a short name as you type, and won't submit it", async () => {
    const onSubmit = vi.fn();
    render(<WelcomeScreen suggestion="SwishFan482" onSubmit={onSubmit} />);
    await userEvent.clear(screen.getByLabelText("Display name"));
    await userEvent.type(screen.getByLabelText("Display name"), "ab");
    expect(screen.getByText("Use at least 4 characters.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Play now" })).toBeDisabled();
  });

  it("shows 'taken' from the server, and clears it when the name is edited", async () => {
    const onSubmit = vi.fn().mockResolvedValue({ ok: false, status: "taken" });
    render(<WelcomeScreen suggestion="SwishFan482" onSubmit={onSubmit} />);
    await userEvent.click(screen.getByRole("button", { name: "Play now" }));
    expect(await screen.findByText("That name is taken.")).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Display name"), "x");
    expect(screen.queryByText("That name is taken.")).not.toBeInTheDocument();
  });

  it("doesn't call a reserved name available, then says it isn't on Play now", async () => {
    render(<WelcomeScreen suggestion="simo" onSubmit={vi.fn().mockResolvedValue({ ok: false, status: "reserved" })} />);
    expect(screen.queryByText(/available/i)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Play now" }));
    expect(await screen.findByText("That name isn't available.")).toBeInTheDocument();
  });

  it("says what happened when saving fails for another reason", async () => {
    render(<WelcomeScreen suggestion="SwishFan482" onSubmit={vi.fn().mockRejectedValue(new Error("offline"))} />);
    await userEvent.click(screen.getByRole("button", { name: "Play now" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Check your connection");
  });

  it("tells an expired session to reload, not to check the connection", async () => {
    render(<WelcomeScreen suggestion="SwishFan482" onSubmit={vi.fn().mockResolvedValue({ ok: false, status: "session" })} />);
    await userEvent.click(screen.getByRole("button", { name: "Play now" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Reload the page");
  });

  it.each([
    ["a".repeat(21), "Use 20 characters or fewer."],
    ["sam!!", "Use letters, numbers and underscores only."],
  ])("explains %j as you type", async (value, message) => {
    render(<WelcomeScreen suggestion="SwishFan482" onSubmit={vi.fn()} />);
    await userEvent.clear(screen.getByLabelText("Display name"));
    await userEvent.type(screen.getByLabelText("Display name"), value);
    expect(screen.getByText(message)).toBeInTheDocument();
  });

  it("ignores a second tap while saving", async () => {
    let resolve!: (r: { ok: true }) => void;
    const onSubmit = vi.fn(() => new Promise<{ ok: true }>((r) => (resolve = r)));
    render(<WelcomeScreen suggestion="SwishFan482" onSubmit={onSubmit} />);
    const button = screen.getByRole("button", { name: "Play now" });
    await userEvent.click(button);
    await userEvent.click(button);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    resolve({ ok: true });
  });
});

describe("EditNameSheet", () => {
  it("saves a new name and closes", async () => {
    const onSubmit = vi.fn().mockResolvedValue({ ok: true });
    const onOpenChange = vi.fn();
    render(<EditNameSheet open onOpenChange={onOpenChange} currentName="Sam_2" balanceCents={10000} onSubmit={onSubmit} />);
    expect(screen.getByText(/Your picks and balance live in this browser\. Clearing it or switching phones starts you over\./)).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("Display name"));
    await userEvent.type(screen.getByLabelText("Display name"), "Sam_3");
    await userEvent.click(screen.getByRole("button", { name: "Save name" }));
    expect(onSubmit).toHaveBeenCalledWith("Sam_3");
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("stays open and shows 'isn't available' for a reserved name", async () => {
    const onOpenChange = vi.fn();
    render(<EditNameSheet open onOpenChange={onOpenChange} currentName="Sam_2" balanceCents={10000} onSubmit={vi.fn().mockResolvedValue({ ok: false, status: "reserved" })} />);
    await userEvent.type(screen.getByLabelText("Display name"), "x");
    await userEvent.click(screen.getByRole("button", { name: "Save name" }));
    expect(await screen.findByText("That name isn't available.")).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });

  it("keeps Save name off until the name actually changes", async () => {
    const onSubmit = vi.fn();
    render(<EditNameSheet open onOpenChange={vi.fn()} currentName="Sam_2" balanceCents={10000} onSubmit={onSubmit} />);
    const save = screen.getByRole("button", { name: "Save name" });
    expect(save).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Display name"), " ");
    expect(save).toBeDisabled(); // trailing space only: same name once trimmed
    await userEvent.type(screen.getByLabelText("Display name"), "{backspace}x");
    expect(save).toBeEnabled();
  });

  it("shows the balance and when the player started", () => {
    render(<EditNameSheet open onOpenChange={vi.fn()} currentName="Sam_2" balanceCents={8250} since="2026-11-15T03:30:00Z" onSubmit={vi.fn()} />);
    expect(screen.getByText("$82.50")).toBeInTheDocument();
    expect(screen.getByText("Nov 14")).toBeInTheDocument(); // 10:30 PM ET on Nov 14
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Suggest another name" })).not.toBeInTheDocument();
  });

  it("leaves out the Playing since tile when the start date is unknown", () => {
    render(<EditNameSheet open onOpenChange={vi.fn()} currentName="Sam_2" balanceCents={10000} onSubmit={vi.fn()} />);
    expect(screen.getByText("Balance")).toBeInTheDocument();
    expect(screen.queryByText("Playing since")).not.toBeInTheDocument();
  });
});
