"use client";

import { useEffect, useMemo, useState } from "react";
import { useAdmin } from "@/components/admin/AdminContext";
import { Kpi } from "@/components/admin/Stats";
import AttendeeDrawer from "@/components/AttendeeDrawer";
import DeleteDialog from "@/components/admin/DeleteDialog";
import InvitationLetterDialog from "@/components/admin/InvitationLetterDialog";
import PaymentReminderDialog, { type ReminderResult } from "@/components/admin/PaymentReminderDialog";
import DashboardSkeleton from "@/components/admin/registrations/DashboardSkeleton";
import ExportMenu from "@/components/admin/registrations/ExportMenu";
import FilterBar from "@/components/admin/registrations/FilterBar";
import RegistrationRows from "@/components/admin/registrations/RegistrationRows";
import { filterRegistrations, isFiltered, NO_FILTERS, registrationStats, type Filters, type Sort } from "@/components/admin/registrations/registration-list";
import { useRegistrations } from "@/components/admin/registrations/useRegistrations";
import WalkInForm from "@/components/admin/registrations/WalkInForm";
import { usePopup } from "@/components/Popup";
import { AdminPage, Alert, Button, Card, cx, EmptyState, ErrorState, PageHeader } from "@/components/ui";
import { IconRefresh } from "@/components/icons";
import { buildAttendeeCsv, money, relativeTime } from "@/lib/admin-format";
import { EVENT_INFO } from "@/lib/event-info";
import { roleLabel } from "@/lib/role-style";
import { ATTENDEE_ROLES, type Attendee } from "@/lib/types";

// /admin: everyone who registered. The list, filters and forms are in
// components/admin/registrations; this page holds what's open and the actions.

const POLL_INTERVAL_MS = 20_000;
const PAGE_SIZE = 25;

export default function AdminDashboard() {
  const { apiCall, requestedAttendee, setRequestedAttendee, me } = useAdmin();
  // Other admins see the list and can export it. Every action on it is for
  // super admins only (the server refuses the rest too).
  const isSuper = me?.role === "super_admin";
  const { attendees, tickets, ticketName, loadError, refreshing, lastUpdated, loadAttendees, replaceAttendees, removeAttendee } = useRegistrations(POLL_INTERVAL_MS);

  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [sort, setSort] = useState<Sort>("newest");
  const [page, setPage] = useState(0);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Attendee | null>(null);
  const [letterFor, setLetterFor] = useState<Attendee | null>(null);
  const [rowBusy, setRowBusy] = useState<Record<string, boolean>>({});
  const [rowMessage, setRowMessage] = useState<Record<string, string>>({});
  // Payment reminder: one person (from their details) or everyone awaiting payment.
  const [reminderFor, setReminderFor] = useState<Attendee[] | null>(null);
  const { notify, popup } = usePopup();

  const [walkInOpen, setWalkInOpen] = useState(false);
  // Opened from a notification: show that person's details once the list is here.
  useEffect(() => {
    if (!requestedAttendee || !attendees) return;
    if (attendees.some((a) => a.id === requestedAttendee)) setSelectedId(requestedAttendee);
    setRequestedAttendee(null);
  }, [requestedAttendee, attendees, setRequestedAttendee]);

  // ---------- stats ----------

  const stats = useMemo(() => registrationStats(attendees ?? []), [attendees]);

  // ---------- filtering ----------

  const roles = useMemo(
    () => Array.from(new Set([...(attendees ?? []).map((a) => a.role), ...ATTENDEE_ROLES])).sort(),
    [attendees]
  );
  const ticketIds = useMemo(
    () => Array.from(new Set([...tickets.map((t) => t.id), ...(attendees ?? []).map((a) => a.ticket_type).filter(Boolean)])) as string[],
    [tickets, attendees]
  );

  const filtered = useMemo(() => filterRegistrations(attendees ?? [], filters, sort), [attendees, filters, sort]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount - 1);
  const pageRows = filtered.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE);
  const activeFilters = isFiltered(filters);

  function setFilter<K extends keyof Filters>(key: K, value: Filters[K]) {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(0);
  }
  function clearFilters() {
    setFilters(NO_FILTERS);
    setPage(0);
  }

  // ---------- actions ----------

  async function withRow(id: string, action: () => Promise<string | void>) {
    setRowBusy((s) => ({ ...s, [id]: true }));
    setRowMessage((s) => ({ ...s, [id]: "" }));
    try {
      const msg = await action();
      if (msg) setRowMessage((s) => ({ ...s, [id]: msg }));
    } catch (err) {
      setRowMessage((s) => ({ ...s, [id]: err instanceof Error ? err.message : "Something went wrong" }));
    } finally {
      setRowBusy((s) => ({ ...s, [id]: false }));
    }
  }

  const handleResend = (id: string) =>
    withRow(id, async () => {
      await apiCall("/api/admin/resend-qr", { method: "POST", body: JSON.stringify({ id }) });
      loadAttendees();
      return "QR email sent.";
    });

  const handleResendReceipt = (id: string) =>
    withRow(id, async () => {
      await apiCall("/api/admin/receipt", { method: "POST", body: JSON.stringify({ id }) });
      return "Receipt email sent.";
    });

  const handleToggleCheckIn = (id: string, checkedIn: boolean) =>
    withRow(id, async () => {
      const { attendee } = await apiCall("/api/admin/toggle-checkin", {
        method: "POST",
        body: JSON.stringify({ id, checkedIn }),
      });
      replaceAttendees([attendee as Attendee]);
      return checkedIn ? "Checked in." : "Check-in undone.";
    });

  const handleChangeRole = (before: Attendee, role: string, notify: boolean) =>
    withRow(before.id, async () => {
      const { attendee, changed, emailed } = (await apiCall("/api/admin/attendees", {
        method: "PATCH",
        body: JSON.stringify({ id: before.id, role, notify }),
      })) as { attendee: Attendee; changed: boolean; emailed: boolean };
      replaceAttendees([attendee]);
      const label = roleLabel(attendee.role);
      if (!changed) return `Already ${label}.`;
      const reprint = before.badge_print_count > 0 ? " Their badge was printed before: reprint it." : "";
      const done = role === "vip" ? "Now a VIP." : `Category changed to ${label}.`;
      if (emailed) return `${done} We emailed ${attendee.email}.${reprint}`;
      if (notify) return `${done} The email didn't send: "Resend QR email" sends their confirmation, which shows ${label}.${reprint}`;
      return `${done} No email sent.${reprint}`;
    });

  async function handleDelete(a: Attendee) {
    setRowBusy((s) => ({ ...s, [a.id]: true }));
    try {
      await apiCall(`/api/admin/attendees?id=${encodeURIComponent(a.id)}`, { method: "DELETE" });
      setSelectedId(null);
      removeAttendee(a.id);
    } finally {
      setRowBusy((s) => ({ ...s, [a.id]: false }));
    }
  }

  function handleViewPassport(id: string) {
    // Open the tab first (inside the click) so pop-up blockers allow it.
    const tab = window.open("", "_blank");
    withRow(id, async () => {
      try {
        const { url } = (await apiCall("/api/admin/passport", { method: "POST", body: JSON.stringify({ id }) })) as { url: string };
        if (tab) tab.location.href = url;
        else window.location.href = url;
      } catch (err) {
        tab?.close();
        throw err;
      }
    });
  }

  // After payment reminders go out: mark them on the list and say how it went.
  function handleRemindersSent(results: ReminderResult[], recorded: boolean) {
    replaceAttendees(results.flatMap((r) => (r.status === "sent" && r.attendee ? [r.attendee] : [])));
    const name = (id: string) => attendees?.find((x) => x.id === id)?.full_name ?? "Someone";
    const sent = results.filter((r) => r.status === "sent");
    const notSent = results.filter((r): r is Extract<ReminderResult, { error: string }> => r.status !== "sent");
    void notify({
      title: !sent.length
        ? "No reminder was sent"
        : results.length === 1
          ? `Reminder sent to ${name(sent[0].id)}`
          : `${sent.length} ${sent.length === 1 ? "reminder" : "reminders"} sent`,
      tone: sent.length ? "default" : "danger",
      body: (
        <>
          {notSent.length > 0 && (
            <ul className="list-disc space-y-1 pl-5">
              {notSent.map((r) => (
                <li key={r.id}>
                  <strong className="text-ink">{name(r.id)}</strong>: {r.error}
                </li>
              ))}
            </ul>
          )}
          {sent.length > 0 && !recorded && (
            <p>The list can&apos;t show who was reminded until the payment reminders SQL has been run in Supabase.</p>
          )}
        </>
      ),
    });
    if (notSent.some((r) => r.status === "paid")) loadAttendees();
  }

  function exportCsv(list: Attendee[], label: string) {
    const blob = buildAttendeeCsv(list, ticketName);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nsac-2027-registrations-${label}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    // Personal data leaving the site: noted in the activity log (best effort).
    const what = label === "all" ? "everyone" : label === "filtered" ? "a filtered view" : label.replace(/-/g, " ");
    apiCall("/api/admin/activity-log", { method: "POST", body: JSON.stringify({ kind: "export", what, count: list.length }) }).catch(() => {});
  }

  const selected = attendees?.find((a) => a.id === selectedId) ?? null;
  const checkInRate = stats.total ? Math.round((stats.checkedIn / stats.total) * 100) : 0;
  const loading = attendees === null && !loadError;

  return (
    <AdminPage width="max-w-7xl">
      <PageHeader
        eyebrow="Dashboard"
        title="Registrations"
        description={`${EVENT_INFO.name.en} · ${EVENT_INFO.date.en} · ${EVENT_INFO.place.en}`}
        actions={
          <>
            <Button
              variant="outline"
              size="md"
              onClick={loadAttendees}
              disabled={refreshing}
              aria-label="Refresh registrations"
              title="Refresh"
              className="px-3"
            >
              <IconRefresh className={cx("h-4 w-4", refreshing && "animate-spin")} />
            </Button>
            <ExportMenu
              disabled={!attendees?.length}
              options={[
                { label: "Current view", count: filtered.length, run: () => exportCsv(filtered, activeFilters ? "filtered" : "all") },
                { label: "Everyone", count: attendees?.length ?? 0, run: () => exportCsv(attendees ?? [], "all") },
                { label: "Invitation letters", count: stats.letters, run: () => exportCsv((attendees ?? []).filter((a) => a.needs_invitation_letter), "invitation-letters") },
              ]}
            />
            {isSuper && stats.pending > 0 && (
              <Button variant="outline" onClick={() => setReminderFor((attendees ?? []).filter((a) => a.payment_status === "pending"))}>
                Remind unpaid ({stats.pending})
              </Button>
            )}
            {isSuper && (
              <Button
                variant="primary"
                onClick={() => setWalkInOpen((o) => !o)}
                aria-expanded={walkInOpen}
                aria-controls="walkin-panel"
              >
                {walkInOpen ? "Close walk-in form" : "Add walk-in"}
              </Button>
            )}
          </>
        }
      />

      {loadError && attendees !== null && (
        <Alert tone="error" title="Couldn't refresh" action={<Button size="sm" variant="outline" onClick={loadAttendees}>Try again</Button>}>
          {loadError} Showing the list from {lastUpdated ? relativeTime(lastUpdated.toISOString()) : "earlier"}.
        </Alert>
      )}

      {walkInOpen && <WalkInForm onRegistered={loadAttendees} />}

      {loading ? (
        <DashboardSkeleton />
      ) : attendees === null ? (
        <ErrorState title="Couldn't load registrations" message={loadError} onRetry={loadAttendees} />
      ) : (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
            <Kpi label="Registrations" value={stats.total} sub={stats.newToday ? `+${stats.newToday} in the last 24 h` : "None new in 24 h"} />
            <Kpi label="Paid" value={stats.paid} sub={stats.total ? `${Math.round((stats.paid / stats.total) * 100)}% of all` : "No registrations yet"} />
            <Kpi label="Revenue" value={money(stats.revenueCents, stats.currency) || "€0"} sub="From paid tickets" />
            <Kpi
              label="Awaiting payment"
              value={stats.pending}
              sub={stats.pending ? "Show them" : "Started, not paid"}
              alert={stats.pending > 0}
              onClick={stats.pending ? () => setFilter("payment", "pending") : undefined}
            />
            <Kpi label="Checked in" value={stats.checkedIn} sub={`${checkInRate}% of registrations`} />
            <Kpi
              label="Invitation letters"
              value={stats.letters}
              sub={stats.lettersNoPassport ? `${stats.lettersNoPassport} without passport` : "All have passports"}
              onClick={stats.letters ? () => setFilter("letter", true) : undefined}
            />
          </div>

          {/* Filters + list. Columns follow the card's own width (container
              queries), since the sidebar takes part of the screen. */}
          <Card className="@container overflow-hidden">
            <FilterBar
              filters={filters}
              sort={sort}
              stats={stats}
              roles={roles}
              ticketIds={ticketIds}
              ticketName={ticketName}
              shown={filtered.length}
              lastUpdated={lastUpdated}
              onFilter={setFilter}
              onSort={setSort}
              onClear={clearFilters}
            />

            {filtered.length === 0 ? (
              activeFilters ? (
                <EmptyState
                  title="No one matches these filters"
                  body="Try a different search, or clear the filters to see everyone."
                  action={<Button variant="outline" onClick={clearFilters}>Clear filters</Button>}
                />
              ) : (
                <EmptyState
                  title="No registrations yet"
                  body={`People who register on the form show up here within a few seconds.${isSuper ? " You can also add someone at the desk." : ""}`}
                  action={isSuper ? <Button variant="outline" onClick={() => setWalkInOpen(true)}>Add walk-in</Button> : undefined}
                />
              )
            ) : (
              <RegistrationRows
                rows={pageRows}
                firstNumber={currentPage * PAGE_SIZE + 1}
                ticketName={ticketName}
                busy={rowBusy}
                messages={rowMessage}
                onDetails={setSelectedId}
                actions={
                  isSuper
                    ? { onToggleCheckIn: (a) => handleToggleCheckIn(a.id, !a.checked_in), onPassport: handleViewPassport, onLetter: setLetterFor }
                    : undefined
                }
              />
            )}

            {filtered.length > PAGE_SIZE && (
              <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-sm text-ink-3">
                <span>
                  {currentPage * PAGE_SIZE + 1} to {Math.min((currentPage + 1) * PAGE_SIZE, filtered.length)} of {filtered.length}
                </span>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>
                    Previous
                  </Button>
                  <Button variant="outline" size="sm" disabled={currentPage >= pageCount - 1} onClick={() => setPage(currentPage + 1)}>
                    Next
                  </Button>
                </div>
              </nav>
            )}
          </Card>
        </>
      )}

      {selected && (
        <AttendeeDrawer
          attendee={selected}
          ticketName={ticketName(selected.ticket_type)}
          busy={Boolean(rowBusy[selected.id])}
          message={rowMessage[selected.id] ?? ""}
          onClose={() => setSelectedId(null)}
          actions={
            isSuper
              ? {
                  onResend: () => handleResend(selected.id),
                  onResendReceipt: () => handleResendReceipt(selected.id),
                  onRemind: () => setReminderFor([selected]),
                  onToggleCheckIn: () => handleToggleCheckIn(selected.id, !selected.checked_in),
                  onChangeRole: (role, notify) => handleChangeRole(selected, role, notify),
                  onPassport: () => handleViewPassport(selected.id),
                  onDelete: () => setDeleteTarget(selected),
                  onLetter: () => setLetterFor(selected),
                }
              : null
          }
        />
      )}
      {letterFor && (
        <InvitationLetterDialog
          attendee={letterFor}
          onPassport={letterFor.passport_path ? () => handleViewPassport(letterFor.id) : undefined}
          onClose={() => setLetterFor(null)}
          onSent={(updated, message) => {
            if (updated) replaceAttendees([updated]);
            setRowMessage((s) => ({ ...s, [letterFor.id]: message }));
          }}
        />
      )}
      {deleteTarget && (
        <DeleteDialog title="Delete this registration?" confirmLabel="Delete registration" onConfirm={() => handleDelete(deleteTarget)} onClose={() => setDeleteTarget(null)}>
          <p><strong className="text-ink">{deleteTarget.full_name}</strong>&apos;s registration and passport file will be permanently deleted. Their ticket and QR code will stop working.</p>
          <p>This cannot be undone. Payments are not refunded; refunds must be handled in Stripe.</p>
        </DeleteDialog>
      )}
      {reminderFor && <PaymentReminderDialog people={reminderFor} onSent={handleRemindersSent} onClose={() => setReminderFor(null)} />}
      {popup}
    </AdminPage>
  );
}
