import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import Stripe from "stripe";

// The real signature check: only Stripe can tell us a payment went through.
const mocks = vi.hoisted(() => ({ fulfil: vi.fn(), reverse: vi.fn() }));
vi.mock("@/lib/payments", async () => {
  const { default: RealStripe } = await import("stripe");
  return { stripe: () => new RealStripe("sk_test_x"), fulfillCheckoutSession: mocks.fulfil };
});
vi.mock("@/lib/payment-reversals", () => ({
  applyReversal: mocks.reverse,
  reversalFromEvent: (e: { type: string }) => (e.type === "charge.refunded" ? { paymentIntent: "pi_1", status: "refunded" } : null),
}));
import { POST } from "./route";

const SECRET = "whsec_test";
const payload = (type: string) => JSON.stringify({ id: "evt_1", object: "event", type, data: { object: { id: "cs_1", payment_status: "paid" } } });
function send(body: string, signature: string | null) {
  return POST(new NextRequest("https://example.com/api/stripe-webhook", { method: "POST", body, headers: signature ? { "stripe-signature": signature } : {} }));
}
const sign = (body: string, secret = SECRET) => new Stripe("sk_test_x").webhooks.generateTestHeaderString({ payload: body, secret });

beforeEach(() => {
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", SECRET);
  mocks.fulfil.mockReset();
  mocks.reverse.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

it("refuses a faked 'paid' message", async () => {
  const body = payload("checkout.session.completed");
  expect((await send(body, null)).status).toBe(400);
  expect((await send(body, "t=1,v1=abc")).status).toBe(400);
  expect((await send(body, sign(body, "whsec_someone_else"))).status).toBe(400);
  // Signed by Stripe, then changed on the way.
  expect((await send(body.replace("cs_1", "cs_2"), sign(body))).status).toBe(400);
  expect(mocks.fulfil).not.toHaveBeenCalled();
});

it("accepts nothing without its secret", async () => {
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
  const body = payload("checkout.session.completed");
  expect((await send(body, sign(body))).status).toBe(400);
  expect(mocks.fulfil).not.toHaveBeenCalled();
});

it("acts on real payments and refunds", async () => {
  const paid = payload("checkout.session.completed");
  expect((await send(paid, sign(paid))).status).toBe(200);
  expect(mocks.fulfil).toHaveBeenCalledOnce();
  const refunded = payload("charge.refunded");
  expect((await send(refunded, sign(refunded))).status).toBe(200);
  expect(mocks.reverse).toHaveBeenCalledWith({ paymentIntent: "pi_1", status: "refunded" });
});

it("asks Stripe to try again when saving fails", async () => {
  mocks.reverse.mockRejectedValue(new Error("database down"));
  const body = payload("charge.refunded");
  expect((await send(body, sign(body))).status).toBe(500);
});
