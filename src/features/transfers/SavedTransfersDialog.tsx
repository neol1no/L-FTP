import { Button } from "../../components/Button/Button";
import { Dialog } from "../../components/Dialog/Dialog";
import type { SavedTransfersOffer } from "./useSavedTransfers";

interface SavedTransfersDialogProps {
  offer: SavedTransfersOffer;
  onResume: () => void;
  onDiscard: () => void;
  onLater: () => void;
}

export function SavedTransfersDialog({
  offer,
  onResume,
  onDiscard,
  onLater,
}: SavedTransfersDialogProps) {
  const noun = offer.count === 1 ? "transfer" : "transfers";
  return (
    <Dialog
      title="Unfinished transfers"
      onClose={onLater}
      width={440}
      footer={
        <>
          <Button onClick={onLater}>Later</Button>
          <Button onClick={onDiscard}>Discard</Button>
          <Button variant="primary" onClick={onResume}>
            Resume
          </Button>
        </>
      }
    >
      <p>
        {String(offer.count)} {noun} with {offer.serverName} did not finish last
        time. Resume them now?
      </p>
    </Dialog>
  );
}
