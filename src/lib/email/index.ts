// Every email the portal sends, one file per kind. They share the letterhead
// and its building blocks (layout.ts) and the way they're sent (send.ts).

export { sendAdminRegistrationEmail } from "@/lib/email/admin-alert";
export { sendAdminInvitationEmail } from "@/lib/email/admin-invitation";
export { buildInvitationLetterEmail, sendInvitationLetterEmail } from "@/lib/email/invitation-letter";
export { categoryName, type EmailLanguage } from "@/lib/email/layout";
export { buildPaymentReminderEmail, sendPaymentReminderEmail } from "@/lib/email/payment-reminder";
export { sendReceiptEmail } from "@/lib/email/receipt";
export { sendCategoryChangeEmail, sendQrEmail } from "@/lib/email/registration";
export { sendStudentCodeEmail } from "@/lib/email/student-code";
