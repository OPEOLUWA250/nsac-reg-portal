// The form's calls to the server that stand on their own.

/**
 * One registration per email: asked before leaving step 1, so nobody fills in
 * the whole form to find out at the end. null = couldn't check (the server
 * checks again when the form is sent).
 */
export async function emailTaken(email: string): Promise<boolean | null> {
  try {
    const res = await fetch("/api/register/check-email", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    return (await res.json()).taken === true;
  } catch {
    return null;
  }
}

// Supabase signed upload: PUT multipart to the signed URL. XHR (not fetch)
// so we can show progress on slow connections.
export function uploadWithProgress(url: string, blob: Blob, onProgress: (pct: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const body = new FormData();
    body.append("cacheControl", "3600");
    body.append("", blob);
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`upload ${xhr.status}`)));
    xhr.onerror = () => reject(new Error("upload network error"));
    xhr.timeout = 120_000;
    xhr.ontimeout = () => reject(new Error("upload timeout"));
    xhr.send(body);
  });
}
