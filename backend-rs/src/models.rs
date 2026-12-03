use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PersyaratanItem {
    pub nama: String,
    #[serde(default)]
    pub mandatory: i64,
    pub jenis_formasi_nama: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FormasiRecord {
    pub id: String,
    pub instansi: String,
    pub instansi_slug: String,
    pub jenis_pengadaan: Option<String>,
    #[serde(default = "default_umum")]
    pub jenis_formasi: String,
    pub jabatan_kode: Option<String>,
    #[serde(default)]
    pub nama_jabatan: String,
    #[serde(default)]
    pub group_pendidikan: String,
    #[serde(default)]
    pub nama_pendidikan: String,
    #[serde(default)]
    pub lokasi_formasi: String,
    #[serde(default)]
    pub is_disabilitas: bool,
    #[serde(default)]
    pub is_butuh_str: bool,
    #[serde(default)]
    pub jumlah: i64,
    pub usia_min: Option<i64>,
    pub usia_max: Option<i64>,
    #[serde(default)]
    pub jobdesc: String,
    pub penghasilan_min: Option<i64>,
    pub penghasilan_max: Option<i64>,
    #[serde(default)]
    pub persyaratan: Vec<PersyaratanItem>,
    #[serde(skip)]
    pub search_blob: String,
}

fn default_umum() -> String {
    "UMUM".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct JabatanSummary {
    pub nama: String,
    pub kuota: i64,
    pub formasi_rows: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct LokasiSummary {
    pub lokasi: String,
    pub kuota: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct CasnLink {
    pub title: String,
    pub url: String,
    #[serde(default)]
    pub is_pdf: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct WebsiteInfo {
    #[serde(default)]
    pub portal_status: String,
    pub active_url: Option<String>,
    #[serde(default)]
    pub all_urls: Vec<String>,
    pub http_status: Option<u16>,
    pub page_title: Option<String>,
    pub meta_description: Option<String>,
    #[serde(default)]
    pub casn_links: Vec<CasnLink>,
    #[serde(default)]
    pub emails: Vec<String>,
    pub error: Option<String>,
    pub scraped_at: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PelamarStatsInstansi {
    pub pelamar: i64,
    pub submit: i64,
    pub rasio_persaingan: Option<f64>,
    pub persen_submit: f64,
    pub as_of: Option<String>,
    pub source_label: Option<String>,
    pub source_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct InstansiRecord {
    pub nama: String,
    pub slug: String,
    pub in_sscasn: bool,
    pub status_sscasn: Option<String>,
    pub kategori: Option<String>,
    #[serde(default)]
    pub total_formasi: i64,
    #[serde(default)]
    pub total_kuota: i64,
    #[serde(default)]
    pub jenis_formasi: HashMap<String, i64>,
    #[serde(default)]
    pub group_pendidikan: HashMap<String, i64>,
    #[serde(default)]
    pub top_jabatan: Vec<JabatanSummary>,
    #[serde(default)]
    pub unique_jabatan_count: usize,
    #[serde(default)]
    pub top_lokasi: Vec<LokasiSummary>,
    pub penghasilan_min: Option<i64>,
    pub penghasilan_max: Option<i64>,
    pub usia_min: Option<i64>,
    pub usia_max: Option<i64>,
    #[serde(default)]
    pub disabilitas_kuota: i64,
    #[serde(default)]
    pub butuh_str_rows: i64,
    #[serde(default)]
    pub sample_persyaratan: Vec<String>,
    pub website: Option<WebsiteInfo>,
    pub logo_url: Option<String>,
    pub pelamar_stats: Option<PelamarStatsInstansi>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct PelamarCount {
    pub pelamar: i64,
    pub submit: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct PelamarStatsFile {
    pub as_of: Option<String>,
    pub scraped_at: Option<String>,
    pub source_label: Option<String>,
    pub source_url: Option<String>,
    pub granularity_note: Option<String>,
    #[serde(default)]
    pub total_pelamar: i64,
    #[serde(default)]
    pub total_submit: i64,
    #[serde(default)]
    pub per_instansi: HashMap<String, PelamarCount>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DasarHukumDoc {
    pub id: String,
    pub nama: String,
    pub tentang: Option<String>,
    pub tanggal: Option<String>,
    pub pdf_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DasarHukumGroup {
    pub event_id: String,
    pub event_nama: String,
    #[serde(default)]
    pub dasar_hukum: Vec<DasarHukumDoc>,
}
