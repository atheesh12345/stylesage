export function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-bold tracking-tight ${className}`}>
      <img src="/favicon.svg" alt="" className="size-7" />
      <span>
        Style<span className="text-brand-600 dark:text-brand-400">Sage</span>
      </span>
    </span>
  );
}
