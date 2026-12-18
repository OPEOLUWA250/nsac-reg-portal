import { IconCheck } from "@/components/icons";
import { cx } from "@/components/ui";

/** "Step 2 of 3", with the finished steps as links back. */
export default function StepProgress({
  labels,
  current,
  stepOf,
  onJump,
}: {
  labels: readonly string[];
  current: number;
  stepOf: (n: number, total: number) => string;
  onJump: (step: number) => void;
}) {
  return (
    <nav aria-label={stepOf(current + 1, labels.length)} className="space-y-3">
      <div className="flex items-center justify-between gap-4 text-sm">
        <span className="text-xs font-semibold uppercase tracking-wider text-gold-ink">{stepOf(current + 1, labels.length)}</span>
        <span className="font-semibold text-ink sm:hidden">{labels[current]}</span>
      </div>
      <ol className="grid gap-2" style={{ gridTemplateColumns: `repeat(${labels.length}, minmax(0, 1fr))` }}>
        {labels.map((label, i) => {
          const done = i < current;
          const active = i === current;
          return (
            <li key={label}>
              <button
                type="button"
                onClick={() => done && onJump(i)}
                disabled={!done}
                aria-current={active ? "step" : undefined}
                aria-label={label}
                className="group block w-full rounded-sm py-1 text-left disabled:cursor-default"
              >
                <span
                  className={cx(
                    "block h-1.5 rounded-sm transition-colors duration-150",
                    done ? "bg-gold group-hover:bg-gold-hover" : active ? "bg-blue" : "bg-line"
                  )}
                />
                <span
                  className={cx(
                    "mt-2 hidden items-center gap-2 text-sm font-semibold sm:flex",
                    active ? "text-ink" : done ? "text-ink-2 group-hover:text-ink group-hover:underline" : "text-ink-3"
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cx(
                      "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs",
                      done ? "bg-gold text-blue" : active ? "bg-blue text-white" : "border border-line-strong text-ink-3"
                    )}
                  >
                    {done ? <IconCheck className="h-3 w-3" /> : i + 1}
                  </span>
                  {label}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
