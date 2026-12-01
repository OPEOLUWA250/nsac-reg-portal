import type { SiteLanguage } from "@/lib/site-language";

export const MEDIA_ACCREDITATION_COPY: Record<
  SiteLanguage,
  {
    title: string;
    introduction: string;
    invitation: string;
    freeNote: string;
    personalDetails: string;
    name: string;
    email: string;
    jobTitle: string;
    organization: string;
    organizationWebsite: string;
    professionalAddress: string;
    city: string;
    country: string;
    countryPlaceholder: string;
    noCountry: string;
    supportingDocuments: string;
    pressCard: string;
    pressCardHint: string;
    residenceCountry: string;
    nationality: string;
    passportNumber: string;
    passport: string;
    passportHint: string;
    journalismExperience: string;
    attendedBefore: string;
    yes: string;
    no: string;
    attendanceYear: string;
    coveredIndustry: string;
    publishedWorkLinks: string;
    publishedWorkLinksHint: string;
    interviewPlans: string;
    required: string;
    submit: string;
    submitting: string;
    successTitle: string;
    successMessage: string;
    errorTitle: string;
    genericError: string;
    duplicate: string;
    invalidEmail: string;
    invalidUrl: string;
    invalidChoice: string;
    invalidCountry: string;
    tooLong: string;
    invalidFile: string;
    fileSize: string;
    turnstileError: string;
    honeypot: string;
    language: string;
    chooseAnswer: string;
    privacyNotice: string;
  }
> = {
  en: {
    title: "Media accreditation",
    introduction:
      "Members of the press from credible media organisations are invited to attend and cover the {event} in {place}, {date}.",
    invitation:
      "Meet leading experts, attend insightful sessions, and gain firsthand insights into the future of space technology and innovation in Africa.",
    freeNote: "Media accreditation is free. Applications are reviewed by the conference team.",
    personalDetails: "Your details",
    name: "Full name",
    email: "Email address",
    jobTitle: "Job title",
    organization: "Affiliated organisation",
    organizationWebsite: "Organisation website",
    professionalAddress: "Professional address",
    city: "City",
    country: "Country",
    countryPlaceholder: "Search or select a country",
    noCountry: "No countries match “{query}”.",
    supportingDocuments: "Supporting documents",
    pressCard: "Valid press card",
    pressCardHint: "Upload a clear image or PDF. Maximum file size: 2 MB.",
    residenceCountry: "Country of residence",
    nationality: "Nationality",
    passportNumber: "Passport number",
    passport: "International passport",
    passportHint: "Upload the passport photo page as an image or PDF. Maximum file size: 2 MB.",
    journalismExperience: "Journalism experience",
    attendedBefore: "Have you attended the NewSpace Africa Conference before?",
    yes: "Yes",
    no: "No",
    attendanceYear: "If yes, which year did you attend?",
    coveredIndustry: "Have you covered or written stories about the African space industry?",
    publishedWorkLinks: "If yes, share links to your published work",
    publishedWorkLinksHint: "Put each link on its own line.",
    interviewPlans: "Do you plan to interview any NSAC 2027 speakers or delegates?",
    required: "This field is required.",
    submit: "Submit application",
    submitting: "Submitting application",
    successTitle: "Application received",
    successMessage: "Thank you. The conference team will review your media accreditation application.",
    errorTitle: "Application not submitted",
    genericError: "We couldn't submit your application. Please try again.",
    duplicate: "An application has already been submitted with this email address. Contact the conference team if you need help.",
    invalidEmail: "Enter a valid email address.",
    invalidUrl: "Enter a valid web address, for example example.com.",
    invalidChoice: "Choose Yes or No.",
    invalidCountry: "Choose a country from the list.",
    tooLong: "This answer is too long.",
    invalidFile: "Choose a JPG, PNG, WebP or PDF file no larger than 2 MB.",
    fileSize: "The selected file is too large. Maximum file size: 2 MB.",
    turnstileError: "Complete the security check before submitting.",
    honeypot: "Leave this field empty.",
    language: "Language",
    chooseAnswer: "Select an answer",
    privacyNotice: "Read how we use and protect your information in our Privacy notice.",
  },
  fr: {
    title: "Accréditation médias",
    introduction:
      "Les membres de la presse issus d’organisations médiatiques reconnues sont invités à participer à la {event} et à la couvrir, à {place}, {date}.",
    invitation:
      "Rencontrez des experts de premier plan, assistez à des sessions enrichissantes et découvrez l’avenir des technologies et de l’innovation spatiales en Afrique.",
    freeNote: "L’accréditation médias est gratuite. Les candidatures sont examinées par l’équipe de la conférence.",
    personalDetails: "Vos coordonnées",
    name: "Nom complet",
    email: "Adresse e-mail",
    jobTitle: "Intitulé du poste",
    organization: "Organisation affiliée",
    organizationWebsite: "Site web de l’organisation",
    professionalAddress: "Adresse professionnelle",
    city: "Ville",
    country: "Pays",
    countryPlaceholder: "Rechercher ou sélectionner un pays",
    noCountry: "Aucun pays ne correspond à « {query} ».",
    supportingDocuments: "Documents justificatifs",
    pressCard: "Carte de presse valide",
    pressCardHint: "Téléversez une image nette ou un PDF. Taille maximale : 2 Mo.",
    residenceCountry: "Pays de résidence",
    nationality: "Nationalité",
    passportNumber: "Numéro de passeport",
    passport: "Passeport international",
    passportHint: "Téléversez la page photo du passeport en image ou en PDF. Taille maximale : 2 Mo.",
    journalismExperience: "Expérience journalistique",
    attendedBefore: "Avez-vous déjà participé à la Conférence NewSpace Africa ?",
    yes: "Oui",
    no: "Non",
    attendanceYear: "Si oui, en quelle année avez-vous participé ?",
    coveredIndustry: "Avez-vous couvert ou écrit des articles sur le secteur spatial africain ?",
    publishedWorkLinks: "Si oui, partagez les liens vers vos publications",
    publishedWorkLinksHint: "Un lien par ligne.",
    interviewPlans: "Prévoyez-vous d’interviewer des intervenants ou délégués de la NSAC 2027 ?",
    required: "Ce champ est obligatoire.",
    submit: "Envoyer la candidature",
    submitting: "Envoi de la candidature",
    successTitle: "Candidature reçue",
    successMessage: "Merci. L’équipe de la conférence examinera votre demande d’accréditation médias.",
    errorTitle: "Candidature non envoyée",
    genericError: "Impossible d’envoyer votre candidature. Veuillez réessayer.",
    duplicate: "Une candidature a déjà été envoyée avec cette adresse e-mail. Contactez l’équipe de la conférence si vous avez besoin d’aide.",
    invalidEmail: "Saisissez une adresse e-mail valide.",
    invalidUrl: "Saisissez une adresse web valide, par exemple exemple.com.",
    invalidChoice: "Choisissez Oui ou Non.",
    invalidCountry: "Sélectionnez un pays dans la liste.",
    tooLong: "Cette réponse est trop longue.",
    invalidFile: "Choisissez un fichier JPG, PNG, WebP ou PDF de 2 Mo maximum.",
    fileSize: "Le fichier sélectionné est trop volumineux. Taille maximale : 2 Mo.",
    turnstileError: "Effectuez la vérification de sécurité avant l’envoi.",
    honeypot: "Laissez ce champ vide.",
    language: "Langue",
    chooseAnswer: "Sélectionnez une réponse",
    privacyNotice: "Consultez notre politique de confidentialité pour savoir comment nous utilisons et protégeons vos données.",
  },
};
