import { useCallback, useEffect, useRef } from "react";

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, opts: Record<string, unknown>) => string;
      reset: (id?: string) => void;
      remove: (id?: string) => void;
    };
  }
}

/**
 * Cloudflare Turnstile spam check, drawn inside `boxRef` while `active`.
 * Does nothing without a site key.
 */
export function useTurnstile(siteKey: string | undefined, active: boolean) {
  const boxRef = useRef<HTMLDivElement>(null);
  const token = useRef<string>("");
  const widget = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (!siteKey || !active || !boxRef.current) return;
    const el = boxRef.current;
    const render = () => {
      if (!window.turnstile || widget.current !== undefined) return;
      widget.current = window.turnstile.render(el, {
        sitekey: siteKey,
        callback: (value: string) => (token.current = value),
        "expired-callback": () => (token.current = ""),
        "error-callback": () => (token.current = ""),
      });
    };
    // Forget the widget when leaving the step it's on.
    const cleanup = () => {
      if (widget.current !== undefined) window.turnstile?.remove(widget.current);
      widget.current = undefined;
      token.current = "";
    };
    if (window.turnstile) {
      render();
      return cleanup;
    }
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.onload = render;
    document.head.appendChild(script);
    return cleanup;
  }, [siteKey, active]);

  const getToken = useCallback(() => token.current, []);
  /** A token can only be used once: get a new one after sending the form. */
  const resetToken = useCallback(() => {
    if (!siteKey || !window.turnstile) return;
    token.current = "";
    window.turnstile.reset(widget.current);
  }, [siteKey]);

  return { boxRef, getToken, resetToken };
}
