import type { Metadata } from "next";
import MediaAccreditationForm from "@/components/MediaAccreditationForm";

export const metadata: Metadata = {
  title: "Media accreditation",
  description: "Apply for free media accreditation for the NewSpace Africa Conference 2027 in Dakar, Senegal.",
};

export default function MediaAccreditationPage() {
  return <MediaAccreditationForm turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || undefined} />;
}
