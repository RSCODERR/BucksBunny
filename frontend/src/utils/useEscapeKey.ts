import { useEffect, useRef } from 'react';

/** Open dialogs in the order they were opened, so Escape only closes the topmost one. */
const openDialogs: symbol[] = [];

/** Closes a dialog with the Escape key while it is open. */
export function useEscapeKey(isOpen: boolean, onClose: () => void): void {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!isOpen) return;
    const id = Symbol('dialog');
    openDialogs.push(id);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && openDialogs[openDialogs.length - 1] === id) {
        // Other open dialogs listen on the same target and must not react to this key press
        event.stopImmediatePropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      openDialogs.splice(openDialogs.indexOf(id), 1);
    };
  }, [isOpen]);
}
