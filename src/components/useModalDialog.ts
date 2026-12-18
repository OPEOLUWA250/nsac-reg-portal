"use client";

import { useEffect, useEffectEvent, useRef } from "react";

/**
 * A <dialog> that's open for as long as it's on the page: the page behind it
 * doesn't scroll, and focus goes back where it was when it closes. `onOpen`
 * puts the focus where it should start.
 */
export function useModalDialog(onOpen: (dialog: HTMLDialogElement) => void) {
  const dialog = useRef<HTMLDialogElement>(null);
  const opened = useEffectEvent(onOpen);

  useEffect(() => {
    const element = dialog.current!;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.documentElement.style.overflow;
    element.showModal();
    opened(element);
    document.documentElement.style.overflow = "hidden";
    return () => {
      element.close();
      document.documentElement.style.overflow = overflow;
      if (previous?.isConnected) previous.focus();
    };
  }, []);

  return dialog;
}
