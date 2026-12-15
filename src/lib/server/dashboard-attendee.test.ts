import { expect, it, vi } from "vitest";
import type { Attendee } from "@/lib/types";
vi.mock("server-only", () => ({}));
import { dashboardAttendee } from "./dashboard-attendee";

const attendee = { id: "a1", full_name: "Ada", unique_code: "entry-code", stripe_session_id: "cs_1", raw_payload: { form: "x" } } as unknown as Attendee;

it("never sends the entry QR code to the dashboard", () => {
  for (const role of ["admin", "super_admin"] as const) {
    const shown = JSON.stringify(dashboardAttendee(attendee, role));
    expect(shown).not.toContain("entry-code");
    expect(shown).not.toContain("raw_payload");
    expect(shown).toContain("Ada");
  }
  // The checkout id opens the ticket, so only super admins get it.
  expect(dashboardAttendee(attendee, "admin").stripe_session_id).toBeNull();
  expect(dashboardAttendee(attendee, "super_admin").stripe_session_id).toBe("cs_1");
  expect(attendee.unique_code).toBe("entry-code"); // the original is untouched
});
