"use client";

import { useCallback, useEffect, useState } from "react";
import { useAdmin } from "@/components/admin/AdminContext";
import type { Ticket } from "@/lib/tickets";
import type { Attendee } from "@/lib/types";

/**
 * Every registration, kept up to date while the page is on screen, with the
 * names of their tickets. Used by the dashboard and Analytics.
 */
export function useRegistrations(pollMs: number) {
  const { apiCall } = useAdmin();
  const [attendees, setAttendees] = useState<Attendee[] | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loadError, setLoadError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  const loadAttendees = useCallback(async () => {
    setRefreshing(true);
    try {
      const { attendees } = await apiCall("/api/admin/attendees");
      setAttendees(attendees as Attendee[]);
      setLoadError("");
      setLastUpdated(new Date());
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : "Couldn't load registrations.");
    } finally {
      setRefreshing(false);
    }
  }, [apiCall]);

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      if (!cancelled) loadAttendees();
    };
    const first = setTimeout(load, 0);
    // Only while the tab is on screen (a hidden tab costs the server nothing), and at once on return.
    const interval = setInterval(() => document.visibilityState === "visible" && load(), pollMs);
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    // Ticket names for labels (managed on the Tickets & prices page).
    apiCall("/api/admin/tickets").then(
      (json) => !cancelled && setTickets(json.tickets as Ticket[]),
      () => {}
    );
    return () => {
      cancelled = true;
      clearTimeout(first);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [apiCall, loadAttendees, pollMs]);

  const ticketName = useCallback(
    (id: string | null) => {
      if (!id) return "";
      return tickets.find((t) => t.id === id)?.name.en ?? id.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    },
    [tickets]
  );

  /** Puts changed registrations back in the list without loading it all again. */
  const replaceAttendees = useCallback((changed: Attendee[]) => {
    const byId = new Map(changed.map((a) => [a.id, a]));
    setAttendees((prev) => prev && prev.map((a) => byId.get(a.id) ?? a));
  }, []);
  const removeAttendee = useCallback((id: string) => setAttendees((prev) => prev && prev.filter((a) => a.id !== id)), []);

  return { attendees, tickets, ticketName, loadError, refreshing, lastUpdated, loadAttendees, replaceAttendees, removeAttendee };
}
