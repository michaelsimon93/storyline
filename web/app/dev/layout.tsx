// Why: the dev catalog sits outside the (app) group, so it has no user, header or tab bar, but keeps the same page frame.
export default function DevLayout({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto max-w-md px-4 pt-[env(safe-area-inset-top)] pb-24">{children}</main>;
}
