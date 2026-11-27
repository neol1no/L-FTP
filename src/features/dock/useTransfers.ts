import { listen } from "@tauri-apps/api/event";
import { useCallback, useEffect, useState } from "react";
import { api, type ProgressUpdate, type TransferInfo } from "../../lib/api";
import { applyProgress, upsertTransfer } from "../../lib/transfers";

/**
 * The transfer list, kept current by the backend's events. `finishedCount`
 * goes up whenever a transfer completes, so panes know to reload.
 */
export function useTransfers() {
  const [transfers, setTransfers] = useState<readonly TransferInfo[]>([]);
  const [finishedCount, setFinishedCount] = useState(0);

  useEffect(() => {
    void api.listTransfers().then((current) => {
      setTransfers(current.filter((info) => info.status !== "cancelled"));
    });
    const unlisteners = [
      listen<TransferInfo>("transfer-updated", ({ payload }) => {
        setTransfers((current) => upsertTransfer(current, payload));
        if (payload.status === "done") {
          setFinishedCount((count) => count + 1);
        }
      }),
      listen<ProgressUpdate[]>("transfer-progress", ({ payload }) => {
        setTransfers((current) => applyProgress(current, payload));
      }),
    ];
    return () => {
      for (const unlisten of unlisteners) {
        void unlisten.then((stop) => {
          stop();
        });
      }
    };
  }, []);

  const clearFinished = useCallback(() => {
    void api.clearFinishedTransfers();
    setTransfers((current) =>
      current.filter(
        (info) => info.status !== "done" && info.status !== "cancelled",
      ),
    );
  }, []);

  return {
    transfers,
    finishedCount,
    pause: (id: number) => void api.pauseTransfer(id),
    resume: (id: number) => void api.resumeTransfer(id),
    cancel: (id: number) => void api.cancelTransfer(id),
    retry: (id: number) => void api.retryTransfer(id),
    pauseAll: () => void api.pauseAllTransfers(),
    resumeAll: () => void api.resumeAllTransfers(),
    clearFinished,
  };
}

export type TransfersApi = ReturnType<typeof useTransfers>;
