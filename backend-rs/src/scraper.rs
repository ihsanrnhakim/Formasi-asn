use crate::models::*;
use chrono::Utc;
use futures::stream::{self, StreamExt};
use regex::Regex;
use reqwest::Client;
use scraper::{Html, Selector};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    collections::{BTreeSet, HashMap, HashSet},
    fs,
    path::Path,
    time::Duration,
};

const SSCASN_BASE: &str = "https://api-rekrutmen.bkn.go.id/portal/api";
const UA: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

#[derive(Deserialize)]
struct RegistryEntry {
    nama: String,
    kategori: String,
    #[serde(default)]
    urls: Vec<String>,
}

pub fn slugify(text: &str) -> String {
    let re = Regex::new(r"[^a-z0-9]+").unwrap();
    re.replace_all(&text.to_lowercase(), "-")
        .trim_matches('-')
        .to_string()
}

fn build_client(accept_invalid_certs: bool) -> Client {
    Client::builder()
        .user_agent(UA)
        .timeout(Duration::from_secs(30))
        .danger_accept_invalid_certs(accept_invalid_certs)
        .build()
        .expect("Failed to build HTTP client")
}

pub async fn run_scrape_all(root_dir: &Path) {
    let data_dir = root_dir.join("data");
    let raw_dir = data_dir.join("raw");
    fs::create_dir_all(&raw_dir).expect("Failed to create data/raw");

    let client = build_client(false);
    let client_insecure = build_client(true);

    println!("[Rust Scraper] Fetching SSCASN events...");
    let events_resp: Value = client
        .get(format!("{SSCASN_BASE}/event"))
        .send()
        .await
        .expect("Failed to fetch events")
        .json()
        .await
        .expect("Invalid events JSON");

    let events = events_resp["data"].as_array().cloned().unwrap_or_default();
    fs::write(
        raw_dir.join("events.json"),
        serde_json::to_string_pretty(&events).unwrap(),
    )
    .ok();

    let mut all_cpns_raw: Vec<Value> = Vec::new();
    let mut event_summaries: Vec<Value> = Vec::new();

    for ev in &events {
        let eid = ev["event_id"].as_str().unwrap_or_default();
        let ename = ev["nama_event"].as_str().unwrap_or_default();
        if eid.is_empty() {
            continue;
        }
        println!("[Rust Scraper] Fetching formasi for: {ename} ({eid})...");
        let spf_resp: Value = client
            .get(format!("{SSCASN_BASE}/spf/{eid}"))
            .send()
            .await
            .expect("Failed to fetch spf")
            .json()
            .await
            .expect("Invalid spf JSON");

        let rows = spf_resp["data"].as_array().cloned().unwrap_or_default();
        let mut total_kuota: i64 = 0;
        let mut jenis_counter: HashMap<String, i64> = HashMap::new();

        for r in &rows {
            let j = r["jumlah"].as_i64().unwrap_or(0);
            total_kuota += j;
            if let Some(jp) = r["jenis_pengadaan"].as_str() {
                *jenis_counter.entry(jp.to_string()).or_insert(0) += 1;
            }
            if r["jenis_pengadaan"].as_str() == Some("CPNS") {
                all_cpns_raw.push(r.clone());
            }
        }

        event_summaries.push(json!({
            "event_id": eid,
            "nama_event": ename,
            "total_formasi_rows": rows.len(),
            "total_kuota": total_kuota,
            "jenis_pengadaan": jenis_counter
        }));

        fs::write(
            raw_dir.join(format!("spf_{eid}.json")),
            serde_json::to_string(&rows).unwrap(),
        )
        .ok();
    }

    // Normalize CPNS records & build per-instansi aggregation
    struct InstAgg {
        nama: String,
        slug: String,
        total_formasi: i64,
        total_kuota: i64,
        jenis_formasi: HashMap<String, i64>,
        group_pendidikan: HashMap<String, i64>,
        jabatan_rows: HashMap<String, i64>,
        jabatan_kuota: HashMap<String, i64>,
        lokasi_kuota: HashMap<String, i64>,
        pmin: Vec<i64>,
        pmax: Vec<i64>,
        umin: Vec<i64>,
        umax: Vec<i64>,
        disabilitas_kuota: i64,
        butuh_str_rows: i64,
        persyaratan_seen: HashSet<String>,
        sample_persyaratan: Vec<String>,
    }

    let mut normalized_cpns: Vec<FormasiRecord> = Vec::with_capacity(all_cpns_raw.len());
    let mut inst_aggs: HashMap<String, InstAgg> = HashMap::new();

    for r in &all_cpns_raw {
        let inst_name = r["instansi"].as_str().unwrap_or("").trim().to_string();
        if inst_name.is_empty() {
            continue;
        }
        let jumlah = r["jumlah"].as_i64().unwrap_or(0);
        let jf = r["jenis_formasi"].as_str().unwrap_or("UMUM").trim().to_string();
        let gp = r["group_pendidikan"].as_str().unwrap_or("Lainnya").trim().to_string();
        let jabatan = r["nama_jabatan"].as_str().unwrap_or("").trim().to_string();
        let lokasi = r["lokasi_formasi"].as_str().unwrap_or("").trim().to_string();

        let is_dis_flag = match &r["is_disabilitas"] {
            Value::String(s) => s == "1",
            Value::Number(n) => n.as_i64() == Some(1),
            _ => false,
        };
        let is_disabilitas = is_dis_flag || jf.to_uppercase().contains("DISABILITAS");

        let is_butuh_str = match &r["is_butuh_str"] {
            Value::String(s) => s == "1",
            Value::Number(n) => n.as_i64() == Some(1),
            _ => false,
        };

        let pmin = r["penghasilan_min"].as_i64();
        let pmax = r["penghasilan_max"].as_i64();
        let umin = r["usia_min"].as_i64();
        let umax = r["usia_max"].as_i64();

        let mut req_list = Vec::new();
        if let Some(arr) = r["persyaratan"].as_array() {
            for p in arr {
                let pname = p["nama"].as_str().unwrap_or("").trim().to_string();
                if !pname.is_empty() {
                    req_list.push(PersyaratanItem {
                        nama: pname,
                        mandatory: p["mandatory"].as_i64().unwrap_or(1),
                        jenis_formasi_nama: p["jenis_formasi_nama"].as_str().map(|s| s.to_string()),
                    });
                }
            }
        }

        let slug = slugify(&inst_name);
        normalized_cpns.push(FormasiRecord {
            id: r["id"].as_str().unwrap_or_default().to_string(),
            instansi: inst_name.clone(),
            instansi_slug: slug.clone(),
            jenis_pengadaan: r["jenis_pengadaan"].as_str().map(|s| s.to_string()),
            jenis_formasi: jf.clone(),
            jabatan_kode: r["jabatan_kode"].as_str().map(|s| s.to_string()),
            nama_jabatan: jabatan.clone(),
            group_pendidikan: gp.clone(),
            nama_pendidikan: r["nama_pendidikan"].as_str().unwrap_or("").trim().to_string(),
            lokasi_formasi: lokasi.clone(),
            is_disabilitas,
            is_butuh_str,
            jumlah,
            usia_min: umin,
            usia_max: umax,
            jobdesc: r["jobdesc"].as_str().unwrap_or("").trim().to_string(),
            penghasilan_min: pmin,
            penghasilan_max: pmax,
            persyaratan: req_list.clone(),
            search_blob: String::new(),
        });

        let agg = inst_aggs.entry(inst_name.clone()).or_insert_with(|| InstAgg {
            nama: inst_name,
            slug,
            total_formasi: 0,
            total_kuota: 0,
            jenis_formasi: HashMap::new(),
            group_pendidikan: HashMap::new(),
            jabatan_rows: HashMap::new(),
            jabatan_kuota: HashMap::new(),
            lokasi_kuota: HashMap::new(),
            pmin: Vec::new(),
            pmax: Vec::new(),
            umin: Vec::new(),
            umax: Vec::new(),
            disabilitas_kuota: 0,
            butuh_str_rows: 0,
            persyaratan_seen: HashSet::new(),
            sample_persyaratan: Vec::new(),
        });

        agg.total_formasi += 1;
        agg.total_kuota += jumlah;
        *agg.jenis_formasi.entry(jf).or_insert(0) += jumlah;
        for g in gp.split('|').map(|s| s.trim()).filter(|s| !s.is_empty()) {
            *agg.group_pendidikan.entry(g.to_string()).or_insert(0) += jumlah;
        }
        if !jabatan.is_empty() {
            *agg.jabatan_rows.entry(jabatan.clone()).or_insert(0) += 1;
            *agg.jabatan_kuota.entry(jabatan).or_insert(0) += jumlah;
        }
        if !lokasi.is_empty() {
            let top_loc = lokasi.split('|').next().unwrap_or(&lokasi).trim().to_string();
            *agg.lokasi_kuota.entry(top_loc).or_insert(0) += jumlah;
        }
        if let Some(v) = pmin.filter(|&x| x > 0) {
            agg.pmin.push(v);
        }
        if let Some(v) = pmax.filter(|&x| x > 0) {
            agg.pmax.push(v);
        }
        if let Some(v) = umin {
            agg.umin.push(v);
        }
        if let Some(v) = umax {
            agg.umax.push(v);
        }
        if is_disabilitas {
            agg.disabilitas_kuota += jumlah;
        }
        if is_butuh_str {
            agg.butuh_str_rows += 1;
        }
        for p in &req_list {
            if agg.sample_persyaratan.len() < 15 && agg.persyaratan_seen.insert(p.nama.clone()) {
                agg.sample_persyaratan.push(p.nama.clone());
            }
        }
    }

    let total_cpns_kuota: i64 = normalized_cpns.iter().map(|r| r.jumlah).sum();
    let meta = json!({
        "scraped_at": Utc::now().to_rfc3339(),
        "source": "https://sscasn.bkn.go.id/daftar-formasi/",
        "events": event_summaries,
        "cpns_total_rows": normalized_cpns.len(),
        "cpns_total_kuota": total_cpns_kuota,
        "cpns_instansi_count": inst_aggs.len()
    });

    fs::write(
        data_dir.join("cpns_formasi.json"),
        serde_json::to_string(&normalized_cpns).unwrap(),
    )
    .expect("Failed to write cpns_formasi.json");
    fs::write(
        data_dir.join("sscasn_meta.json"),
        serde_json::to_string_pretty(&meta).unwrap(),
    )
    .expect("Failed to write sscasn_meta.json");

    // Fetch dasar-hukum
    println!("[Rust Scraper] Fetching SSCASN dasar hukum...");
    if let Ok(resp) = client.get(format!("{SSCASN_BASE}/dasar-hukum")).send().await {
        if let Ok(dh_json) = resp.json::<Value>().await {
            let mut dh_groups = Vec::new();
            for grp in dh_json["data"].as_array().cloned().unwrap_or_default() {
                let mut docs = Vec::new();
                for doc in grp["dasar_hukum"].as_array().cloned().unwrap_or_default() {
                    let raw_path = doc["path"].as_str().unwrap_or("").trim();
                    let pdf_url = if raw_path.is_empty() {
                        None
                    } else if raw_path.starts_with("http") {
                        Some(raw_path.to_string())
                    } else {
                        Some(format!("https://api-rekrutmen.bkn.go.id/{}", raw_path.trim_start_matches('/')))
                    };
                    docs.push(DasarHukumDoc {
                        id: doc["id"].as_str().unwrap_or_default().to_string(),
                        nama: doc["nama"].as_str().unwrap_or_default().trim().to_string(),
                        tentang: doc["tentang"].as_str().map(|s| s.trim().to_string()).filter(|s| !s.is_empty()),
                        tanggal: doc["tanggal"].as_str().map(|s| s.to_string()),
                        pdf_url,
                    });
                }
                dh_groups.push(DasarHukumGroup {
                    event_id: grp["event_id"].as_str().unwrap_or_default().to_string(),
                    event_nama: grp["event_nama"].as_str().unwrap_or_default().trim().to_string(),
                    dasar_hukum: docs,
                });
            }
            fs::write(
                data_dir.join("dasar_hukum.json"),
                serde_json::to_string_pretty(&dh_groups).unwrap(),
            )
            .ok();
        }
    }

    // Load existing enriched logos so we preserve cached logo_url
    let existing_enriched: Vec<InstansiRecord> = fs::read_to_string(data_dir.join("instansi_enriched.json"))
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default();
    let existing_logos: HashMap<String, Option<String>> = existing_enriched
        .into_iter()
        .map(|i| (i.slug, i.logo_url))
        .collect();

    // Scrape agency websites concurrently
    let registry: Vec<RegistryEntry> = fs::read_to_string(root_dir.join("scripts/instansi_registry.json"))
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default();

    println!("[Rust Scraper] Scraping {} agency websites concurrently...", registry.len());
    let casn_kw = Regex::new(r"(?i)(cpns|casn|pppk|formasi|pengumuman|rekrutmen|seleksi|penerimaan|sscasn|\.pdf)").unwrap();
    let email_re = Regex::new(r"(?i)[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.go\.id").unwrap();

    let scraped_websites: Vec<(String, WebsiteInfo)> = stream::iter(registry.iter())
        .map(|entry| {
            let client = &client;
            let client_insec = &client_insecure;
            let casn_kw = &casn_kw;
            let email_re = &email_re;
            async move {
                let mut web = WebsiteInfo {
                    portal_status: "unreachable".to_string(),
                    active_url: entry.urls.first().cloned(),
                    all_urls: entry.urls.clone(),
                    scraped_at: Some(Utc::now().to_rfc3339()),
                    ..Default::default()
                };
                let mut seen_urls = HashSet::new();
                let mut emails = BTreeSet::new();

                for url in &entry.urls {
                    let res = match client.get(url).timeout(Duration::from_secs(12)).send().await {
                        Ok(r) => Ok(r),
                        Err(_) => client_insec.get(url).timeout(Duration::from_secs(12)).send().await,
                    };
                    if let Ok(resp) = res {
                        let status = resp.status().as_u16();
                        let final_url = resp.url().clone();
                        if (200..400).contains(&status) {
                            if let Ok(html) = resp.text().await {
                                let doc = Html::parse_document(&html);
                                let title_sel = Selector::parse("title").unwrap();
                                let title = doc
                                    .select(&title_sel)
                                    .next()
                                    .map(|e| e.text().collect::<String>().split_whitespace().collect::<Vec<_>>().join(" "))
                                    .unwrap_or_default();

                                let is_waf = ["just a moment", "attention required", "access denied", "403 forbidden"]
                                    .iter()
                                    .any(|k| title.to_lowercase().contains(k));

                                if web.portal_status != "online" {
                                    web.portal_status = if is_waf { "waf_blocked" } else { "online" }.to_string();
                                    web.active_url = Some(final_url.to_string());
                                    web.http_status = Some(status);
                                    web.page_title = if title.is_empty() { None } else { Some(title.chars().take(160).collect()) };
                                    web.error = None;
                                }

                                let a_sel = Selector::parse("a[href]").unwrap();
                                for el in doc.select(&a_sel) {
                                    if web.casn_links.len() >= 10 {
                                        break;
                                    }
                                    if let Some(href) = el.value().attr("href") {
                                        if href.starts_with('#') || href.starts_with("javascript:") || href.starts_with("mailto:") {
                                            continue;
                                        }
                                        if let Ok(abs) = final_url.join(href) {
                                            let abs_s = abs.to_string();
                                            let txt = el.text().collect::<String>().split_whitespace().collect::<Vec<_>>().join(" ");
                                            if !seen_urls.contains(&abs_s) && (casn_kw.is_match(&txt) || casn_kw.is_match(&abs_s)) {
                                                seen_urls.insert(abs_s.clone());
                                                web.casn_links.push(CasnLink {
                                                    title: if txt.is_empty() { "Dokumen PDF".to_string() } else { txt.chars().take(140).collect() },
                                                    is_pdf: abs_s.to_lowercase().ends_with(".pdf"),
                                                    url: abs_s,
                                                });
                                            }
                                        }
                                    }
                                }

                                for m in email_re.find_iter(&html) {
                                    emails.insert(m.as_str().to_lowercase());
                                }
                            }
                        } else if (status == 403 || status == 429) && web.portal_status == "unreachable" {
                            web.portal_status = "waf_blocked".to_string();
                            web.http_status = Some(status);
                            web.active_url = Some(url.clone());
                            web.error = Some(format!("HTTP {status}"));
                        }
                    }
                }
                web.emails = emails.into_iter().take(5).collect();
                (entry.nama.clone(), web)
            }
        })
        .buffer_unordered(12)
        .collect()
        .await;

    let web_map: HashMap<String, WebsiteInfo> = scraped_websites.into_iter().collect();
    let mut enriched: Vec<InstansiRecord> = Vec::new();

    for entry in &registry {
        let slug = slugify(&entry.nama);
        let logo_url = existing_logos.get(&slug).cloned().flatten();
        let website = web_map.get(&entry.nama).cloned();

        if let Some(agg) = inst_aggs.get(&entry.nama) {
            let mut jabs: Vec<JabatanSummary> = agg
                .jabatan_kuota
                .iter()
                .map(|(k, &v)| JabatanSummary {
                    nama: k.clone(),
                    kuota: v,
                    formasi_rows: *agg.jabatan_rows.get(k).unwrap_or(&0),
                })
                .collect();
            jabs.sort_by(|a, b| b.kuota.cmp(&a.kuota));
            jabs.truncate(15);

            let mut locs: Vec<LokasiSummary> = agg
                .lokasi_kuota
                .iter()
                .map(|(k, &v)| LokasiSummary {
                    lokasi: k.clone(),
                    kuota: v,
                })
                .collect();
            locs.sort_by(|a, b| b.kuota.cmp(&a.kuota));
            locs.truncate(15);

            enriched.push(InstansiRecord {
                nama: agg.nama.clone(),
                slug,
                in_sscasn: true,
                status_sscasn: Some("Tersedia di SSCASN".to_string()),
                kategori: Some(entry.kategori.clone()),
                total_formasi: agg.total_formasi,
                total_kuota: agg.total_kuota,
                jenis_formasi: agg.jenis_formasi.clone(),
                group_pendidikan: agg.group_pendidikan.clone(),
                top_jabatan: jabs,
                unique_jabatan_count: agg.jabatan_rows.len(),
                top_lokasi: locs,
                penghasilan_min: agg.pmin.iter().copied().min(),
                penghasilan_max: agg.pmax.iter().copied().max(),
                usia_min: agg.umin.iter().copied().min(),
                usia_max: agg.umax.iter().copied().max(),
                disabilitas_kuota: agg.disabilitas_kuota,
                butuh_str_rows: agg.butuh_str_rows,
                sample_persyaratan: agg.sample_persyaratan.clone(),
                website,
                logo_url,
                pelamar_stats: None,
            });
        } else {
            enriched.push(InstansiRecord {
                nama: entry.nama.clone(),
                slug,
                in_sscasn: false,
                status_sscasn: Some("Belum Rilis di SSCASN".to_string()),
                kategori: Some(entry.kategori.clone()),
                total_formasi: 0,
                total_kuota: 0,
                jenis_formasi: HashMap::new(),
                group_pendidikan: HashMap::new(),
                top_jabatan: Vec::new(),
                unique_jabatan_count: 0,
                top_lokasi: Vec::new(),
                penghasilan_min: None,
                penghasilan_max: None,
                usia_min: None,
                usia_max: None,
                disabilitas_kuota: 0,
                butuh_str_rows: 0,
                sample_persyaratan: Vec::new(),
                website,
                logo_url,
                pelamar_stats: None,
            });
        }
    }

    enriched.sort_by(|a, b| {
        let a_grp = if a.in_sscasn { 0 } else { 1 };
        let b_grp = if b.in_sscasn { 0 } else { 1 };
        a_grp
            .cmp(&b_grp)
            .then_with(|| b.total_kuota.cmp(&a.total_kuota))
            .then_with(|| a.nama.cmp(&b.nama))
    });

    fs::write(
        data_dir.join("instansi_enriched.json"),
        serde_json::to_string_pretty(&enriched).unwrap(),
    )
    .expect("Failed to write instansi_enriched.json");

    println!(
        "[Rust Scraper] Complete! {} formasi, {} instansi saved.",
        normalized_cpns.len(),
        enriched.len()
    );
}
