"use client";

import { Button } from "@/components/ui";
import { IconDownload } from "@/components/icons";
import { usePopover } from "@/components/usePopover";

/** "Export CSV": the current view, everyone, or the invitation letters. */
export default function ExportMenu({ disabled, options }: { disabled: boolean; options: { label: string; count: number; run: () => void }[] }) {
  const { open, setOpen, wrap, trigger } = usePopover();

  return (
    <div ref={wrap} className="relative">
      <Button ref={trigger} variant="outline" onClick={() => setOpen((o) => !o)} disabled={disabled} aria-expanded={open} aria-controls="export-menu">
        <IconDownload /> Export CSV
      </Button>
      {open && (
        <div
          id="export-menu"
          className="absolute right-0 z-20 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-lg border border-line bg-surface p-1.5 transition-[opacity,translate] duration-200 starting:-translate-y-1 starting:opacity-0"
        >
          {options.map((o, i) => (
            <button
              key={o.label}
              type="button"
              data-autofocus={i === 0 || undefined}
              onClick={() => {
                o.run();
                setOpen(false);
                trigger.current?.focus();
              }}
              className="flex min-h-11 w-full items-center justify-between rounded-md px-3 text-left text-sm text-ink transition-colors duration-150 hover:bg-subtle active:bg-line"
            >
              {o.label} <span className="text-ink-3">{o.count}</span>
            </button>
          ))}
          <p className="px-3 pb-1 pt-1.5 text-xs text-ink-3">All details. Opens in Excel or Google Sheets.</p>
        </div>
      )}
    </div>
  );
}
