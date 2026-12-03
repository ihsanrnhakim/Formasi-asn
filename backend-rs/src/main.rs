mod models;
mod scraper;
mod server;

use std::env;
use std::path::PathBuf;

fn resolve_root_dir() -> PathBuf {
    let cwd = env::current_dir().unwrap_or_else(|_| PathBuf::from("."));
    if cwd.join("data").exists() {
        return cwd;
    }
    if let Some(parent) = cwd.parent() {
        if parent.join("data").exists() {
            return parent.to_path_buf();
        }
    }
    cwd
}

#[tokio::main]
async fn main() {
    let args: Vec<String> = env::args().collect();
    let root_dir = resolve_root_dir();

    if args.iter().any(|a| a == "scrape" || a == "--scrape") {
        scraper::run_scrape_all(&root_dir).await;
        return;
    }

    let port: u16 = env::var("PORT")
        .ok()
        .and_then(|s| s.parse().ok())
        .unwrap_or(3001);

    server::run_server(root_dir, port).await;
}
