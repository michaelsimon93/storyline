// Copy is "[Feature] coming soon" (docs/design.md §5). The screen title is in the header (STO-172), so this
// shows only the line.
export function ComingSoon({ title }: { title: string }) {
  return (
    <section className="flex flex-col items-center gap-2 pt-24 text-center">
      <p className="text-text-muted">{title} coming soon</p>
    </section>
  );
}
