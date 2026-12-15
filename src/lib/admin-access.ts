// What an ordinary admin may open. They see who registered and who has paid,
// download the list, see media accreditation submissions, and use the check-in
// scanner. They change nothing in the admin. Every other admin page is for
// super admins, including pages added later: they're closed to ordinary admins
// unless listed here.
//
// src/proxy.ts enforces it and the sidebar (AdminShell) shows only what's
// allowed. The API checks for itself: { superAdmin: true } on adminRoute().

/** Pages under /admin that every signed-in admin can open. */
const EVERY_ADMIN_PAGES = ["/admin", "/admin/media-accreditation", "/admin/login", "/admin/reset-password"];

export function canOpenAdminPage(pathname: string, role: "admin" | "super_admin" | null | undefined): boolean {
  if (role === "super_admin") return true;
  return EVERY_ADMIN_PAGES.includes(pathname.replace(/\/+$/, ""));
}
