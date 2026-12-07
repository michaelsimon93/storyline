import { cn } from "@/lib/utils";

// Why: the name sits on its own line above the balance pill and opens the edit-name sheet (design.md §6). It is plain muted
// text, not a pill, so its width follows the name. The vertical padding with an equal negative margin grows the tap area to
// 44px (§7) without pushing the header taller. Long names truncate only when the row has no room left.
export function NameButton({ name, onClick, className }: { name: string; onClick?: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`${name}. Edit name`}
      className={cn("-my-2 max-w-full truncate py-2 text-[11px] leading-tight font-semibold text-text-muted hover:text-text", className)}
    >
      {name}
    </button>
  );
}
