import { useCallback, useRef, useState } from "react";

export interface PaneNavigation {
  back: (() => void) | null;
  forward: (() => void) | null;
}

const NOWHERE: PaneNavigation = { back: null, forward: null };

/**
 * Where each pane can go back and forward to, so the buttons in the title bar
 * can act on whichever pane was used last.
 */
export function usePaneNavigation() {
  const registry = useRef(new Map<string, PaneNavigation>());
  const [, setVersion] = useState(0);

  const register = useCallback((paneId: string, navigation: PaneNavigation) => {
    const before = registry.current.get(paneId) ?? NOWHERE;
    registry.current.set(paneId, navigation);
    if (
      (before.back === null) !== (navigation.back === null) ||
      (before.forward === null) !== (navigation.forward === null)
    ) {
      setVersion((version) => version + 1);
    }
  }, []);

  const forget = useCallback((paneId: string) => {
    registry.current.delete(paneId);
    setVersion((version) => version + 1);
  }, []);

  const of = (paneId: string): PaneNavigation =>
    registry.current.get(paneId) ?? NOWHERE;

  return { register, forget, of };
}

export type PaneNavigationApi = ReturnType<typeof usePaneNavigation>;
