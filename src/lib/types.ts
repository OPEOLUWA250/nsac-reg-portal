// Must match the attendees_role_check constraint in the database
// (20260930120000_categories_and_sharing.sql, see the README).
export const ATTENDEE_ROLES = [
  "delegate",
  "speaker",
  "media",
  "exhibitor",
  "vip",
  "host",
  "staff",
] as const;

/**
 * The categories a visitor picks on the registration form. Speaker and VIP
 * aren't among them, so nobody can give themselves one: admins set them from
 * the dashboard (api/admin/attendees PATCH), where every category is offered.
 */
export const REGISTRATION_CATEGORIES = ["delegate", "media", "exhibitor"] as const;
export type RegistrationCategory = (typeof REGISTRATION_CATEGORIES)[number];
export type AttendeeRole = (typeof ATTENDEE_ROLES)[number];

export function isAttendeeRole(value: string): value is AttendeeRole {
  return (ATTENDEE_ROLES as readonly string[]).includes(value);
}

/**
 * refunded: the money went back (a full refund, or a dispute the bank decided
 * for the customer). disputed: their bank is still deciding. Neither has a
 * valid ticket (src/lib/payment-reversals.ts).
 */
export type PaymentStatus = "pending" | "paid" | "not_required" | "refunded" | "disputed" | null;

export interface Attendee {
  id: string;
  full_name: string;
  first_name: string | null;
  last_name: string | null;
  email: string;
  role: AttendeeRole | string;
  organization: string | null;
  phone: string | null;
  job_title: string | null;
  nationality: string | null;
  residence_country: string | null;
  organization_country: string | null;
  professional_category: string | null;
  job_function: string | null;
  needs_invitation_letter: boolean | null;
  passport_path: string | null;
  food_allergies: string | null;
  opt_in_organizer: boolean | null;
  opt_in_sponsors: boolean | null;
  vat_number: string | null;
  invoice_reference: string | null;
  /** How they registered: "web" (our form) or "walk_in" (admin). */
  source: string | null;
  /** "en" or "fr" — language of emails. */
  language: string | null;
  consent_at: string | null;
  ticket_type: string | null;
  amount_cents: number | null;
  currency: string | null;
  payment_status: PaymentStatus;
  stripe_session_id: string | null;
  paid_at: string | null;
  /** Entry credential: the QR in the confirmation email, accepted by the check-in scanner. Keep private. */
  unique_code: string;
  /** Public code for the QR printed on the badge: opens the contact page, refused at check-in. Null until the migration runs. */
  contact_code?: string | null;
  checked_in: boolean;
  checked_in_at: string | null;
  checked_in_station: string | null;
  badge_printed_at: string | null;
  badge_print_count: number;
  qr_email_sent_at: string | null;
  /**
   * The last payment reminder: when, who sent it (an admin's email, or
   * "automatic") and how many so far. Missing until the payment reminders
   * SQL has been run.
   */
  payment_reminder_sent_at?: string | null;
  payment_reminder_sent_by?: string | null;
  payment_reminder_count?: number | null;
  created_at: string;
  updated_at: string;
  /** "Can your details be shared?" on the form. null = not asked (treated as no). */
  share_details: boolean | null;
  /** Promo code used at registration, if any. */
  promo_code: string | null;
  /**
   * 1, 2, 3...: given by the database once a registration is confirmed (paid
   * or walk-in), in that order. Null while awaiting payment; missing
   * until the registration_number SQL has been run.
   */
  registration_number?: number | null;
  /** When an admin emailed their invitation letter, and who. Missing until the invitation letters SQL has been run. */
  invitation_letter_sent_at?: string | null;
  invitation_letter_sent_by?: string | null;
}

/**
 * Can this attendee enter / receive their QR ticket? Only when they paid or
 * staff registered them. Anything else (awaiting payment, refunded, disputed,
 * or a status this code doesn't know) is refused.
 */
export function hasValidTicket(a: Pick<Attendee, "payment_status">): boolean {
  return a.payment_status === "paid" || a.payment_status === "not_required";
}

/** The money was taken back, or may be: the ticket no longer works. */
export function isPaymentReversed(a: Pick<Attendee, "payment_status">): boolean {
  return a.payment_status === "refunded" || a.payment_status === "disputed";
}

/**
 * Was there a payment to give a receipt for? Paid through the form, for more
 * than nothing: not a free pass (100% promo code) or walk-in.
 */
export function hasReceipt(a: Pick<Attendee, "payment_status" | "amount_cents">): boolean {
  return a.payment_status === "paid" && (a.amount_cents ?? 0) > 0;
}
