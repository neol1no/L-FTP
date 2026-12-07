import { Select } from "../../../components/Select/Select";
import { Switch } from "../../../components/Switch/Switch";
import type { ExistingFilePolicy } from "../../../lib/api";
import type { Encryption } from "../../../lib/workspace";
import { ProxyGroup } from "./ProxyGroup";
import { SettingRow } from "../SettingRow";
import { SettingsCard } from "../SettingsCard";
import { SettingsGroup } from "../SettingsGroup";
import type { SettingsApi } from "../useSettings";

const ENCRYPTION_OPTIONS: readonly { value: Encryption; label: string }[] = [
  { value: "ftps", label: "FTPS (explicit)" },
  { value: "plain", label: "Plain FTP" },
];

const KEEP_ALIVE_OPTIONS = [15, 30, 60, 120, 300].map((seconds) => ({
  value: seconds,
  label:
    seconds === 300 ? "Every 5 minutes" : `Every ${String(seconds)} seconds`,
}));

const PARALLEL_OPTIONS = [1, 2, 3, 4, 5, 6].map((count) => ({
  value: count,
  label: String(count),
}));

const SPEED_LIMIT_OPTIONS = [
  { value: 0, label: "No limit" },
  { value: 256, label: "256 KB/s" },
  { value: 512, label: "512 KB/s" },
  { value: 1024, label: "1 MB/s" },
  { value: 2048, label: "2 MB/s" },
  { value: 5120, label: "5 MB/s" },
  { value: 10240, label: "10 MB/s" },
];

const RETRY_OPTIONS = [0, 1, 2, 3, 5, 10].map((count) => ({
  value: count,
  label: count === 0 ? "Never" : `${String(count)} times`,
}));

const EXISTING_FILE_OPTIONS: readonly {
  value: ExistingFilePolicy;
  label: string;
}[] = [
  { value: "ask", label: "Ask every time" },
  { value: "overwrite", label: "Overwrite" },
  { value: "skip", label: "Skip" },
  { value: "keepBoth", label: "Keep both" },
];

export function GeneralPage({ settings }: { settings: SettingsApi }) {
  const { settings: current, update } = settings;
  return (
    <>
      <SettingsGroup title="Connections">
        <SettingsCard>
          <SettingRow
            title="Default encryption"
            description="Used for new servers. FTPS keeps your login and files encrypted."
          >
            <Select
              label="Default encryption"
              value={current.defaultEncryption}
              options={ENCRYPTION_OPTIONS}
              onChange={(defaultEncryption) =>
                void update({ defaultEncryption })
              }
            />
          </SettingRow>
          <SettingRow
            title="Reconnect automatically"
            description="Try again when a server drops the connection."
          >
            <Switch
              label="Reconnect automatically"
              checked={current.reconnectAutomatically}
              onChange={(reconnectAutomatically) =>
                void update({ reconnectAutomatically })
              }
            />
          </SettingRow>
          <SettingRow
            title="Keep connections alive"
            description="Send a small signal so idle servers do not disconnect you."
          >
            <Select
              label="Keep connections alive"
              value={current.keepAliveSeconds}
              options={KEEP_ALIVE_OPTIONS}
              onChange={(keepAliveSeconds) => void update({ keepAliveSeconds })}
            />
          </SettingRow>
        </SettingsCard>
      </SettingsGroup>

      <SettingsGroup title="Transfers">
        <SettingsCard>
          <SettingRow
            title="Parallel transfers"
            description="How many files upload or download at the same time."
          >
            <Select
              label="Parallel transfers"
              value={current.concurrentTransfers}
              options={PARALLEL_OPTIONS}
              onChange={(concurrentTransfers) =>
                void update({ concurrentTransfers })
              }
            />
          </SettingRow>
          <SettingRow
            title="When a file already exists"
            description="What to do when the destination has a file with the same name."
          >
            <Select
              label="When a file already exists"
              value={current.existingFile}
              options={EXISTING_FILE_OPTIONS}
              onChange={(existingFile) => void update({ existingFile })}
            />
          </SettingRow>
          <SettingRow
            title="Speed limit"
            description="The most all transfers together may use."
          >
            <Select
              label="Speed limit"
              value={current.speedLimitKbps}
              options={SPEED_LIMIT_OPTIONS}
              onChange={(speedLimitKbps) => void update({ speedLimitKbps })}
            />
          </SettingRow>
          <SettingRow
            title="Retry after a lost connection"
            description="How often a transfer starts again by itself before it is marked as failed."
          >
            <Select
              label="Retry after a lost connection"
              value={current.retryAttempts}
              options={RETRY_OPTIONS}
              onChange={(retryAttempts) => void update({ retryAttempts })}
            />
          </SettingRow>
          <SettingRow
            title="Resume interrupted transfers"
            description="Continue where a transfer stopped instead of starting over."
          >
            <Switch
              label="Resume interrupted transfers"
              checked={current.resumeTransfers}
              onChange={(resumeTransfers) => void update({ resumeTransfers })}
            />
          </SettingRow>
        </SettingsCard>
      </SettingsGroup>

      <ProxyGroup settings={settings} />

      <SettingsGroup title="Files">
        <SettingsCard>
          <SettingRow
            title="Show hidden files"
            description="List names that start with a dot. The eye button in each pane switches this too."
          >
            <Switch
              label="Show hidden files"
              checked={current.showHiddenFiles}
              onChange={(showHiddenFiles) => void update({ showHiddenFiles })}
            />
          </SettingRow>
        </SettingsCard>
      </SettingsGroup>

      <SettingsGroup title="Confirmations">
        <SettingsCard>
          <SettingRow
            title="Unencrypted connections"
            description="Ask before connecting with plain FTP, which sends your password in the clear."
          >
            <Switch
              label="Confirm unencrypted connections"
              checked={current.confirmUnencrypted}
              onChange={(confirmUnencrypted) =>
                void update({ confirmUnencrypted })
              }
            />
          </SettingRow>
          <SettingRow
            title="Deleting files"
            description="Ask before deleting files or folders, here or on a server."
          >
            <Switch
              label="Confirm deleting files"
              checked={current.confirmDelete}
              onChange={(confirmDelete) => void update({ confirmDelete })}
            />
          </SettingRow>
        </SettingsCard>
      </SettingsGroup>
    </>
  );
}
