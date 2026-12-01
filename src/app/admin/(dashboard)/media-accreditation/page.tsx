import type { Metadata } from "next";
import MediaAccreditationPanel from "@/components/admin/MediaAccreditationPanel";

export const metadata: Metadata = {
  title: "Media accreditation",
  description: "Review NSAC media accreditation applications.",
  robots: { index: false },
};

export default function AdminMediaAccreditationPage() {
  return <MediaAccreditationPanel />;
}
