"use client";

import { Avatar } from "@/components/AttendeeDrawer";
import { Button, cx, PaymentBadge, RolePill, StatusPill } from "@/components/ui";
import { LetterTag, PassportTag, ReminderTag } from "@/components/admin/registrations/tags";
import { money, relativeTime } from "@/lib/admin-format";
import { hasValidTicket, type Attendee } from "@/lib/types";

/** What super admins can do straight from a row. */
export interface RowActionHandlers {
  onToggleCheckIn: (a: Attendee) => void;
  onPassport: (id: string) => void;
  onLetter: (a: Attendee) => void;
}

/** One page of registrations: a stacked list on phones, a table on wider screens. */
export default function RegistrationRows({
  rows,
  firstNumber,
  ticketName,
  busy,
  messages,
  onDetails,
  actions,
}: {
  rows: Attendee[];
  /** The count shown next to the first row. */
  firstNumber: number;
  ticketName: (id: string | null) => string;
  busy: Record<string, boolean>;
  messages: Record<string, string>;
  onDetails: (id: string) => void;
  /** Missing for admins who can only look. */
  actions?: RowActionHandlers;
}) {
  const rowProps = (a: Attendee) => ({
    a,
    busy: !!busy[a.id],
    message: messages[a.id],
    // No valid ticket, no entry (the server refuses it too).
    onToggle: actions && (a.checked_in || hasValidTicket(a)) ? () => actions.onToggleCheckIn(a) : undefined,
    onDetails: () => onDetails(a.id),
  });

  return (
    <>
      {/* Phones: stacked list */}
      <ul className="divide-y divide-line md:hidden">
        {rows.map((a, i) => (
          <li key={a.id} className="space-y-3 p-4">
            <div className="flex items-center gap-3">
              <span className="min-w-6 text-right text-sm tabular-nums text-ink-3">{firstNumber + i}</span>
              <Avatar name={a.full_name} />
              <div className="min-w-0">
                <p className="truncate font-semibold text-ink">
                  {a.registration_number != null && <span className="mr-1.5 font-normal tabular-nums text-ink-3">#{a.registration_number}</span>}
                  {a.full_name}
                </p>
                <p className="truncate text-sm text-ink-3">{a.email}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <PaymentBadge status={a.payment_status} source={a.source} />
              <ReminderTag a={a} />
              <StatusPill checkedIn={a.checked_in} />
              {a.role !== "delegate" && <RolePill role={a.role} />}
              <PassportTag a={a} onOpen={actions && (() => actions.onPassport(a.id))} />
              <LetterTag a={a} onOpen={actions && (() => actions.onLetter(a))} />
            </div>
            <p className="text-sm text-ink-3">
              {[ticketName(a.ticket_type), money(a.amount_cents, a.currency), relativeTime(a.created_at)].filter(Boolean).join(" · ")}
            </p>
            <RowActions {...rowProps(a)} />
          </li>
        ))}
      </ul>

      {/* Wider screens: table */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm">
          <thead className="bg-subtle text-left text-xs font-semibold uppercase tracking-wider text-ink-3">
            <tr>
              <th scope="col" className="w-px whitespace-nowrap py-3 pl-4 pr-0 text-right">
                <span className="sr-only">Count</span>
              </th>
              <th scope="col" className="px-4 py-3">Attendee</th>
              <th scope="col" className="hidden px-4 py-3 @6xl:table-cell">Organisation</th>
              <th scope="col" className="px-4 py-3">Ticket and payment</th>
              <th scope="col" className="hidden px-4 py-3 @5xl:table-cell">Registered</th>
              <th scope="col" className="px-4 py-3">Check-in</th>
              <th scope="col" className="px-4 py-3 text-right">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a, i) => (
              <tr
                key={a.id}
                onClick={() => onDetails(a.id)}
                className="cursor-pointer border-t border-line align-middle transition-colors duration-150 hover:bg-canvas"
              >
                <td className="w-px whitespace-nowrap py-3 pl-4 pr-0 text-right tabular-nums text-ink-3">
                  {firstNumber + i}
                </td>
                <td className="px-4 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={a.full_name} />
                    <div className="min-w-0">
                      <div className="max-w-56 truncate font-semibold text-ink">
                        {a.registration_number != null && <span className="mr-1.5 font-normal tabular-nums text-ink-3">#{a.registration_number}</span>}
                        {a.full_name}
                      </div>
                      <div className="max-w-56 truncate text-ink-3">{a.email}</div>
                    </div>
                  </div>
                </td>
                <td className="hidden px-4 py-3 @6xl:table-cell">
                  <div className={cx("max-w-52 truncate", a.organization ? "text-ink" : "text-ink-3")}>{a.organization ?? "Not given"}</div>
                  <div className="max-w-52 truncate text-ink-3">{[a.job_title, a.organization_country].filter(Boolean).join(" · ")}</div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <PaymentBadge status={a.payment_status} source={a.source} />
                    <ReminderTag a={a} />
                    {a.role !== "delegate" && <RolePill role={a.role} />}
                    <PassportTag a={a} onOpen={actions && (() => actions.onPassport(a.id))} />
                    <LetterTag a={a} onOpen={actions && (() => actions.onLetter(a))} />
                  </div>
                  <div className="mt-1 text-ink-3">
                    {[ticketName(a.ticket_type), money(a.amount_cents, a.currency)].filter(Boolean).join(" · ") || "No ticket"}
                  </div>
                </td>
                <td className="hidden whitespace-nowrap px-4 py-3 text-ink-3 @5xl:table-cell" title={new Date(a.created_at).toLocaleString()}>
                  {relativeTime(a.created_at)}
                </td>
                <td className="px-4 py-3">
                  <StatusPill checkedIn={a.checked_in} />
                </td>
                <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                  <RowActions {...rowProps(a)} align="end" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function RowActions({
  a,
  busy,
  message,
  onToggle,
  onDetails,
  align = "start",
}: {
  a: Attendee;
  busy: boolean;
  message?: string;
  /** Checks them in or undoes it. Omitted for admins who can't. */
  onToggle?: () => void;
  onDetails: () => void;
  align?: "start" | "end";
}) {
  return (
    <div className={cx("space-y-1", align === "end" && "text-right")}>
      <div className={cx("flex gap-2 whitespace-nowrap", align === "end" && "justify-end")}>
        {onToggle && (
          <Button variant="outline" size="sm" loading={busy} onClick={onToggle} aria-label={`${a.checked_in ? "Undo check-in for" : "Check in"} ${a.full_name}`}>
            {a.checked_in ? "Undo check-in" : "Check in"}
          </Button>
        )}
        <Button variant="secondary" size="sm" onClick={onDetails} aria-label={`Details for ${a.full_name}`}>
          Details
        </Button>
      </div>
      {message && (
        <p role="status" className="text-xs text-ink-3">
          {message}
        </p>
      )}
    </div>
  );
}
