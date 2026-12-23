import { beforeEach, describe, expect, it, vi } from "vitest";
import type Stripe from "stripe";
import { fakeTable, type Row } from "@/test-support/fake-table";

// Attempts to get a ticket without paying for it, against the real code that
// confirms payments and saves registrations. Only Stripe, email and the
// database are stand-ins.

const mocks = vi.hoisted(() => ({ rows: [] as Row[], refund: vi.fn(), email: vi.fn() }));
vi.mock("server-only", () => ({}));
// A regular function, not an arrow: the code calls `new Stripe(...)`, and Vitest 4 mocks follow JavaScript here.
vi.mock("stripe", () => ({ default: vi.fn(function () { return { refunds: { create: mocks.refund } }; }) }));
vi.mock("@/lib/supabase-admin", () => ({ supabaseAdmin: () => ({ from: () => fakeTable(mocks.rows, { unique: ["id", "email"] }) }) }));
vi.mock("@/lib/student-codes", () => ({ markStudentCodeUsed: vi.fn() }));
vi.mock("@/lib/email", () => ({ sendQrEmail: mocks.email, sendReceiptEmail: vi.fn(), sendCategoryChangeEmail: vi.fn(), sendAdminRegistrationEmail: vi.fn() }));
vi.mock("@/lib/ticket-image", () => ({ brandLogoPng: async () => null, renderTicketPng: async () => null }));
vi.mock("@/lib/settings-store", () => ({ getSettings: async () => ({ alertEmails: [] }) }));
vi.mock("@/lib/ticket-store", () => ({ listTickets: async () => [] }));
vi.mock("@/lib/server/passport-file", () => ({ getPassportFile: vi.fn() }));
vi.mock("@/lib/server/admin-emails", () => ({ currentAdminEmails: async () => new Set(), parseAdminEmails: () => [] }));
import { checkoutAttendeeId, fulfillCheckoutSession } from "./payments";
import { createAttendee } from "./attendee-service";
import { hasValidTicket, type Attendee } from "./types";

const REGISTERED = "2026-12-01T10:00:00.000Z";
const at = (iso: string) => Math.floor(new Date(iso).getTime() / 1000);
const checkout = (fields: object = {}) =>
  ({
    id: "cs_1", client_reference_id: "a1", metadata: { attendee_id: "a1", ticket_type: "standard" },
    payment_status: "paid", amount_total: 50000, currency: "eur", payment_intent: "pi_1", livemode: true,
    created: at(REGISTERED) + 5, ...fields,
  }) as unknown as Stripe.Checkout.Session;
const ada = () => mocks.rows.find((r) => r.id === "a1") as unknown as Attendee;

beforeEach(() => {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_x");
  vi.stubEnv("PUBLIC_BASE_URL", "https://example.com");
  mocks.rows.length = 0;
  mocks.rows.push({ id: "a1", full_name: "Ada Example", email: "ada@example.com", role: "delegate", unique_code: "c0de", payment_status: "pending", stripe_session_id: "cs_1", created_at: REGISTERED });
  mocks.refund.mockReset();
  mocks.email.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("confirming a payment", () => {
  it("gives a ticket and QR code once Stripe says it was paid", async () => {
    await fulfillCheckoutSession(checkout());
    expect(hasValidTicket(ada())).toBe(true);
    expect(ada().amount_cents).toBe(50000);
    expect(mocks.email).toHaveBeenCalledOnce();
  });

  it.each([
    ["the payment page was opened but not paid", { payment_status: "unpaid" }],
    ["the checkout belongs to something else sold on the same account", { client_reference_id: "wp-1", metadata: {} }],
    ["the checkout names a different registration", { client_reference_id: "a2" }],
  ])("gives nothing when %s", async (_why, fields) => {
    await fulfillCheckoutSession(checkout(fields));
    expect(hasValidTicket(ada())).toBe(false);
    expect(mocks.email).not.toHaveBeenCalled();
  });

  it("gives nothing for a Stripe test card on the live site", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    expect(checkoutAttendeeId(checkout({ livemode: false }))).toBeNull();
    await fulfillCheckoutSession(checkout({ livemode: false }));
    expect(hasValidTicket(ada())).toBe(false);
    expect(checkoutAttendeeId(checkout())).toBe("a1");
  });

  it("doesn't bring a refunded ticket back when the old success page is opened again", async () => {
    Object.assign(ada(), { payment_status: "refunded" });
    await fulfillCheckoutSession(checkout());
    expect(hasValidTicket(ada())).toBe(false);
    expect(mocks.email).not.toHaveBeenCalled();
  });

  it("doesn't let an old payment pay for a registration deleted and started again with the same id", async () => {
    // Paid, refunded, deleted by an admin, then registered again: same id, new row.
    Object.assign(ada(), { created_at: "2026-12-10T10:00:00.000Z", stripe_session_id: "cs_new" });
    await fulfillCheckoutSession(checkout());
    expect(hasValidTicket(ada())).toBe(false);
    expect(mocks.refund).not.toHaveBeenCalled();
    // Its own payment page still works.
    await fulfillCheckoutSession(checkout({ id: "cs_new", created: at("2026-12-10T10:00:05.000Z") }));
    expect(hasValidTicket(ada())).toBe(true);
  });

  it("refunds a second payment for the same registration", async () => {
    await fulfillCheckoutSession(checkout());
    await fulfillCheckoutSession(checkout({ id: "cs_2", payment_intent: "pi_2" }));
    expect(mocks.refund).toHaveBeenCalledWith(expect.objectContaining({ payment_intent: "pi_2" }), expect.anything());
  });
});

describe("who has a valid ticket", () => {
  it.each(["pending", "refunded", "disputed", null, undefined, "", "PAID", "something new"])("refuses %s", (payment_status) => {
    expect(hasValidTicket({ payment_status } as unknown as Attendee)).toBe(false);
  });
  it.each(["paid", "not_required"] as const)("accepts %s", (payment_status) => {
    expect(hasValidTicket({ payment_status })).toBe(true);
  });
});

describe("sending the form again", () => {
  const again = (email: string) => createAttendee({ id: "a1", full_name: "Ada Example", email, role: "delegate", source: "web", details: { payment_status: "pending" } });

  it("moves an unpaid registration to the corrected email, so a student code can't be used for someone else's", async () => {
    const result = await again("Ada.New@example.com");
    expect(result).toMatchObject({ status: "retry", attendee: { id: "a1", email: "ada.new@example.com" } });
    expect(mocks.rows).toHaveLength(1);
  });

  it("never changes the email on a paid ticket", async () => {
    Object.assign(ada(), { payment_status: "paid" });
    expect(await again("friend@example.com")).toMatchObject({ status: "retry", attendee: { email: "ada@example.com" } });
    expect(ada().email).toBe("ada@example.com");
  });

  it("doesn't take an email that someone else registered with", async () => {
    mocks.rows.push({ id: "b2", full_name: "Ben", email: "ben@example.com", payment_status: "paid", created_at: REGISTERED });
    expect(await again("ben@example.com")).toMatchObject({ status: "duplicate_email", attendee: { id: "b2" } });
    expect(ada().email).toBe("ada@example.com");
  });
});
