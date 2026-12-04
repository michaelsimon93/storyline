// Copy is "[Feature] coming soon" (docs/design.md §5).
export function ComingSoon({ title }: { title: string }) {
  return (
    <section className="flex flex-col items-center gap-2 pt-24 text-center">
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="text-neutral-400">{title} coming soon</p>
    </section>
  );
}
