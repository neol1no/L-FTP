"""Local FTP server for integration tests. Uses dummy credentials only.

Prints "READY <port> <sha256 fingerprint>" on stdout once it accepts
connections. The fingerprint is empty when TLS is off.
"""

import argparse
import datetime
import hashlib
import ipaddress
import os
import sys
import tempfile

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.x509.oid import NameOID
from pyftpdlib.authorizers import DummyAuthorizer
from pyftpdlib.handlers import FTPHandler, TLS_FTPHandler, ThrottledDTPHandler
from pyftpdlib.servers import FTPServer

USER = "demo"
PASSWORD = "demo-pass"
PERMISSIONS = "elradfmwMT"


def make_certificate(directory):
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "localhost")])
    now = datetime.datetime.now(datetime.timezone.utc)
    certificate = (
        x509.CertificateBuilder()
        .subject_name(name)
        .issuer_name(name)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now - datetime.timedelta(days=1))
        .not_valid_after(now + datetime.timedelta(days=30))
        .add_extension(
            x509.SubjectAlternativeName(
                [
                    x509.DNSName("localhost"),
                    x509.IPAddress(ipaddress.ip_address("127.0.0.1")),
                ]
            ),
            critical=False,
        )
        .sign(key, hashes.SHA256())
    )
    path = os.path.join(directory, "server.pem")
    with open(path, "wb") as handle:
        handle.write(
            key.private_bytes(
                serialization.Encoding.PEM,
                serialization.PrivateFormat.TraditionalOpenSSL,
                serialization.NoEncryption(),
            )
        )
        handle.write(certificate.public_bytes(serialization.Encoding.PEM))
    der = certificate.public_bytes(serialization.Encoding.DER)
    fingerprint = ":".join(f"{byte:02X}" for byte in hashlib.sha256(der).digest())
    return path, fingerprint


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", required=True)
    parser.add_argument("--tls", action="store_true")
    parser.add_argument("--no-mlsd", action="store_true")
    parser.add_argument("--max-connections", type=int, default=256)
    parser.add_argument("--no-rest", action="store_true")
    parser.add_argument("--no-epsv", action="store_true")
    parser.add_argument("--no-size", action="store_true")
    parser.add_argument("--throttle", type=int, default=0, help="KB per second")
    arguments = parser.parse_args()

    authorizer = DummyAuthorizer()
    authorizer.add_user(USER, PASSWORD, arguments.root, perm=PERMISSIONS)

    fingerprint = ""
    if arguments.tls:
        handler = TLS_FTPHandler
        directory = tempfile.mkdtemp()
        handler.certfile, fingerprint = make_certificate(directory)
        handler.tls_control_required = True
        handler.tls_data_required = True
    else:
        handler = FTPHandler
    handler.authorizer = authorizer
    handler.passive_ports = None
    if arguments.no_mlsd:
        handler.proto_cmds = {
            name: spec
            for name, spec in handler.proto_cmds.items()
            if name not in ("MLSD", "MLST")
        }

    if arguments.no_size:
        handler.proto_cmds = {
            name: spec for name, spec in handler.proto_cmds.items() if name != "SIZE"
        }
    if arguments.no_epsv:
        handler.proto_cmds = {
            name: spec for name, spec in handler.proto_cmds.items() if name != "EPSV"
        }
    if arguments.no_rest:
        handler.proto_cmds = {
            name: spec for name, spec in handler.proto_cmds.items() if name != "REST"
        }
    if arguments.throttle and not arguments.tls:
        ThrottledDTPHandler.read_limit = arguments.throttle * 1024
        ThrottledDTPHandler.write_limit = arguments.throttle * 1024
        handler.dtp_handler = ThrottledDTPHandler

    server = FTPServer(("127.0.0.1", 0), handler)
    server.max_cons = arguments.max_connections
    port = server.socket.getsockname()[1]
    print(f"READY {port} {fingerprint}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == "__main__":
    sys.exit(main())
