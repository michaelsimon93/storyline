import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

// Why: each name failure has its own plain, specific message (design.md §5). `status` comes from the caller,
// because "taken" and "reserved" are only known to the server; the length and character rules are shown here
// but checked where the name is saved. The message sits in a polite live region, and the input is marked
// invalid for screen readers (§7). The shuffle button shows only when the caller passes onShuffle: the welcome
// screen does, the edit-name sheet doesn't (someone renaming already has a name in mind; Michael, STO-184). Reserved says "isn't available" so it doesn't reveal the reserved list.
// A valid name shows the rules as a muted hint, never "Available": only the save knows if a name is taken or
// reserved, so the field can't promise it (STO-182).
export type NameStatus = "valid" | "too-short" | "too-long" | "invalid-chars" | "taken" | "reserved";

const HINT = "4–20 letters, numbers or underscores";

const MESSAGE: Record<Exclude<NameStatus, "valid">, string> = {
  "too-short": "Use at least 4 characters.",
  "too-long": "Use 20 characters or fewer.",
  "invalid-chars": "Use letters, numbers and underscores only.",
  taken: "That name is taken.",
  reserved: "That name isn't available.",
};

export function NameField({
  id = "display-name",
  value,
  onChange,
  status,
  onShuffle,
  className,
}: {
  id?: string;
  value: string;
  onChange?: (value: string) => void;
  status: NameStatus;
  onShuffle?: () => void;
  className?: string;
}) {
  const invalid = status !== "valid";
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Label htmlFor={id}>Display name</Label>
      <div className="flex gap-2">
        <Input
          id={id}
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          aria-invalid={invalid}
          aria-describedby={`${id}-msg`}
          autoComplete="off"
          spellCheck={false}
          className="h-13 py-0 font-semibold"
        />
        {onShuffle && (
          <Button type="button" variant="secondary" size="icon" shape="control" className="size-13" aria-label="Suggest another name" onClick={onShuffle}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 5h3c4 0 4 8 8 8h3M2 13h3c1.2 0 2-.6 2.7-1.4M16 5h-3c-1.2 0-2 .6-2.7 1.4M14 3l2 2-2 2M14 11l2 2-2 2" />
            </svg>
          </Button>
        )}
      </div>
      <p id={`${id}-msg`} aria-live="polite" className={cn("min-h-5 text-[13px]", invalid ? "text-error" : "text-text-muted")}>
        {invalid ? MESSAGE[status] : HINT}
      </p>
    </div>
  );
}
