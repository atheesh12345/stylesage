export function Placeholder({ title, milestone, text }: { title: string; milestone: number; text: string }) {
  return (
    <section>
      <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
      <div className="card mt-4 p-6 text-muted">
        <p className="text-xs font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-400">Milestone {milestone}</p>
        <p className="mt-2">{text}</p>
      </div>
    </section>
  );
}
