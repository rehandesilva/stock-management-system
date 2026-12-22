import { useEffect, useRef } from 'react';

type BackHandler = () => void;

const modalBackStack: Array<{ id: symbol; handler: BackHandler }> = [];

export function registerModalBackHandler(handler: BackHandler): () => void {
  const id = Symbol('modal-back-handler');
  modalBackStack.push({ id, handler });
  return () => {
    const idx = modalBackStack.findIndex((entry) => entry.id === id);
    if (idx !== -1) {
      modalBackStack.splice(idx, 1);
    }
  };
}

export function handleModalBackPress(): boolean {
  const top = modalBackStack[modalBackStack.length - 1];
  if (!top) return false;
  top.handler();
  return true;
}

export function useRegisterBackHandler(active: boolean, onBack: () => void) {
  const onBackRef = useRef(onBack);

  useEffect(() => {
    onBackRef.current = onBack;
  }, [onBack]);

  useEffect(() => {
    if (!active) return;
    return registerModalBackHandler(() => onBackRef.current());
  }, [active]);
}
