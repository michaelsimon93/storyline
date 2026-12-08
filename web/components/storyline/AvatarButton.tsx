import { cn } from "@/lib/utils";

/** The first two characters of the name, uppercased ("GlassRockets" → "GL"). Names are 4-20 letters, digits or underscores. */
export function initials(name: string): string {
  return name.replace(/_/g, "").slice(0, 2).toUpperCase() || "?";
}

// Why: the name no longer sits in the header, so a long one can't crowd the title or the balance. An avatar says "this is you"
// and opens the profile sheet (design.md §6). A 48px glass ring (the same surface as the balance pill) holds a neutral disc with the
// initials (gold is reserved for rewards, design.md §2), so the tap area clears 44px (§7). The full name stays in the accessible label and in the sheet.
export function AvatarButton({ name, onClick, className }: { name: string; onClick?: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${name}. Your profile`}
      className={cn(
        "inline-flex size-12 shrink-0 items-center justify-center rounded-full border border-border bg-surface-2 hover:bg-surface-raised",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="flex size-9 items-center justify-center rounded-full bg-surface-raised font-semibold text-[15px] leading-none text-text"
      >
        {initials(name)}
      </span>
    </button>
  );
}
