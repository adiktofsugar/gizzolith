use std::{collections::BTreeMap, error::Error as StdError, time::Duration};

use reqwest::{Certificate, Client, Response, header::HeaderMap, redirect::Policy};
use serde::{Deserialize, Serialize};

use crate::{Error, Result};

const USER_AGENT: &str = "Mozilla/5.0 (compatible; feed-reader)";
/// The limit that browsers use.
const MAX_REDIRECTS: usize = 20;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteRequest {
    pub url: String,
    #[serde(default)]
    pub headers: BTreeMap<String, String>,
    /// Covers the whole download.
    pub timeout_ms: u64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteDetails {
    pub status: u16,
    /// Names are lowercase.
    pub headers: BTreeMap<String, String>,
    /// The URL after redirects.
    pub final_url: String,
}

pub struct FetchedSite {
    pub details: SiteDetails,
    pub body: Vec<u8>,
}

/// Without it, creating any `reqwest` client panics.
pub fn install_tls_provider() {
    // Fails when it's already installed, which is just as good.
    #[expect(deprecated, reason = "it lacks post-quantum algorithms, but the default one is hard to cross-compile")]
    let _ = rustls::crypto::ring::default_provider().install_default();
}

pub struct SiteFetcher {
    client: Client,
}

impl SiteFetcher {
    pub fn new() -> Result<Self> {
        install_tls_provider();
        // Android's own certificates can only be reached through Java.
        let root_certificates = webpki_root_certs::TLS_SERVER_ROOT_CERTS
            .iter()
            .map(|certificate| Certificate::from_der(certificate))
            .collect::<reqwest::Result<Vec<_>>>()
            .map_err(describe_failure)?;
        let client = Client::builder()
            .user_agent(USER_AGENT)
            .redirect(Policy::limited(MAX_REDIRECTS))
            .tls_certs_only(root_certificates)
            .build()
            .map_err(describe_failure)?;
        Ok(Self { client })
    }

    pub async fn fetch(&self, request: SiteRequest) -> Result<FetchedSite> {
        self.download(request).await.map_err(describe_failure)
    }

    async fn download(&self, SiteRequest { url, headers, timeout_ms }: SiteRequest) -> reqwest::Result<FetchedSite> {
        let mut request = self.client.get(url).timeout(Duration::from_millis(timeout_ms));
        for (name, value) in headers {
            request = request.header(name, value);
        }
        let response = request.send().await?;
        let details = describe_response(&response);
        let body = response.bytes().await?.to_vec();
        Ok(FetchedSite { details, body })
    }
}

fn describe_response(response: &Response) -> SiteDetails {
    SiteDetails {
        status: response.status().as_u16(),
        headers: join_headers(response.headers()),
        final_url: response.url().to_string(),
    }
}

fn join_headers(headers: &HeaderMap) -> BTreeMap<String, String> {
    let mut joined: BTreeMap<String, String> = BTreeMap::new();
    for (name, value) in headers {
        // Header bytes are Latin-1, whose codes are the same in Unicode.
        let text: String = value.as_bytes().iter().copied().map(char::from).collect();
        joined.entry(name.to_string()).and_modify(|existing| *existing = format!("{existing}, {text}")).or_insert(text);
    }
    joined
}

fn describe_failure(error: reqwest::Error) -> Error {
    if error.is_timeout() {
        return Error::Fetch("The site took too long to answer".to_owned());
    }
    // The outer errors only say that the request failed. The innermost has the reason.
    let mut reason: &dyn StdError = &error;
    while let Some(source) = reason.source() {
        reason = source;
    }
    Error::Fetch(reason.to_string())
}
