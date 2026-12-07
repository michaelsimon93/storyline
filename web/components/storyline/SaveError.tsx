// Why: one place for the "couldn't save" wording (design.md §5: plain and specific, §7: polite live region).
// "network" = the request failed or threw; "session" = the server says there is no signed-in user.
export type SaveFailure = "network" | "session";

const MESSAGE: Record<SaveFailure, string> = {
  network: "Couldn't save your name. Check your connection and try again.",
  session: "Couldn't save your name. Reload the page and try again.",
};

export function SaveError({ failure }: { failure: SaveFailure | null }) {
  if (!failure) return null;
  return (
    <p role="status" className="text-[13px] text-error">
      {MESSAGE[failure]}
    </p>
  );
}
