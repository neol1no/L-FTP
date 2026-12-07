//! Reaching a server through a SOCKS5 or HTTP proxy. The server name is sent
//! to the proxy, so it is looked up on the proxy's side.

use std::time::Duration;

use serde::{Deserialize, Serialize};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;
use tokio::time::timeout;

use crate::error::AppError;

const STEP_TIMEOUT: Duration = Duration::from_secs(15);
const MAX_HEADER_BYTES: usize = 8 * 1024;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum ProxyKind {
    #[default]
    None,
    Socks5,
    Http,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Proxy {
    pub kind: ProxyKind,
    pub host: String,
    pub port: u16,
}

impl Proxy {
    pub fn validate(&self) -> Result<(), AppError> {
        if self.kind == ProxyKind::None {
            return Ok(());
        }
        let bad_host = self.host.is_empty()
            || self.host.len() > 253
            || self
                .host
                .chars()
                .any(|c| c.is_whitespace() || c.is_control() || c == '/');
        if bad_host || self.port == 0 {
            return Err(AppError::InvalidInput(
                "Enter the proxy address and a port from 1 to 65535.".into(),
            ));
        }
        Ok(())
    }
}

fn proxy_error(reason: &str) -> AppError {
    AppError::Network(format!("The proxy refused the connection: {reason}."))
}

async fn step<T>(
    work: impl std::future::Future<Output = std::io::Result<T>>,
) -> Result<T, AppError> {
    match timeout(STEP_TIMEOUT, work).await {
        Ok(Ok(value)) => Ok(value),
        Ok(Err(error)) => Err(AppError::Network(error.to_string())),
        Err(_) => Err(AppError::Network(
            "The proxy did not answer in time.".into(),
        )),
    }
}

/// Opens a connection to `host:port`, through the proxy when one is set.
pub async fn connect(proxy: Option<&Proxy>, host: &str, port: u16) -> Result<TcpStream, AppError> {
    let unreachable = || AppError::Unreachable {
        host: host.to_string(),
        port,
    };
    let Some(proxy) = proxy.filter(|proxy| proxy.kind != ProxyKind::None) else {
        return match timeout(STEP_TIMEOUT, TcpStream::connect((host, port))).await {
            Ok(Ok(stream)) => Ok(stream),
            _ => Err(unreachable()),
        };
    };
    let mut stream = match timeout(
        STEP_TIMEOUT,
        TcpStream::connect((proxy.host.as_str(), proxy.port)),
    )
    .await
    {
        Ok(Ok(stream)) => stream,
        _ => {
            return Err(AppError::Unreachable {
                host: proxy.host.clone(),
                port: proxy.port,
            })
        }
    };
    match proxy.kind {
        ProxyKind::Socks5 => socks5(&mut stream, host, port).await?,
        ProxyKind::Http => http_connect(&mut stream, host, port).await?,
        ProxyKind::None => {}
    }
    Ok(stream)
}

async fn socks5(stream: &mut TcpStream, host: &str, port: u16) -> Result<(), AppError> {
    let name = host.as_bytes();
    let length =
        u8::try_from(name.len()).map_err(|_| proxy_error("the server name is too long"))?;
    step(stream.write_all(&[5, 1, 0])).await?;
    let mut choice = [0_u8; 2];
    step(stream.read_exact(&mut choice)).await?;
    if choice != [5, 0] {
        return Err(proxy_error("it needs a login, which is not supported"));
    }
    let mut request = vec![5, 1, 0, 3, length];
    request.extend_from_slice(name);
    request.extend_from_slice(&port.to_be_bytes());
    step(stream.write_all(&request)).await?;
    let mut head = [0_u8; 4];
    step(stream.read_exact(&mut head)).await?;
    if head[0] != 5 || head[1] != 0 {
        return Err(proxy_error("it could not reach the server"));
    }
    let rest = match head[3] {
        1 => 4 + 2,
        4 => 16 + 2,
        3 => {
            let mut size = [0_u8; 1];
            step(stream.read_exact(&mut size)).await?;
            usize::from(size[0]) + 2
        }
        _ => return Err(proxy_error("it sent an answer that is not understood")),
    };
    let mut skipped = vec![0_u8; rest];
    step(stream.read_exact(&mut skipped)).await?;
    Ok(())
}

async fn http_connect(stream: &mut TcpStream, host: &str, port: u16) -> Result<(), AppError> {
    let request = format!("CONNECT {host}:{port} HTTP/1.1\r\nHost: {host}:{port}\r\n\r\n");
    step(stream.write_all(request.as_bytes())).await?;
    let mut answer = Vec::new();
    let mut byte = [0_u8; 1];
    while !answer.ends_with(b"\r\n\r\n") {
        if answer.len() >= MAX_HEADER_BYTES {
            return Err(proxy_error("its answer was too long"));
        }
        step(stream.read_exact(&mut byte)).await?;
        answer.push(byte[0]);
    }
    let first_line = String::from_utf8_lossy(&answer);
    let status = first_line.split_whitespace().nth(1).unwrap_or_default();
    if status == "200" {
        Ok(())
    } else {
        Err(proxy_error(&format!("it answered {status}")))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::net::TcpListener;

    /// A proxy that accepts one connection, checks the request and lets the
    /// bytes "hello" through as the server's answer.
    async fn fake_proxy(kind: ProxyKind) -> u16 {
        let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind");
        let port = listener.local_addr().expect("addr").port();
        tokio::spawn(async move {
            let (mut socket, _) = listener.accept().await.expect("accept");
            match kind {
                ProxyKind::Socks5 => {
                    let mut greeting = [0_u8; 3];
                    socket.read_exact(&mut greeting).await.expect("greeting");
                    socket.write_all(&[5, 0]).await.expect("choice");
                    let mut head = [0_u8; 5];
                    socket.read_exact(&mut head).await.expect("head");
                    assert_eq!(&head[..4], &[5, 1, 0, 3]);
                    let mut rest = vec![0_u8; usize::from(head[4]) + 2];
                    socket.read_exact(&mut rest).await.expect("name");
                    assert_eq!(&rest[..usize::from(head[4])], b"files.example.test");
                    socket
                        .write_all(&[5, 0, 0, 1, 0, 0, 0, 0, 0, 0])
                        .await
                        .expect("reply");
                }
                _ => {
                    let mut seen = Vec::new();
                    let mut byte = [0_u8; 1];
                    while !seen.ends_with(b"\r\n\r\n") {
                        socket.read_exact(&mut byte).await.expect("read");
                        seen.push(byte[0]);
                    }
                    let text = String::from_utf8(seen).expect("utf8");
                    assert!(text.starts_with("CONNECT files.example.test:22 HTTP/1.1"));
                    socket
                        .write_all(b"HTTP/1.1 200 Connection established\r\n\r\n")
                        .await
                        .expect("reply");
                }
            }
            socket.write_all(b"hello").await.expect("hello");
        });
        port
    }

    async fn through(kind: ProxyKind) -> Vec<u8> {
        let port = fake_proxy(kind).await;
        let proxy = Proxy {
            kind,
            host: "127.0.0.1".into(),
            port,
        };
        let mut stream = connect(Some(&proxy), "files.example.test", 22)
            .await
            .expect("connect");
        let mut hello = [0_u8; 5];
        stream.read_exact(&mut hello).await.expect("hello");
        hello.to_vec()
    }

    #[tokio::test]
    async fn reaches_the_server_through_socks5() {
        assert_eq!(through(ProxyKind::Socks5).await, b"hello");
    }

    #[tokio::test]
    async fn reaches_the_server_through_an_http_proxy() {
        assert_eq!(through(ProxyKind::Http).await, b"hello");
    }

    #[test]
    fn a_proxy_needs_an_address_and_a_port() {
        let proxy = |host: &str, port| Proxy {
            kind: ProxyKind::Socks5,
            host: host.into(),
            port,
        };
        assert!(proxy("127.0.0.1", 1080).validate().is_ok());
        assert!(proxy("", 1080).validate().is_err());
        assert!(proxy("bad host", 1080).validate().is_err());
        assert!(proxy("127.0.0.1", 0).validate().is_err());
        assert!(Proxy::default().validate().is_ok());
    }
}
