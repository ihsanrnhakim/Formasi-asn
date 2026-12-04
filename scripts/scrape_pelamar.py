import json
import os
import re
import urllib.request
from datetime import datetime, timezone

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(BASE_DIR, "data")

EDUINSIGHTS_URL = "https://eduinsights.id/cara-melihat-jumlah-pelamar-dan-submit-cpns-2026-per-instansi/"
CNBC_TAG_URL = "https://www.cnbcindonesia.com/tag/cpns-2026"
FALLBACK_ARTICLE_URL = "https://www.cnbcindonesia.com/news/20261201164912-4-790195/297061-orang-sudah-daftar-cpns-2026-terbanyak-di-instansi-ini"
HEADERS = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}

NAME_ALIASES = {
    "kementerian kependudukan dan pembangunan keluarga/bkkbn": "Kementerian Kependudukan Dan Pembangunan Keluarga/Badan Kependudukan Dan Keluarga Berencana Nasional",
    "kepolisian negara republik indonesia (polri)": "Kepolisian Negara",
}

# Verified BKN official snapshot per 1 Desember 2026 (fallback baseline)
VERIFIED_SNAPSHOT = {
    "Kementerian Kehutanan": {"pelamar": 54657, "submit": 13281},
    "Kementerian Hukum": {"pelamar": 46526, "submit": 14292},
    "Kementerian Hak Asasi Manusia": {"pelamar": 32669, "submit": 9430},
    "Badan Pemeriksa Keuangan": {"pelamar": 21658, "submit": 4308},
    "Kementerian Koperasi": {"pelamar": 21476, "submit": 6152},
    "Badan Pengawasan Keuangan dan Pembangunan": {"pelamar": 20251, "submit": 5623},
    "Mahkamah Agung RI": {"pelamar": 19783, "submit": 914},
    "Badan Siber dan Sandi Negara": {"pelamar": 14923, "submit": 1686},
    "Kementerian Imigrasi dan Pemasyarakatan": {"pelamar": 11804, "submit": 1231},
    "Badan Gizi Nasional": {"pelamar": 10779, "submit": 1515},
    "Kementerian Kelautan dan Perikanan": {"pelamar": 9284, "submit": 2426},
    "Kementerian Pertanian": {"pelamar": 9045, "submit": 1704},
    "Kepolisian Negara": {"pelamar": 6027, "submit": 495},
    "Badan Pusat Statistik": {"pelamar": 4991, "submit": 695},
    "Kementerian Keuangan": {"pelamar": 4538, "submit": 944},
    "Kementerian Kesehatan": {"pelamar": 2295, "submit": 194},
    "Kementerian Agama": {"pelamar": 2101, "submit": 291},
    "Kejaksaan Republik Indonesia": {"pelamar": 1761, "submit": 61},
    "Kementerian Kependudukan Dan Pembangunan Keluarga/Badan Kependudukan Dan Keluarga Berencana Nasional": {
        "pelamar": 1579,
        "submit": 139,
    },
    "Kementerian Pendidikan Dasar dan Menengah": {"pelamar": 475, "submit": 4},
    "Badan Intelijen Negara": {"pelamar": 329, "submit": 4},
    "Kementerian Luar Negeri": {"pelamar": 110, "submit": 0},
}


def fetch_text(url: str) -> str:
    req = urllib.request.Request(url, headers=HEADERS)
    return urllib.request.urlopen(req, timeout=15).read().decode("utf-8", errors="replace")


def normalize_name(name: str) -> str:
    low = name.strip().lower()
    return NAME_ALIASES.get(low, name.strip())


def parse_eduinsights():
    html = fetch_text(EDUINSIGHTS_URL)
    m_date = re.search(r'"dateModified"\s*:\s*"(\d{4}-\d{2}-\d{2})', html) or re.search(
        r'"datePublished"\s*:\s*"(\d{4}-\d{2}-\d{2})', html
    )
    pub_date = m_date.group(1) if m_date else datetime.now(timezone.utc).strftime("%Y-%m-%d")

    parsed = {}
    for tr in re.findall(r"<tr[^>]*>(.*?)</tr>", html, re.S):
        cols = [
            re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "", td)).strip()
            for td in re.findall(r"<t[dh][^>]*>(.*?)</t[dh]>", tr, re.S)
        ]
        if len(cols) == 4 and cols[0].isdigit():
            inst_name = normalize_name(cols[1])
            pel_s = re.sub(r"[^\d]", "", cols[2])
            sub_s = re.sub(r"[^\d]", "", cols[3])
            if pel_s and sub_s:
                parsed[inst_name] = {"pelamar": int(pel_s), "submit": int(sub_s)}
    return pub_date, parsed


def discover_cnbc_urls() -> list[str]:
    candidates = []
    try:
        html = fetch_text(CNBC_TAG_URL)
        links = re.findall(r"https://www\.cnbcindonesia\.com/news/\d+-[0-9-]+/[a-z0-9-]+", html)
        for u in links:
            if u not in candidates and any(k in u for k in ("pelamar", "daftar", "submit", "instansi", "sepi", "terbanyak")):
                candidates.append(u)
    except Exception as e:
        print(f"CNBC tag discovery warning: {e}")
    if FALLBACK_ARTICLE_URL not in candidates:
        candidates.append(FALLBACK_ARTICLE_URL)
    return candidates[:8]


def parse_cnbc_article(url: str):
    html = fetch_text(url)
    m_date = re.search(r'"datePublished"\s*:\s*"(\d{4}-\d{2}-\d{2})', html)
    pub_date = m_date.group(1) if m_date else datetime.now(timezone.utc).strftime("%Y-%m-%d")

    cleaned = re.sub(r"<script.*?</script>", "", html, flags=re.S)
    cleaned = re.sub(r"<style.*?</style>", "", cleaned, flags=re.S)
    text = re.sub(r"<[^>]+>", "\n", cleaned)
    lines = [l.strip() for l in text.splitlines() if l.strip()]

    parsed = {}
    for i, line in enumerate(lines):
        if line.startswith("Jumlah Pelamar:") and i > 0 and i + 1 < len(lines):
            inst_name = normalize_name(lines[i - 1])
            m_pel = re.search(r"Jumlah Pelamar:\s*([\d.]+)", line)
            m_sub = re.search(r"Jumlah Submit:\s*([\d.]+)", lines[i + 1])
            if m_pel and m_sub:
                pel = int(m_pel.group(1).replace(".", ""))
                sub = int(m_sub.group(1).replace(".", ""))
                parsed[inst_name] = {"pelamar": pel, "submit": sub}
    return pub_date, parsed


def main():
    out_path = os.path.join(DATA_DIR, "pelamar_stats.json")
    prev_total = 0
    prev_map = {}
    prev_as_of = "2026-12-01"
    prev_url = FALLBACK_ARTICLE_URL
    prev_label = "Statistik Resmi BKN (via CNBC Indonesia)"

    if os.path.exists(out_path):
        try:
            with open(out_path, "r", encoding="utf-8") as f:
                prev = json.load(f)
                prev_total = prev.get("total_pelamar", 0)
                prev_map = prev.get("per_instansi", {})
                prev_as_of = prev.get("as_of", prev_as_of)
                prev_url = prev.get("source_url", prev_url)
                prev_label = prev.get("source_label", prev_label)
        except Exception:
            pass

    best_parsed = {}
    best_total = 0
    best_url = prev_url
    best_date = prev_as_of
    best_label = prev_label

    # 1. Check Eduinsights BKN tracker table
    try:
        ed_date, ed_parsed = parse_eduinsights()
        ed_total = sum(v["pelamar"] for v in ed_parsed.values())
        print(f"Checked Eduinsights -> {len(ed_parsed)} instansi, {ed_total} pelamar ({ed_date})")
        if len(ed_parsed) >= 18 and ed_total > best_total:
            best_parsed = ed_parsed
            best_total = ed_total
            best_url = EDUINSIGHTS_URL
            best_date = ed_date
            best_label = "Statistik Resmi BKN (via Eduinsights)"
    except Exception as e:
        print(f"Eduinsights warning: {e}")

    # 2. Check CNBC Indonesia CPNS-2026 articles
    for url in discover_cnbc_urls():
        try:
            pub_date, parsed = parse_cnbc_article(url)
            total_found = sum(v["pelamar"] for v in parsed.values())
            print(f"Checked CNBC {url.split('/')[-1][:40]} -> {len(parsed)} instansi, {total_found} pelamar ({pub_date})")
            if len(parsed) >= 18 and total_found > best_total:
                best_parsed = parsed
                best_total = total_found
                best_url = url
                best_date = pub_date
                best_label = "Statistik Resmi BKN (via CNBC Indonesia)"
                break
        except Exception as e:
            print(f"Skip {url}: {e}")

    base_map = prev_map if len(prev_map) >= 22 else VERIFIED_SNAPSHOT
    lower_live = {k.lower(): v for k, v in best_parsed.items()}
    final_map = {}
    for inst_name, fallback_vals in base_map.items():
        vals = lower_live.get(inst_name.lower(), fallback_vals)
        final_map[inst_name] = vals

    total_pelamar = sum(v["pelamar"] for v in final_map.values())
    total_submit = sum(v["submit"] for v in final_map.values())

    if prev_total > total_pelamar and len(prev_map) >= 22:
        final_map = prev_map
        total_pelamar = prev_total
        total_submit = sum(v["submit"] for v in final_map.values())
        best_date = prev_as_of
        best_url = prev_url
        best_label = prev_label

    output = {
        "as_of": best_date,
        "scraped_at": datetime.now(timezone.utc).isoformat(),
        "source_label": best_label,
        "source_url": best_url,
        "granularity_note": "BKN hanya merilis statistik jumlah pelamar & submit per instansi, bukan per formasi/jabatan spesifik.",
        "total_pelamar": total_pelamar,
        "total_submit": total_submit,
        "per_instansi": final_map,
    }

    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(output, f, ensure_ascii=False, indent=2)

    print(f"Saved pelamar stats: {total_pelamar} pelamar, {total_submit} submit across {len(final_map)} instansi (as_of={best_date})")


if __name__ == "__main__":
    main()
