import { beforeEach, expect, it, vi } from "vitest";
import type Stripe from "stripe";

const mocks = vi.hoisted(() => ({ list: vi.fn(), log: vi.fn(), query: vi.fn(), row: null as Record<string, unknown> | null }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/activity-log", () => ({ logActivity: mocks.log }));
vi.mock("@/lib/payments", () => ({
  stripe: () => ({ checkout: { sessions: { list: mocks.list } } }),
  checkoutAttendeeId: (s?: { metadata?: { attendee_id?: string }; client_reference_id?: string }) =>
    s?.metadata?.attendee_id && s.client_reference_id === s.metadata.attendee_id ? s.metadata.attendee_id : null,
}));
// A one-row table that applies the same filters the database would.
vi.mock("@/lib/supabase-admin", () => ({
  supabaseAdmin: () => ({
    from: () => ({
      update: (changes: Record<string, unknown>) => {
        let matches = mocks.row !== null;
        const query = {
          eq: (column: string, value: unknown) => ((matches &&= mocks.row![column] === value), query),
          in: (column: string, values: unknown[]) => ((matches &&= values.includes(mocks.row![column])), query),
          select: () => query,
          maybeSingle: async () => {
            mocks.query();
            if (matches) mocks.row = { ...mocks.row, ...changes };
            return { data: matches ? mocks.row : null, error: null };
          },
        };
        return query;
      },
    }),
  }),
}));
import { applyReversal, reversalFromEvent } from "./payment-reversals";
import { hasValidTicket, type Attendee } from "./types";

const event = (type: string, object: object) => ({ type, data: { object } }) as unknown as Stripe.Event;
const valid = () => hasValidTicket(mocks.row as unknown as Attendee);

beforeEach(() => {
  mocks.row = { id: "a1", full_name: "Ada Example", payment_status: "paid", stripe_session_id: "cs_1" };
  mocks.list.mockReset().mockResolvedValue({ data: [{ id: "cs_1", client_reference_id: "a1", metadata: { attendee_id: "a1" } }] });
  mocks.log.mockReset();
  mocks.query.mockReset();
});

it("reads what Stripe reports: full refunds and real disputes only", () => {
  expect(reversalFromEvent(event("charge.refunded", { payment_intent: "pi_1", refunded: true }))).toEqual({ paymentIntent: "pi_1", status: "refunded" });
  expect(reversalFromEvent(event("charge.refunded", { payment_intent: "pi_1", refunded: false }))).toBeNull(); // partial
  expect(reversalFromEvent(event("charge.dispute.created", { payment_intent: { id: "pi_1" }, status: "needs_response" }))).toEqual({ paymentIntent: "pi_1", status: "disputed" });
  expect(reversalFromEvent(event("charge.dispute.created", { payment_intent: "pi_1", status: "warning_needs_response" }))).toBeNull();
  expect(reversalFromEvent(event("charge.dispute.closed", { payment_intent: "pi_1", status: "won" }))?.status).toBe("paid");
  expect(reversalFromEvent(event("charge.dispute.closed", { payment_intent: "pi_1", status: "lost" }))?.status).toBe("refunded");
  expect(reversalFromEvent(event("charge.refunded", { payment_intent: null, refunded: true }))).toBeNull();
  expect(reversalFromEvent(event("checkout.session.completed", { payment_intent: "pi_1" }))).toBeNull();
});

it("takes the ticket away when the money goes back, and records it", async () => {
  expect(valid()).toBe(true);
  await applyReversal({ paymentIntent: "pi_1", status: "refunded" });
  expect(mocks.list).toHaveBeenCalledWith({ payment_intent: "pi_1", limit: 1 });
  expect(valid()).toBe(false);
  expect(mocks.log).toHaveBeenCalledWith(null, expect.objectContaining({ action: "attendee.payment_refunded" }));
});

it("holds the ticket during a dispute and gives it back if the dispute is won", async () => {
  await applyReversal({ paymentIntent: "pi_1", status: "disputed" });
  expect(valid()).toBe(false);
  await applyReversal({ paymentIntent: "pi_1", status: "paid" });
  expect(valid()).toBe(true);
});

it("never turns an unpaid or refunded registration into a paid one", async () => {
  for (const payment_status of ["pending", "refunded"]) {
    mocks.row = { ...mocks.row, payment_status };
    expect(await applyReversal({ paymentIntent: "pi_1", status: "paid" })).toBeNull();
    expect(valid()).toBe(false);
  }
});

it("keeps the ticket when only a duplicate payment is refunded", async () => {
  mocks.list.mockResolvedValue({ data: [{ id: "cs_second", client_reference_id: "a1", metadata: { attendee_id: "a1" } }] });
  expect(await applyReversal({ paymentIntent: "pi_2", status: "refunded" })).toBeNull();
  expect(valid()).toBe(true);
});

it("ignores refunds of other sales in the shared Stripe account", async () => {
  mocks.list.mockResolvedValue({ data: [{ id: "cs_wp", client_reference_id: "wp-1", metadata: {} }] });
  expect(await applyReversal({ paymentIntent: "pi_wp", status: "refunded" })).toBeNull();
  mocks.list.mockResolvedValue({ data: [] });
  expect(await applyReversal({ paymentIntent: "pi_wp", status: "refunded" })).toBeNull();
  expect(mocks.query).not.toHaveBeenCalled();
});
