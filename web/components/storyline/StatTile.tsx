import { cn } from "@/lib/utils";

// Why: shared by My Picks, the profile sheet and the end card (design.md §3, §6). Direction is a word and a color together,
// never color alone, so the caller puts the word in the label or the value and picks the tone.
export function StatTile({
  label,
  value,
  tone = "default",
  className,
}: {
  label: string;
  value: string;
  tone?: "default" | "win" | "loss" | "void";
  className?: string;
}) {
  return (
    <div className={cn("flex flex-1 flex-col gap-1 rounded-tile border border-border-subtle bg-surface-2 px-4 py-3", className)}>
      <span className="text-[11px] font-semibold tracking-[0.1em] text-text-muted uppercase">{label}</span>
      <span
        className={cn(
          "font-display text-[28px] leading-none font-extrabold",
          tone === "win" ? "text-win" : tone === "loss" ? "text-loss" : tone === "void" ? "text-void" : "text-text",
        )}
      >
        {value}
      </span>
    </div>
  );
}
