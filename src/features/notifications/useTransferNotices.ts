import { useEffect, useRef, useState } from "react";
import type { TransferInfo } from "../../lib/api";
import { newNotices, type Notice } from "../../lib/transferNotices";

const VISIBLE_MS = 4500;

/** Short messages when transfers finish or fail, gone after a few seconds. */
export function useTransferNotices(
  transfers: readonly TransferInfo[],
  enabled: boolean,
) {
  const [notices, setNotices] = useState<readonly Notice[]>([]);
  const seen = useRef(new Map<number, TransferInfo["status"]>());
  const counter = useRef(0);

  useEffect(() => {
    const fresh = enabled ? newNotices(seen.current, transfers) : [];
    seen.current = new Map(
      transfers.map((transfer) => [transfer.id, transfer.status]),
    );
    if (fresh.length === 0) {
      return;
    }
    const added = fresh.map((notice) => ({
      ...notice,
      id: (counter.current += 1),
    }));
    setNotices((current) => [...current, ...added].slice(-4));
    const timer = setTimeout(() => {
      setNotices((current) =>
        current.filter((notice) => !added.some(({ id }) => id === notice.id)),
      );
    }, VISIBLE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [transfers, enabled]);

  return {
    notices,
    dismiss: (id: number) => {
      setNotices((current) => current.filter((notice) => notice.id !== id));
    },
  };
}
