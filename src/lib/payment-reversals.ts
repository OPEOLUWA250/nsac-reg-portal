import "server-only";
import type Stripe from "stripe";
import { checkoutAttendeeId, stripe } from "@/lib/payments";
import { logActivity } from "@/lib/server/activity-log";
import { supabaseAdmin } from "@/lib/supabase-admin";
import type { Attendee, PaymentStatus } from "@/lib/types";

// When a payment is taken back, the ticket goes with it: someone refunded, or
// who disputes the charge with their bank, can't keep a working QR code.
//   full refund       → "refunded"  (a partial refund keeps the ticket)
//   dispute opened    → "disputed"  (the QR code is on hold)
//   dispute won       → "paid"      (the QR code works again)
//   dispute lost      → "refunded"
// Stripe reports these to /api/stripe-webhook.

type Reversal = Extract<PaymentStatus, "refunded" | "disputed" | "paid">;

/** The statuses each change can start from, so a late event can't undo a newer one. */
const FROM: Record<Reversal, NonNullable<PaymentStatus>[]> = {
  refunded: ["paid", "disputed"],
  disputed: ["paid"],
  paid: ["disputed"],
};

const SUMMARY: Record<Reversal, (name: string) => string> = {
  refunded: (name) => `cancelled ${name}'s ticket: the payment was returned`,
  disputed: (name) => `put ${name}'s ticket on hold: the payment is disputed`,
  paid: (name) => `restored ${name}'s ticket: the payment dispute was won`,
};

/** What a Stripe event means for the ticket it paid for, or null when nothing changes. */
export function reversalFromEvent(event: Stripe.Event): { paymentIntent: string; status: Reversal } | null {
  const change = (payment: string | { id: string } | null, status: Reversal | null) => {
    const paymentIntent = typeof payment === "string" ? payment : payment?.id;
    return paymentIntent && status ? { paymentIntent, status } : null;
  };
  switch (event.type) {
    case "charge.refunded":
      // `refunded` is true only once the whole amount has been given back.
      return change(event.data.object.payment_intent, event.data.object.refunded ? "refunded" : null);
    case "charge.dispute.created":
    case "charge.dispute.closed":
      return change(event.data.object.payment_intent, disputeOutcome(event.data.object.status));
    default:
      return null;
  }
}

function disputeOutcome(status: Stripe.Dispute.Status): Reversal | null {
  if (status === "won") return "paid";
  if (status === "lost") return "refunded";
  // "warning_…" is only an enquiry from the bank: no money has been taken back.
  if (status === "needs_response" || status === "under_review") return "disputed";
  return null;
}

/**
 * Changes the ticket behind a payment. Returns the attendee if it changed.
 * Payments for anything else in the shared Stripe account (the Space in Africa
 * website) are ignored, and so is the refund of a duplicate payment: the
 * ticket belongs to the checkout on the record, not to the second one.
 */
export async function applyReversal({ paymentIntent, status }: { paymentIntent: string; status: Reversal }): Promise<Attendee | null> {
  const sessions = await stripe().checkout.sessions.list({ payment_intent: paymentIntent, limit: 1 });
  const session = sessions.data[0];
  const attendeeId = checkoutAttendeeId(session);
  if (!attendeeId) return null;

  const { data, error } = await supabaseAdmin()
    .from("attendees")
    .update({ payment_status: status })
    .eq("id", attendeeId)
    .eq("stripe_session_id", session.id)
    .in("payment_status", FROM[status])
    .select()
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;

  const attendee = data as Attendee;
  await logActivity(null, {
    area: "registrations",
    action: `attendee.payment_${status === "paid" ? "restored" : status}`,
    summary: SUMMARY[status](attendee.full_name),
    target: { type: "attendee", id: attendee.id },
    details: { paymentIntent },
  });
  return attendee;
}
