import { useEffect, useRef } from 'react';

/** Open dialogs in the order they were opened, so Escape only closes the topmost one. */
const openDialogs: Array<{ close: () => void }> = [];

/** Closes the topmost dialog, as Escape does. Returns false when none is open. */
export function closeTopDialog(): boolean {
  const top = openDialogs[openDialogs.length - 1];
  top?.close();
  return Boolean(top);
}

/** Closes a dialog with the Escape key while it is open. */
export function useEscapeKey(isOpen: boolean, onClose: () => void): void {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!isOpen) return;
    const dialog = { close: () => onCloseRef.current() };
    openDialogs.push(dialog);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && openDialogs[openDialogs.length - 1] === dialog) {
        // Other open dialogs listen on the same target and must not react to this key press
        event.stopImmediatePropagation();
        dialog.close();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      openDialogs.splice(openDialogs.indexOf(dialog), 1);
    };
  }, [isOpen]);
}
