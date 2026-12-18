import type { FieldName, Language, ValidationErrors } from "@/lib/registration-fields";
import type { COPY } from "@/lib/registration-copy";

// The registration form's answers, its three steps, and what every step needs.

export interface TicketOption {
  id: string;
  name: { en: string; fr: string };
  description: { en: string; fr: string };
  amountCents: number;
  currency: string;
  /** When its sale ends (ISO), shown in GMT+1 under the ticket. */
  availableUntil: string | null;
}

export interface FormState {
  category: string;
  firstName: string;
  lastName: string;
  email: string;
  jobTitle: string;
  phone: string;
  nationality: string;
  residenceCountry: string;
  organization: string;
  organizationCountry: string;
  professionalCategory: string;
  jobFunction: string;
  invitationLetter: string;
  foodAllergies: string;
  ticket: string;
  vatNumber: string;
  invoiceId: string;
  safetyConsent: boolean;
  shareDetails: string;
  promoCode: string;
  studentCode: string;
  optInOrganizer: boolean;
  optInSponsors: boolean;
  website: string; // honeypot — must stay empty
}

export const EMPTY_FORM: FormState = {
  category: "",
  firstName: "",
  lastName: "",
  email: "",
  jobTitle: "",
  phone: "",
  nationality: "",
  residenceCountry: "",
  organization: "",
  organizationCountry: "",
  professionalCategory: "",
  jobFunction: "",
  invitationLetter: "",
  foodAllergies: "",
  ticket: "",
  vatNumber: "",
  invoiceId: "",
  safetyConsent: false,
  shareDetails: "",
  promoCode: "",
  studentCode: "",
  optInOrganizer: false,
  optInSponsors: false,
  website: "",
};

/** A promo code the server has confirmed. */
export interface AppliedPromo {
  code: string;
  percentOff: number;
}

/** What each step gets: the answers, the texts, and how to change an answer. */
export interface StepProps {
  t: (typeof COPY)[Language];
  form: FormState;
  update: <K extends keyof FormState>(key: K, value: FormState[K]) => void;
  /** The message for a field with a problem. */
  err: (name: FieldName) => string | undefined;
}

// The three steps, and the fields each one asks for — used to check a step
// before moving on, and to jump back to the step that has an error.
const STEP_FIELDS: FieldName[][] = [
  ["category", "firstName", "lastName", "email", "jobTitle", "phone", "nationality", "residenceCountry"],
  ["organization", "organizationCountry", "professionalCategory", "jobFunction", "invitationLetter", "passport", "foodAllergies"],
  ["ticket", "promoCode", "studentCode", "vatNumber", "invoiceId", "safetyConsent", "shareDetails", "optInOrganizer", "optInSponsors"],
];
export const LAST_STEP = STEP_FIELDS.length - 1;

export function stepOfField(field: string): number {
  const i = STEP_FIELDS.findIndex((fields) => fields.includes(field as FieldName));
  return i === -1 ? LAST_STEP : i;
}

export function errorsForStep(all: ValidationErrors, step: number): ValidationErrors {
  const out: ValidationErrors = {};
  for (const f of STEP_FIELDS[step]) if (all[f]) out[f] = all[f];
  return out;
}
