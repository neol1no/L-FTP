import { ConfirmDialog } from "../../components/ConfirmDialog/ConfirmDialog";
import { Dialog } from "../../components/Dialog/Dialog";
import { MessageDialog } from "../../components/MessageDialog/MessageDialog";
import type { Encryption } from "../../lib/workspace";
import { CertificatePrompt } from "./CertificatePrompt";
import { ConnectPalette } from "./ConnectPalette";
import { PasswordPrompt } from "./PasswordPrompt";
import { ServerDialog } from "./ServerDialog";
import type { ConnectionFlowApi } from "./useConnectionFlow";
import type { ConnectionsApi } from "./useConnections";

interface ConnectionDialogsProps {
  connections: ConnectionsApi;
  flow: ConnectionFlowApi;
  defaultEncryption: Encryption;
}

/** Shows whichever step of connecting to a server is current. */
export function ConnectionDialogs({
  connections,
  flow,
  defaultEncryption,
}: ConnectionDialogsProps) {
  const { connecting, connectError, certificateRequest } = connections;
  const step = flow.flow;

  if (certificateRequest) {
    return (
      <CertificatePrompt
        certificate={certificateRequest.certificate}
        busy={connecting}
        onTrust={() => void connections.trustCertificate()}
        onCancel={connections.cancelCertificate}
      />
    );
  }

  switch (step?.kind) {
    case "palette":
      return (
        <ConnectPalette
          servers={connections.servers}
          connecting={connecting}
          error={connectError}
          onConnect={flow.connectTo}
          onEdit={(server) => {
            flow.openForm(server);
          }}
          onDelete={flow.askToDelete}
          onNew={() => {
            flow.openForm(null);
          }}
          onQuick={(host) => {
            flow.openForm(null, true, host);
          }}
          onClose={flow.close}
        />
      );
    case "form":
      return (
        <ServerDialog
          server={step.server}
          quick={step.quick}
          defaults={{ encryption: defaultEncryption, host: step.host }}
          onSubmit={(input, password) =>
            flow.submitForm(input, password, step.quick)
          }
          onClose={flow.close}
        />
      );
    case "password":
      return (
        <Dialog title="Enter password" onClose={flow.close}>
          <PasswordPrompt
            server={step.server}
            busy={connecting}
            error={connectError}
            onSubmit={(password) => void flow.run(step.server, password)}
            onCancel={flow.close}
          />
        </Dialog>
      );
    case "plain":
      return (
        <ConfirmDialog
          title="Connect without encryption?"
          message={`${step.server.name} uses plain FTP. Your password and files travel in the clear, and anyone on the network path can read them.`}
          confirmLabel="Connect"
          destructive
          busy={false}
          onConfirm={() => {
            flow.proceed(step.server);
          }}
          onCancel={flow.close}
        />
      );
    case "delete":
      return (
        <ConfirmDialog
          title={`Delete ${step.server.name}?`}
          message="The saved server and its password are removed from this computer. Files on the server are not touched."
          confirmLabel="Delete"
          destructive
          busy={false}
          onConfirm={() => void flow.remove(step.server)}
          onCancel={flow.close}
        />
      );
    case undefined:
      return connectError ? (
        <MessageDialog
          title="Could not connect"
          message={connectError}
          onClose={connections.clearConnectError}
        />
      ) : null;
  }
}
