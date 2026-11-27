//! Certificate checking for FTPS.
//!
//! A certificate is accepted in exactly two cases: it chains to a root we
//! trust, or its SHA-256 fingerprint is the one the user pinned for this host
//! and port. Everything else is refused, and the details are kept so the user
//! can decide whether to pin it.

use std::sync::{Arc, Mutex};

use rustls::client::danger::{HandshakeSignatureValid, ServerCertVerified, ServerCertVerifier};
use rustls::client::WebPkiServerVerifier;
use rustls::crypto::{ring, CryptoProvider};
use rustls::pki_types::{CertificateDer, ServerName, UnixTime};
use rustls::{
    CertificateError, ClientConfig, DigitallySignedStruct, Error, RootCertStore, SignatureScheme,
};
use serde::Serialize;
use sha2::{Digest, Sha256};

use crate::error::AppError;

/// What the user sees when asked whether to trust a certificate.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CertificateInfo {
    pub host: String,
    pub port: u16,
    pub subject: String,
    pub issuer: String,
    /// Expiry as seconds since the Unix epoch.
    pub expires_at: i64,
    pub fingerprint_sha256: String,
    pub reason: String,
}

/// Colon-separated uppercase hex, the format other tools print.
pub fn fingerprint_sha256(certificate_der: &[u8]) -> String {
    Sha256::digest(certificate_der)
        .iter()
        .map(|byte| format!("{byte:02X}"))
        .collect::<Vec<_>>()
        .join(":")
}

pub fn describe_certificate(
    certificate_der: &[u8],
    host: &str,
    port: u16,
    reason: &str,
) -> CertificateInfo {
    let (subject, issuer, expires_at) = match x509_parser::parse_x509_certificate(certificate_der) {
        Ok((_, parsed)) => (
            parsed.subject().to_string(),
            parsed.issuer().to_string(),
            parsed.validity().not_after.timestamp(),
        ),
        Err(_) => ("Unreadable".to_string(), "Unreadable".to_string(), 0),
    };
    CertificateInfo {
        host: host.to_string(),
        port,
        subject,
        issuer,
        expires_at,
        fingerprint_sha256: fingerprint_sha256(certificate_der),
        reason: reason.to_string(),
    }
}

fn explain(error: &Error) -> &'static str {
    match error {
        Error::InvalidCertificate(CertificateError::UnknownIssuer) => {
            "It was not issued by an authority this app trusts."
        }
        Error::InvalidCertificate(
            CertificateError::NotValidForName | CertificateError::NotValidForNameContext { .. },
        ) => "It was issued for a different host name.",
        Error::InvalidCertificate(
            CertificateError::Expired | CertificateError::ExpiredContext { .. },
        ) => "It has expired.",
        Error::InvalidCertificate(
            CertificateError::NotValidYet | CertificateError::NotValidYetContext { .. },
        ) => "It is not valid yet.",
        _ => "It could not be verified.",
    }
}

/// Where a rejected certificate is left for the connection code to read.
pub type RejectedCertificate = Arc<Mutex<Option<CertificateInfo>>>;

#[derive(Debug)]
struct PinningVerifier {
    chain_verifier: Arc<WebPkiServerVerifier>,
    pinned_fingerprint: Option<String>,
    host: String,
    port: u16,
    rejected: RejectedCertificate,
}

impl ServerCertVerifier for PinningVerifier {
    fn verify_server_cert(
        &self,
        end_entity: &CertificateDer<'_>,
        intermediates: &[CertificateDer<'_>],
        server_name: &ServerName<'_>,
        ocsp_response: &[u8],
        now: UnixTime,
    ) -> Result<ServerCertVerified, Error> {
        if self.pinned_fingerprint.as_deref() == Some(fingerprint_sha256(end_entity).as_str()) {
            return Ok(ServerCertVerified::assertion());
        }
        let outcome = self.chain_verifier.verify_server_cert(
            end_entity,
            intermediates,
            server_name,
            ocsp_response,
            now,
        );
        if let Err(error) = &outcome {
            let info = describe_certificate(end_entity, &self.host, self.port, explain(error));
            if let Ok(mut slot) = self.rejected.lock() {
                *slot = Some(info);
            }
        }
        outcome
    }

    fn verify_tls12_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, Error> {
        self.chain_verifier
            .verify_tls12_signature(message, cert, dss)
    }

    fn verify_tls13_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        dss: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, Error> {
        self.chain_verifier
            .verify_tls13_signature(message, cert, dss)
    }

    fn supported_verify_schemes(&self) -> Vec<SignatureScheme> {
        self.chain_verifier.supported_verify_schemes()
    }
}

pub struct TlsTarget<'a> {
    pub host: &'a str,
    pub port: u16,
    pub pinned_fingerprint: Option<String>,
}

/// Builds the TLS settings for one connection. The same config is used for the
/// control and every data connection, so rustls can resume the control
/// session on data connections, which many servers require.
pub fn client_config(
    target: TlsTarget<'_>,
    rejected: RejectedCertificate,
) -> Result<Arc<ClientConfig>, AppError> {
    let provider = Arc::new(ring::default_provider());
    let roots = Arc::new(RootCertStore::from_iter(
        webpki_roots::TLS_SERVER_ROOTS.iter().cloned(),
    ));
    let chain_verifier = build_chain_verifier(roots, Arc::clone(&provider))?;
    let verifier = Arc::new(PinningVerifier {
        chain_verifier,
        pinned_fingerprint: target.pinned_fingerprint,
        host: target.host.to_string(),
        port: target.port,
        rejected,
    });
    let config = ClientConfig::builder_with_provider(provider)
        .with_safe_default_protocol_versions()
        .map_err(|error| AppError::Tls(error.to_string()))?
        // The verifier above still checks every certificate. It only adds the
        // user's pinned fingerprint as a second way to be trusted.
        .dangerous()
        .with_custom_certificate_verifier(verifier)
        .with_no_client_auth();
    Ok(Arc::new(config))
}

fn build_chain_verifier(
    roots: Arc<RootCertStore>,
    provider: Arc<CryptoProvider>,
) -> Result<Arc<WebPkiServerVerifier>, AppError> {
    WebPkiServerVerifier::builder_with_provider(roots, provider)
        .build()
        .map_err(|error| AppError::Tls(error.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use rcgen::{generate_simple_self_signed, CertifiedKey};

    fn self_signed(host: &str) -> CertificateDer<'static> {
        let CertifiedKey { cert, .. } =
            generate_simple_self_signed(vec![host.to_string()]).expect("certificate");
        cert.der().clone()
    }

    fn verifier(pinned: Option<String>) -> (PinningVerifier, RejectedCertificate) {
        let rejected = RejectedCertificate::default();
        let provider = Arc::new(ring::default_provider());
        let roots = Arc::new(RootCertStore::from_iter(
            webpki_roots::TLS_SERVER_ROOTS.iter().cloned(),
        ));
        let verifier = PinningVerifier {
            chain_verifier: build_chain_verifier(roots, provider).expect("verifier"),
            pinned_fingerprint: pinned,
            host: "files.test".to_string(),
            port: 21,
            rejected: Arc::clone(&rejected),
        };
        (verifier, rejected)
    }

    fn check(verifier: &PinningVerifier, certificate: &CertificateDer<'_>) -> Result<(), Error> {
        let name = ServerName::try_from("files.test").expect("name");
        verifier
            .verify_server_cert(certificate, &[], &name, &[], UnixTime::now())
            .map(|_| ())
    }

    #[test]
    fn fingerprint_is_colon_separated_uppercase_sha256() {
        assert_eq!(
            fingerprint_sha256(b"abc"),
            "BA:78:16:BF:8F:01:CF:EA:41:41:40:DE:5D:AE:22:23:B0:03:61:A3:96:17:7A:9C:B4:10:FF:61:F2:00:15:AD"
        );
    }

    #[test]
    fn rejects_an_unknown_certificate_and_records_it() {
        let certificate = self_signed("files.test");
        let (verifier, rejected) = verifier(None);

        assert!(check(&verifier, &certificate).is_err());

        let info = rejected.lock().expect("lock").clone().expect("recorded");
        assert_eq!(info.host, "files.test");
        assert_eq!(info.port, 21);
        assert_eq!(info.fingerprint_sha256, fingerprint_sha256(&certificate));
        assert!(info.expires_at > 0);
        assert!(!info.issuer.is_empty());
    }

    #[test]
    fn accepts_a_certificate_whose_fingerprint_is_pinned() {
        let certificate = self_signed("files.test");
        let (verifier, rejected) = verifier(Some(fingerprint_sha256(&certificate)));

        assert!(check(&verifier, &certificate).is_ok());
        assert!(rejected.lock().expect("lock").is_none());
    }

    #[test]
    fn rejects_when_the_certificate_changed_after_pinning() {
        let pinned = self_signed("files.test");
        let replacement = self_signed("files.test");
        let (verifier, rejected) = verifier(Some(fingerprint_sha256(&pinned)));

        assert!(check(&verifier, &replacement).is_err());
        let info = rejected.lock().expect("lock").clone().expect("recorded");
        assert_eq!(info.fingerprint_sha256, fingerprint_sha256(&replacement));
    }
}
