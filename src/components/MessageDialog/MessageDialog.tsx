import { Button } from "../Button/Button";
import { Dialog } from "../Dialog/Dialog";
import styles from "./MessageDialog.module.css";

interface MessageDialogProps {
  title: string;
  message: string;
  onClose: () => void;
}

export function MessageDialog({ title, message, onClose }: MessageDialogProps) {
  return (
    <Dialog
      title={title}
      onClose={onClose}
      width={440}
      footer={
        <Button variant="primary" onClick={onClose}>
          OK
        </Button>
      }
    >
      <p className={styles.message} role="alert">
        {message}
      </p>
    </Dialog>
  );
}
