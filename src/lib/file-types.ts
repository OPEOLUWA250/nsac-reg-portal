// The files people can upload (passports, press cards): photos and PDFs.

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

/** "image/jpeg" -> "jpg"; undefined for a type we don't take. */
export const fileExtension = (contentType: string): string | undefined => EXTENSIONS[contentType];
