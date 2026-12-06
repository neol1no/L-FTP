import { useEffect, useRef, useState } from "react";
import { api } from "../../lib/api";
import type { OpenSession } from "../connections/useConnections";

export interface SavedTransfersOffer {
  sessionId: string;
  serverId: string;
  serverName: string;
  count: number;
}

/**
 * Looks for transfers that were left unfinished when the app last closed,
 * each time a server connects, and offers to run them again.
 */
export function useSavedTransfers(
  sessions: readonly OpenSession[],
  onResumed: () => void,
) {
  const [offer, setOffer] = useState<SavedTransfersOffer | null>(null);
  const checked = useRef(new Set<string>());

  useEffect(() => {
    for (const session of sessions) {
      if (checked.current.has(session.sessionId)) {
        continue;
      }
      checked.current.add(session.sessionId);
      void api.listSavedTransfers(session.server.id).then((saved) => {
        if (saved.length > 0) {
          setOffer({
            sessionId: session.sessionId,
            serverId: session.server.id,
            serverName: session.server.name,
            count: saved.length,
          });
        }
      });
    }
  }, [sessions]);

  return {
    offer,
    later: () => {
      setOffer(null);
    },
    resume: () => {
      if (offer) {
        void api.resumeSavedTransfers(offer.sessionId).then(onResumed);
      }
      setOffer(null);
    },
    discard: () => {
      if (offer) {
        void api.discardSavedTransfers(offer.serverId);
      }
      setOffer(null);
    },
  };
}
