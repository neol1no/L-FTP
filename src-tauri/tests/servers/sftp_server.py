"""Local SFTP server for integration tests. Uses dummy credentials only.

Prints "READY <port> <host key sha256> <client key file>" on stdout once it
accepts connections. The client key file holds a private key that may log in
without a password.
"""

import argparse
import asyncio
import hashlib
import os
import sys

import asyncssh

USER = "demo"
PASSWORD = "demo-pass"


class Server(asyncssh.SSHServer):
    def password_auth_supported(self):
        return True

    def validate_password(self, username, password):
        return username == USER and password == PASSWORD

    def public_key_auth_supported(self):
        return True


async def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", required=True)
    parser.add_argument("--keys", required=True, help="folder for the client key")
    arguments = parser.parse_args()

    host_key = asyncssh.generate_private_key("ssh-ed25519")
    client_key = asyncssh.generate_private_key("ssh-ed25519")
    key_file = os.path.join(arguments.keys, "client_key")
    client_key.write_private_key(key_file)
    authorized = os.path.join(arguments.keys, "authorized_keys")
    client_key.write_public_key(authorized + ".pub")
    with open(authorized, "wb") as handle:
        handle.write(client_key.export_public_key())

    root = os.fsencode(arguments.root)
    server = await asyncssh.listen(
        "127.0.0.1",
        0,
        server_host_keys=[host_key],
        server_factory=Server,
        authorized_client_keys=authorized,
        sftp_factory=lambda chan: asyncssh.SFTPServer(chan, chroot=root),
    )
    port = server.sockets[0].getsockname()[1]
    fingerprint = ":".join(
        f"{byte:02X}" for byte in hashlib.sha256(host_key.public_data).digest()
    )
    print(f"READY {port} {fingerprint} {key_file}", flush=True)
    await server.wait_closed()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        sys.exit(0)
