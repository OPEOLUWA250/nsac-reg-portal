import { Button, Card, cx } from "@/components/ui";
import type { AppliedPromo, FormState, StepProps, TicketOption } from "@/components/registration/form-state";
import type { Language } from "@/lib/registration-fields";
import { formatPrice, STUDENT_TICKET_ID } from "@/lib/tickets";
import type { RegistrationCategory } from "@/lib/types";

/** The answers and the total, shown before paying. */
export default function Review({
  t,
  lang,
  form,
  ticket,
  promo,
  priceCents,
  onEdit,
}: {
  t: StepProps["t"];
  lang: Language;
  form: FormState;
  ticket: TicketOption | undefined;
  promo: AppliedPromo | null;
  priceCents: number | null;
  onEdit: (step: number) => void;
}) {
  const rows: { label: string; value: string; step: number }[] = [
    {
      label: t.fields.category,
      // Students are registered as Delegates (the server does the same).
      value: t.categories[(ticket?.id === STUDENT_TICKET_ID ? "delegate" : form.category) as RegistrationCategory] ?? "",
      step: 0,
    },
    { label: t.review.name, value: `${form.firstName} ${form.lastName}`.trim(), step: 0 },
    { label: t.review.email, value: form.email, step: 0 },
    { label: t.review.organization, value: [form.jobTitle, form.organization].filter(Boolean).join(" · "), step: 1 },
  ];
  return (
    <Card className="space-y-4 p-5 sm:p-6">
      <h2 className="font-display text-xl font-bold text-blue">{t.review.title}</h2>
      <dl className="divide-y divide-line">
        {/* Label above the value, Edit on the right: a long email address
            (no spaces to wrap at) breaks inside its column instead of
            pushing the row off the screen on phones. */}
        {rows.map((r) => (
          <div key={r.label} className="flex items-center gap-3 py-2.5">
            <div className="min-w-0 flex-1">
              <dt className="text-sm text-ink-3">{r.label}</dt>
              <dd className={cx("font-medium text-ink [overflow-wrap:anywhere]", !r.value && "font-normal text-ink-3")}>
                {r.value || t.review.empty}
              </dd>
            </div>
            <Button variant="ghost" size="sm" className="shrink-0" onClick={() => onEdit(r.step)} aria-label={`${t.review.edit}: ${r.label}`}>
              {t.review.edit}
            </Button>
          </div>
        ))}
      </dl>
      <div className="on-dark flex items-end justify-between gap-4 rounded-md bg-blue px-5 py-4 text-white">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-white/65">{t.review.total}</div>
          <div className="text-sm text-white/80">{ticket ? ticket.name[lang] : t.review.noTicket}</div>
          {ticket && promo && (
            <div className="text-sm text-gold">
              {t.review.discount} {promo.code} (−{promo.percentOff}%)
            </div>
          )}
        </div>
        {ticket && priceCents !== null && (
          <div className="text-right">
            {promo && <div className="text-sm text-white/65 line-through">{formatPrice(ticket.amountCents, ticket.currency, lang)}</div>}
            <div className="font-display text-2xl font-bold">{priceCents === 0 ? t.promo.free : formatPrice(priceCents, ticket.currency, lang)}</div>
          </div>
        )}
      </div>
    </Card>
  );
}
