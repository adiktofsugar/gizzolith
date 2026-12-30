use std::{collections::BTreeMap, time::Duration};

use backend::{FetchedSite, Result, SiteFetcher, SiteRequest, frame};
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    net::TcpListener,
    time::sleep,
};

/// Answers every request with the same bytes, then keeps the connection open.
async fn serve(delay: Duration, answer: &'static str) -> String {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    tokio::spawn(async move {
        loop {
            let (mut connection, _) = listener.accept().await.unwrap();
            tokio::spawn(async move {
                let mut request = [0; 4096];
                while connection.read(&mut request).await.is_ok_and(|length| length > 0) {
                    sleep(delay).await;
                    connection.write_all(answer.as_bytes()).await.unwrap();
                }
            });
        }
    });
    format!("http://{address}/")
}

async fn fetch(url: &str, timeout_ms: u64) -> Result<FetchedSite> {
    let request = SiteRequest { url: url.to_owned(), headers: BTreeMap::new(), timeout_ms };
    SiteFetcher::new().unwrap().fetch(request).await
}

fn failure(result: Result<FetchedSite>) -> String {
    result.err().expect("the fetch should fail").to_string()
}

#[tokio::test]
async fn waits_as_long_as_the_timeout_allows() {
    let slow_site = serve(Duration::from_millis(300), "HTTP/1.1 200 OK\r\ncontent-length: 5\r\n\r\nHello").await;
    assert_eq!(failure(fetch(&slow_site, 100).await), "The site took too long to answer");
    assert_eq!(fetch(&slow_site, 5000).await.unwrap().body, b"Hello");
}

#[tokio::test]
async fn passes_on_the_sites_status_and_headers() {
    let answer = "HTTP/1.1 404 Not Found\r\nX-Site: yes\r\nVary: a\r\nVary: b\r\ncontent-length: 4\r\n\r\nGone";
    let site = serve(Duration::ZERO, answer).await;
    let FetchedSite { details, body } = fetch(&site, 5000).await.unwrap();
    assert_eq!(details.status, 404);
    assert_eq!(details.headers["x-site"], "yes");
    assert_eq!(details.headers["vary"], "a, b");
    assert_eq!(details.final_url, site);
    assert_eq!(body, b"Gone");
}

#[tokio::test]
async fn follows_redirects_and_says_where_they_led() {
    let target = serve(Duration::ZERO, "HTTP/1.1 200 OK\r\ncontent-length: 2\r\n\r\nHi").await;
    let answer = format!("HTTP/1.1 301 Moved\r\nlocation: {target}\r\ncontent-length: 0\r\n\r\n");
    let site = serve(Duration::ZERO, answer.leak()).await;
    assert_eq!(fetch(&site, 5000).await.unwrap().details.final_url, target);
}

#[tokio::test]
async fn fails_when_a_site_stalls_partway_through_rather_than_passing_off_part_of_it_as_whole() {
    let stalling_site = serve(Duration::ZERO, "HTTP/1.1 200 OK\r\ncontent-length: 5\r\n\r\nHel").await;
    assert_eq!(failure(fetch(&stalling_site, 300).await), "The site took too long to answer");
}

#[tokio::test]
async fn gives_a_reason_when_a_site_cant_be_reached() {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    drop(listener);
    let reason = failure(fetch(&format!("http://{address}/"), 5000).await);
    assert!(reason.contains("refused"), "{reason}");
}

#[test]
fn puts_the_details_in_front_of_the_contents() {
    let framed = frame(&true, &[7, 8]).unwrap();
    assert_eq!(framed, [&[4, 0, 0, 0], b"true".as_slice(), &[7, 8]].concat());
}
