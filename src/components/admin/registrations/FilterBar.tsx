"use client";

import { Button, cx, inputClass } from "@/components/ui";
import { IconSearch } from "@/components/icons";
import { isFiltered, type Filters, type RegistrationStats, type Sort } from "@/components/admin/registrations/registration-list";
import { relativeTime } from "@/lib/admin-format";
import { roleLabel } from "@/lib/role-style";

/** Search, sort and filters above the list, and how many people match. */
export default function FilterBar({
  filters,
  sort,
  stats,
  roles,
  ticketIds,
  ticketName,
  shown,
  lastUpdated,
  onFilter,
  onSort,
  onClear,
}: {
  filters: Filters;
  sort: Sort;
  stats: RegistrationStats;
  roles: string[];
  ticketIds: string[];
  ticketName: (id: string | null) => string;
  /** How many people match. */
  shown: number;
  lastUpdated: Date | null;
  onFilter: <K extends keyof Filters>(key: K, value: Filters[K]) => void;
  onSort: (sort: Sort) => void;
  onClear: () => void;
}) {
  return (
    <div className="space-y-3 border-b border-line p-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-0 flex-1 basis-60">
          <IconSearch className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
          <label htmlFor="search" className="sr-only">Search registrations</label>
          <input
            id="search"
            type="search"
            className={inputClass(false, "pl-10")}
            placeholder="Search name, email, organisation, phone, number"
            value={filters.search}
            onChange={(e) => onFilter("search", e.target.value)}
          />
        </div>
        <FilterSelect label="Sort" value={sort} onChange={(v) => onSort(v as Sort)} active={false} options={[["newest", "Newest first"], ["oldest", "Oldest first"], ["number", "By number"], ["name", "Name A to Z"]]} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <FilterSelect label="Payment" value={filters.payment} onChange={(v) => onFilter("payment", v as Filters["payment"])} options={[["all", "All payments"], ["paid", `Paid (${stats.paid})`], ["walk_in", `Walk-in (${stats.walkIns})`], ["pending", `Awaiting payment (${stats.pending})`], ...(stats.reversed || filters.payment === "reversed" ? [["reversed", `Refunded or disputed (${stats.reversed})`] as [string, string]] : [])]} />
        <FilterSelect label="Ticket" value={filters.ticket} onChange={(v) => onFilter("ticket", v)} options={[["all", "All tickets"], ...ticketIds.map((id) => [id, `${ticketName(id)} (${stats.perTicket[id] ?? 0})`] as [string, string])]} />
        <FilterSelect label="Role" value={filters.role} onChange={(v) => onFilter("role", v)} options={[["all", "All roles"], ...roles.map((r) => [r, roleLabel(r)] as [string, string])]} />
        <FilterSelect label="Check-in" value={filters.checkin} onChange={(v) => onFilter("checkin", v as Filters["checkin"])} options={[["all", "Any check-in"], ["in", "Checked in"], ["out", "Not checked in"]]} />
        <button
          type="button"
          onClick={() => onFilter("letter", !filters.letter)}
          aria-pressed={filters.letter}
          className={cx(
            "min-h-11 rounded-md border px-3.5 text-sm transition-colors duration-150",
            filters.letter ? "border-blue bg-subtle font-semibold text-blue" : "border-line-strong bg-surface text-ink-2 hover:bg-subtle active:bg-line"
          )}
        >
          Needs invitation letter
        </button>
        {isFiltered(filters) && (
          <Button variant="ghost" size="sm" onClick={onClear}>
            Clear filters
          </Button>
        )}
        <p className="ml-auto text-sm text-ink-3" aria-live="polite">
          {shown} {shown === 1 ? "person" : "people"}
          {lastUpdated && <span className="hidden sm:inline"> · updated {relativeTime(lastUpdated.toISOString())}</span>}
        </p>
      </div>
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
  active = value !== "all",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: [string, string][];
  active?: boolean;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cx(
        "min-h-11 max-w-full rounded-md border bg-surface pl-3 pr-9 text-sm transition-[border-color,box-shadow,outline-color] duration-150 hover:border-ink-3 focus:border-blue focus:outline-none focus:ring-1 focus:ring-inset focus:ring-blue",
        active ? "border-blue font-semibold text-blue" : "border-line-strong text-ink-2"
      )}
    >
      {options.map(([v, l]) => (
        <option key={v} value={v}>{l}</option>
      ))}
    </select>
  );
}
