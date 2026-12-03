use crate::models::*;
use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    response::IntoResponse,
    routing::get,
    Json, Router,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{
    collections::HashMap,
    fs,
    path::{Path as FsPath, PathBuf},
    sync::Arc,
};
use tower_http::{
    compression::CompressionLayer,
    cors::CorsLayer,
    services::{ServeDir, ServeFile},
};

pub struct AppState {
    pub formasi_list: Vec<FormasiRecord>,
    pub formasi_by_id: HashMap<String, usize>,
    pub instansi_list: Vec<InstansiRecord>,
    pub instansi_by_slug: HashMap<String, usize>,
    pub overview_json: Value,
    pub filters_json: Value,
}

#[derive(Serialize, Clone)]
struct BreakdownItem {
    nama: String,
    formasi: i64,
    kuota: i64,
}

fn load_json<T: serde::de::DeserializeOwned>(path: &FsPath, default: T) -> T {
    match fs::read_to_string(path) {
        Ok(content) => serde_json::from_str(&content).unwrap_or_else(|e| {
            eprintln!("Warning: failed to parse {}: {}", path.display(), e);
            default
        }),
        Err(e) => {
            eprintln!("Warning: failed to read {}: {}", path.display(), e);
            default
        }
    }
}

pub fn build_app_state(root_dir: &FsPath) -> Arc<AppState> {
    let data_dir = root_dir.join("data");
    println!("Loading CPNS dataset into Rust memory...");

    let mut formasi_list: Vec<FormasiRecord> = load_json(&data_dir.join("cpns_formasi.json"), vec![]);
    let mut instansi_list: Vec<InstansiRecord> = load_json(&data_dir.join("instansi_enriched.json"), vec![]);
    let meta: Value = load_json(&data_dir.join("sscasn_meta.json"), json!({}));
    let pelamar_stats: PelamarStatsFile = load_json(&data_dir.join("pelamar_stats.json"), PelamarStatsFile::default());
    let dasar_hukum: Vec<DasarHukumGroup> = load_json(&data_dir.join("dasar_hukum.json"), vec![]);

    let mut instansi_by_slug = HashMap::new();
    for (idx, inst) in instansi_list.iter_mut().enumerate() {
        if let Some(p) = pelamar_stats.per_instansi.get(&inst.nama) {
            if inst.in_sscasn {
                let kuota = inst.total_kuota;
                let rasio = if kuota > 0 {
                    Some(((p.pelamar as f64 / kuota as f64) * 100.0).round() / 100.0)
                } else {
                    None
                };
                let persen_submit = if p.pelamar > 0 {
                    ((p.submit as f64 / p.pelamar as f64) * 1000.0).round() / 10.0
                } else {
                    0.0
                };
                inst.pelamar_stats = Some(PelamarStatsInstansi {
                    pelamar: p.pelamar,
                    submit: p.submit,
                    rasio_persaingan: rasio,
                    persen_submit,
                    as_of: pelamar_stats.as_of.clone(),
                    source_label: pelamar_stats.source_label.clone(),
                    source_url: pelamar_stats.source_url.clone(),
                });
            }
        }
        instansi_by_slug.insert(inst.slug.clone(), idx);
    }

    let mut formasi_by_id = HashMap::new();
    let mut jenis_formasi_map: HashMap<String, BreakdownItem> = HashMap::new();
    let mut pendidikan_map: HashMap<String, BreakdownItem> = HashMap::new();
    let mut jabatan_map: HashMap<String, BreakdownItem> = HashMap::new();

    let mut gaji_sum_min: i128 = 0;
    let mut gaji_sum_max: i128 = 0;
    let mut gaji_count: i128 = 0;
    let mut gaji_global_min: i64 = i64::MAX;
    let mut gaji_global_max: i64 = 0;
    let mut total_kuota: i64 = 0;

    for (idx, r) in formasi_list.iter_mut().enumerate() {
        formasi_by_id.insert(r.id.clone(), idx);
        total_kuota += r.jumlah;

        r.search_blob = [
            r.nama_jabatan.as_str(),
            r.instansi.as_str(),
            r.nama_pendidikan.as_str(),
            r.lokasi_formasi.as_str(),
            r.jabatan_kode.as_deref().unwrap_or(""),
            r.jobdesc.as_str(),
        ]
        .join(" ")
        .to_lowercase();

        let jf_key = if r.jenis_formasi.is_empty() {
            "UMUM".to_string()
        } else {
            r.jenis_formasi.clone()
        };
        let jf_entry = jenis_formasi_map.entry(jf_key.clone()).or_insert(BreakdownItem {
            nama: jf_key,
            formasi: 0,
            kuota: 0,
        });
        jf_entry.formasi += 1;
        jf_entry.kuota += r.jumlah;

        let gp_raw = if r.group_pendidikan.is_empty() {
            "Lainnya"
        } else {
            r.group_pendidikan.as_str()
        };
        for gp in gp_raw.split('|').map(|s| s.trim()).filter(|s| !s.is_empty()) {
            let gp_entry = pendidikan_map.entry(gp.to_string()).or_insert(BreakdownItem {
                nama: gp.to_string(),
                formasi: 0,
                kuota: 0,
            });
            gp_entry.formasi += 1;
            gp_entry.kuota += r.jumlah;
        }

        if !r.nama_jabatan.is_empty() {
            let jab_entry = jabatan_map.entry(r.nama_jabatan.clone()).or_insert(BreakdownItem {
                nama: r.nama_jabatan.clone(),
                formasi: 0,
                kuota: 0,
            });
            jab_entry.formasi += 1;
            jab_entry.kuota += r.jumlah;
        }

        if let (Some(pmin), Some(pmax)) = (r.penghasilan_min, r.penghasilan_max) {
            if pmin > 0 && pmax > 0 {
                gaji_sum_min += pmin as i128;
                gaji_sum_max += pmax as i128;
                gaji_count += 1;
                if pmin < gaji_global_min {
                    gaji_global_min = pmin;
                }
                if pmax > gaji_global_max {
                    gaji_global_max = pmax;
                }
            }
        }
    }

    let mut jenis_formasi_vec: Vec<_> = jenis_formasi_map.into_values().collect();
    jenis_formasi_vec.sort_by(|a, b| b.kuota.cmp(&a.kuota));

    let mut pendidikan_vec: Vec<_> = pendidikan_map.into_values().collect();
    pendidikan_vec.sort_by(|a, b| b.kuota.cmp(&a.kuota));

    let mut jabatan_vec: Vec<_> = jabatan_map.into_values().collect();
    let unique_jabatan = jabatan_vec.len();
    jabatan_vec.sort_by(|a, b| b.kuota.cmp(&a.kuota));

    let instansi_filter_opts: Vec<Value> = instansi_list
        .iter()
        .filter(|i| i.in_sscasn)
        .map(|i| json!({ "nama": i.nama, "slug": i.slug, "kuota": i.total_kuota }))
        .collect();

    let filters_json = json!({
        "instansi": instansi_filter_opts,
        "jenis_formasi": jenis_formasi_vec,
        "group_pendidikan": pendidikan_vec,
        "kategori_instansi": ["Kementerian", "Lembaga", "Pemda"]
    });

    let mut top_pelamar: Vec<&InstansiRecord> = instansi_list
        .iter()
        .filter(|i| i.in_sscasn && i.pelamar_stats.is_some())
        .collect();
    top_pelamar.sort_by(|a, b| {
        let pa = a.pelamar_stats.as_ref().map(|x| x.pelamar).unwrap_or(0);
        let pb = b.pelamar_stats.as_ref().map(|x| x.pelamar).unwrap_or(0);
        pb.cmp(&pa)
    });

    let top_pelamar_json: Vec<Value> = top_pelamar
        .into_iter()
        .take(10)
        .map(|i| {
            let p = i.pelamar_stats.as_ref().unwrap();
            json!({
                "nama": i.nama,
                "slug": i.slug,
                "logo_url": i.logo_url,
                "total_kuota": i.total_kuota,
                "pelamar": p.pelamar,
                "submit": p.submit,
                "rasio_persaingan": p.rasio_persaingan
            })
        })
        .collect();

    let top_instansi_json: Vec<Value> = instansi_list
        .iter()
        .filter(|i| i.in_sscasn)
        .take(10)
        .map(|i| {
            json!({
                "nama": i.nama,
                "slug": i.slug,
                "logo_url": i.logo_url,
                "total_kuota": i.total_kuota,
                "total_formasi": i.total_formasi,
                "penghasilan_min": i.penghasilan_min,
                "penghasilan_max": i.penghasilan_max
            })
        })
        .collect();

    let overview_json = json!({
        "meta": meta,
        "summary": {
            "total_formasi_rows": formasi_list.len(),
            "total_kuota": total_kuota,
            "total_instansi_tracked": instansi_list.len(),
            "instansi_in_sscasn": instansi_list.iter().filter(|i| i.in_sscasn).count(),
            "instansi_belum_sscasn": instansi_list.iter().filter(|i| !i.in_sscasn).count(),
            "portals_online": instansi_list.iter().filter(|i| i.website.as_ref().map(|w| w.portal_status == "online").unwrap_or(false)).count(),
            "unique_jabatan": unique_jabatan
        },
        "pelamar_summary": {
            "total_pelamar": pelamar_stats.total_pelamar,
            "total_submit": pelamar_stats.total_submit,
            "as_of": pelamar_stats.as_of,
            "source_label": pelamar_stats.source_label,
            "source_url": pelamar_stats.source_url,
            "granularity_note": pelamar_stats.granularity_note
        },
        "top_pelamar_instansi": top_pelamar_json,
        "jenis_formasi_breakdown": jenis_formasi_vec,
        "pendidikan_breakdown": pendidikan_vec.into_iter().take(12).collect::<Vec<_>>(),
        "top_instansi": top_instansi_json,
        "top_jabatan": jabatan_vec.into_iter().take(12).collect::<Vec<_>>(),
        "gaji_stats": {
            "avg_min": if gaji_count > 0 { (gaji_sum_min / gaji_count) as i64 } else { 0 },
            "avg_max": if gaji_count > 0 { (gaji_sum_max / gaji_count) as i64 } else { 0 },
            "global_min": if gaji_global_min == i64::MAX { 0 } else { gaji_global_min },
            "global_max": gaji_global_max
        },
        "dasar_hukum": dasar_hukum
    });

    println!(
        "Loaded {} formasi, {} instansi into Rust memory.",
        formasi_list.len(),
        instansi_list.len()
    );

    Arc::new(AppState {
        formasi_list,
        formasi_by_id,
        instansi_list,
        instansi_by_slug,
        overview_json,
        filters_json,
    })
}

async fn get_overview(State(state): State<Arc<AppState>>) -> Json<Value> {
    Json(state.overview_json.clone())
}

async fn get_filters(State(state): State<Arc<AppState>>) -> Json<Value> {
    Json(state.filters_json.clone())
}

#[derive(Deserialize)]
struct InstansiQuery {
    q: Option<String>,
    status: Option<String>,
    kategori: Option<String>,
    portal: Option<String>,
}

async fn get_instansi_list(
    State(state): State<Arc<AppState>>,
    Query(params): Query<InstansiQuery>,
) -> Json<Value> {
    let q = params.q.unwrap_or_default().trim().to_lowercase();
    let status = params.status.unwrap_or_else(|| "all".to_string());
    let kategori = params.kategori.unwrap_or_else(|| "all".to_string());
    let portal = params.portal.unwrap_or_else(|| "all".to_string());

    let items: Vec<&InstansiRecord> = state
        .instansi_list
        .iter()
        .filter(|i| {
            if status == "sscasn" && !i.in_sscasn {
                return false;
            }
            if status == "belum" && i.in_sscasn {
                return false;
            }
            if kategori != "all" {
                let kat = i.kategori.as_deref().unwrap_or("").to_lowercase();
                if !kat.contains(&kategori.to_lowercase()) {
                    return false;
                }
            }
            if portal == "online" {
                let is_on = i.website.as_ref().map(|w| w.portal_status == "online").unwrap_or(false);
                if !is_on {
                    return false;
                }
            }
            if !q.is_empty() {
                let name_hit = i.nama.to_lowercase().contains(&q);
                let title_hit = i
                    .website
                    .as_ref()
                    .and_then(|w| w.page_title.as_deref())
                    .unwrap_or("")
                    .to_lowercase()
                    .contains(&q);
                let url_hit = i
                    .website
                    .as_ref()
                    .and_then(|w| w.active_url.as_deref())
                    .unwrap_or("")
                    .to_lowercase()
                    .contains(&q);
                if !name_hit && !title_hit && !url_hit {
                    return false;
                }
            }
            true
        })
        .collect();

    Json(json!({
        "total": items.len(),
        "items": items
    }))
}

async fn get_instansi_detail(
    State(state): State<Arc<AppState>>,
    Path(slug): Path<String>,
) -> impl IntoResponse {
    if let Some(&idx) = state.instansi_by_slug.get(&slug) {
        (StatusCode::OK, Json(json!(state.instansi_list[idx])))
    } else {
        (StatusCode::NOT_FOUND, Json(json!({ "error": "Instansi tidak ditemukan" })))
    }
}

#[derive(Deserialize)]
struct FormasiQuery {
    q: Option<String>,
    instansi: Option<String>,
    jenis_formasi: Option<String>,
    pendidikan: Option<String>,
    lokasi: Option<String>,
    disabilitas: Option<String>,
    str: Option<String>,
    gaji_min: Option<i64>,
    usia: Option<i64>,
    sort: Option<String>,
    page: Option<usize>,
    limit: Option<usize>,
}

async fn get_formasi_list(
    State(state): State<Arc<AppState>>,
    Query(params): Query<FormasiQuery>,
) -> Json<Value> {
    let q = params.q.unwrap_or_default().trim().to_lowercase();
    let terms: Vec<&str> = q.split_whitespace().collect();
    let instansi = params.instansi.unwrap_or_default().trim().to_string();
    let jenis_formasi = params.jenis_formasi.unwrap_or_default().trim().to_string();
    let pendidikan = params.pendidikan.unwrap_or_default().trim().to_lowercase();
    let lokasi = params.lokasi.unwrap_or_default().trim().to_lowercase();
    let disabilitas = params.disabilitas.as_deref() == Some("1");
    let butuh_str = params.str.as_deref() == Some("1");
    let gaji_min = params.gaji_min.unwrap_or(0);
    let usia = params.usia.unwrap_or(0);
    let sort = params.sort.unwrap_or_else(|| "kuota_desc".to_string());

    let limit = params.limit.unwrap_or(24).clamp(1, 60);
    let page_req = params.page.unwrap_or(1).max(1);

    let mut matched: Vec<&FormasiRecord> = state
        .formasi_list
        .iter()
        .filter(|r| {
            if !instansi.is_empty() && r.instansi_slug != instansi && r.instansi != instansi {
                return false;
            }
            if !jenis_formasi.is_empty() && r.jenis_formasi != jenis_formasi {
                return false;
            }
            if !pendidikan.is_empty() {
                let gp = r.group_pendidikan.to_lowercase();
                let np = r.nama_pendidikan.to_lowercase();
                if !gp.contains(&pendidikan) && !np.contains(&pendidikan) {
                    return false;
                }
            }
            if !lokasi.is_empty() && !r.lokasi_formasi.to_lowercase().contains(&lokasi) {
                return false;
            }
            if disabilitas && !r.is_disabilitas {
                return false;
            }
            if butuh_str && !r.is_butuh_str {
                return false;
            }
            if gaji_min > 0 && r.penghasilan_max.unwrap_or(0) < gaji_min {
                return false;
            }
            if usia > 0 {
                if let Some(umin) = r.usia_min {
                    if usia < umin {
                        return false;
                    }
                }
                if let Some(umax) = r.usia_max {
                    if usia > umax {
                        return false;
                    }
                }
            }
            for t in &terms {
                if !r.search_blob.contains(t) {
                    return false;
                }
            }
            true
        })
        .collect();

    match sort.as_str() {
        "gaji_desc" => matched.sort_by(|a, b| b.penghasilan_max.unwrap_or(0).cmp(&a.penghasilan_max.unwrap_or(0))),
        "jabatan_asc" => matched.sort_by(|a, b| a.nama_jabatan.cmp(&b.nama_jabatan)),
        _ => matched.sort_by(|a, b| b.jumlah.cmp(&a.jumlah)),
    }

    let total_kuota: i64 = matched.iter().map(|r| r.jumlah).sum();
    let total = matched.len();
    let total_pages = (total + limit - 1).div_ceil(limit).max(1);
    let safe_page = page_req.min(total_pages);
    let offset = (safe_page - 1) * limit;

    let items: Vec<Value> = matched
        .into_iter()
        .skip(offset)
        .take(limit)
        .map(|r| {
            let inst_opt = state
                .instansi_by_slug
                .get(&r.instansi_slug)
                .map(|&idx| &state.instansi_list[idx]);
            let inst_logo = inst_opt.and_then(|i| i.logo_url.clone());
            let inst_pelamar = inst_opt.and_then(|i| {
                i.pelamar_stats.as_ref().map(|p| {
                    json!({
                        "pelamar": p.pelamar,
                        "submit": p.submit,
                        "kuota_instansi": i.total_kuota,
                        "rasio_persaingan": p.rasio_persaingan,
                        "as_of": p.as_of
                    })
                })
            });
            let mut v = serde_json::to_value(r).unwrap();
            if let Some(obj) = v.as_object_mut() {
                obj.insert("per_formasi_pelamar".to_string(), Value::Null);
                obj.insert("instansi_logo_url".to_string(), json!(inst_logo));
                obj.insert("instansi_pelamar".to_string(), json!(inst_pelamar));
            }
            v
        })
        .collect();

    Json(json!({
        "total": total,
        "total_kuota": total_kuota,
        "page": safe_page,
        "limit": limit,
        "total_pages": total_pages,
        "items": items
    }))
}

async fn get_formasi_detail(
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
) -> impl IntoResponse {
    if let Some(&idx) = state.formasi_by_id.get(&id) {
        let r = &state.formasi_list[idx];
        let inst_opt = state
            .instansi_by_slug
            .get(&r.instansi_slug)
            .map(|&i_idx| &state.instansi_list[i_idx]);

        let inst_logo = inst_opt.and_then(|i| i.logo_url.clone());
        let inst_web = inst_opt.and_then(|i| i.website.clone());
        let inst_pelamar = inst_opt.and_then(|i| {
            i.pelamar_stats.as_ref().map(|p| {
                let mut pv = serde_json::to_value(p).unwrap();
                if let Some(o) = pv.as_object_mut() {
                    o.insert("kuota_instansi".to_string(), json!(i.total_kuota));
                }
                pv
            })
        });

        let mut v = serde_json::to_value(r).unwrap();
        if let Some(obj) = v.as_object_mut() {
            obj.insert("per_formasi_pelamar".to_string(), Value::Null);
            obj.insert("instansi_logo_url".to_string(), json!(inst_logo));
            obj.insert("instansi_pelamar".to_string(), json!(inst_pelamar));
            obj.insert("instansi_website".to_string(), json!(inst_web));
        }
        (StatusCode::OK, Json(v))
    } else {
        (StatusCode::NOT_FOUND, Json(json!({ "error": "Formasi tidak ditemukan" })))
    }
}

pub async fn run_server(root_dir: PathBuf, port: u16) {
    let state = build_app_state(&root_dir);
    let dist_dir = root_dir.join("dist");

    let mut app = Router::new()
        .route("/api/overview", get(get_overview))
        .route("/api/filters", get(get_filters))
        .route("/api/instansi", get(get_instansi_list))
        .route("/api/instansi/{slug}", get(get_instansi_detail))
        .route("/api/formasi", get(get_formasi_list))
        .route("/api/formasi/{id}", get(get_formasi_detail))
        .with_state(state);

    if dist_dir.exists() {
        let index_file = dist_dir.join("index.html");
        app = app.fallback_service(ServeDir::new(&dist_dir).not_found_service(ServeFile::new(index_file)));
    }

    let app = app
        .layer(CompressionLayer::new())
        .layer(CorsLayer::permissive());

    let addr = format!("0.0.0.0:{port}");
    println!("Formasi-ASN Rust (Axum) server listening on http://localhost:{port}");
    let listener = tokio::net::TcpListener::bind(&addr).await.expect("Failed to bind port");
    axum::serve(listener, app).await.expect("Server error");
}
