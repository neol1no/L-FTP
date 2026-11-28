import { Button } from "../../components/Button/Button";
import { downloadPercent } from "../../lib/updateProgress";
import styles from "./UpdateBanner.module.css";
import type { UpdatesApi } from "./useUpdates";

interface UpdateBannerProps {
  updates: UpdatesApi;
}

export function UpdateBanner({ updates }: UpdateBannerProps) {
  if (!updates.bannerVisible) {
    return null;
  }
  const installing = updates.phase === "installing";
  const percent = updates.progress
    ? downloadPercent(updates.progress.downloaded, updates.progress.total)
    : null;

  return (
    <div className={styles.banner} role="status">
      <span className={styles.text}>
        {installing
          ? `Installing L-FTP ${updates.status?.version ?? ""}${percent === null ? "…" : `, ${String(percent)}%`}`
          : `L-FTP ${updates.status?.version ?? ""} is available.`}
      </span>
      {installing ? null : (
        <>
          <Button variant="primary" onClick={() => void updates.install()}>
            Install and restart
          </Button>
          <Button onClick={updates.dismiss}>Later</Button>
        </>
      )}
    </div>
  );
}
