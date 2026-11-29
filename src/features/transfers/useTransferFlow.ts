import { useCallback, useState } from "react";
import {
  api,
  type EntrySpec,
  type ExistingFilePolicy,
  type PlanSummary,
  type Resolution,
  type TransferDirection,
} from "../../lib/api";
import { resolutionsFor } from "../../lib/existingFile";

export interface TransferRequest {
  sessionId: string;
  direction: TransferDirection;
  sourceFolder: string;
  targetFolder: string;
  entries: EntrySpec[];
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}

/** Plans a transfer, asks about conflicts when there are any, then queues it. */
export function useTransferFlow(existingFile: ExistingFilePolicy) {
  const [pending, setPending] = useState<PlanSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const begin = useCallback(
    async (request: TransferRequest) => {
      setBusy(true);
      try {
        const plan = await api.planTransfer(
          request.sessionId,
          request.direction,
          request.sourceFolder,
          request.targetFolder,
          request.entries,
        );
        if (plan.fileCount === 0) {
          await api.discardTransferPlan(plan.planId);
          setProblem("There are no files to transfer in that selection.");
        } else if (plan.conflicts.length === 0) {
          await api.startTransferPlan(plan.planId, []);
        } else {
          const answers = resolutionsFor(existingFile, plan.conflicts.length);
          if (answers) {
            await api.startTransferPlan(plan.planId, answers);
          } else {
            setPending(plan);
          }
        }
      } catch (error) {
        setProblem(messageOf(error));
      } finally {
        setBusy(false);
      }
    },
    [existingFile],
  );

  const resolve = useCallback(
    async (resolutions: Resolution[]) => {
      if (!pending) {
        return;
      }
      setBusy(true);
      try {
        await api.startTransferPlan(pending.planId, resolutions);
      } catch (error) {
        setProblem(messageOf(error));
      } finally {
        setPending(null);
        setBusy(false);
      }
    },
    [pending],
  );

  const cancel = useCallback(() => {
    if (pending) {
      void api.discardTransferPlan(pending.planId);
    }
    setPending(null);
  }, [pending]);

  return {
    pending,
    busy,
    problem,
    begin,
    resolve,
    cancel,
    dismissProblem: () => {
      setProblem(null);
    },
  };
}
