import json
import os
import re
import urllib.request
from datetime import datetime, timezone

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(BASE_DIR, "data")

ARTICLE_URL = "https://www.cnbcindonesia.com/news/20261201164912-4-790195/297061-orang-sudah-daftar-cpns-2026-terbanyak-di-instansi-ini"

# Verified BKN official snapshot per 1 Desember 2026 (from BKN via CNBC Indonesia)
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


def parse_from_cnbc() -> dict:
    req = urllib.request.Request(ARTICLE_URL, headers={"User-Agent": "Mozilla/5.0"})
    html = urllib.request.urlopen(req, timeout=15).read().decode("utf-8", errors="replace")
    html = re.sub(r"<script.*?</script>", "", html, flags=re.S)
    html = re.sub(r"<style.*?</style>", "", html, flags=re.S)
    text = re.sub(r"<[^>]+>", "\n", html)
    lines = [l.strip() for l in text.splitlines() if l.strip()]

    parsed = {}
    for i, line in enumerate(lines):
        if line.startswith("Jumlah Pelamar:") and i > 0 and i + 1 < len(lines):
            inst_name = lines[i - 1]
            m_pel = re.search(r"Jumlah Pelamar:\s*([\d.]+)", line)
            m_sub = re.search(r"Jumlah Submit:\s*([\d.]+)", lines[i + 1])
            if m_pel and m_sub:
                pel = int(m_pel.group(1).replace(".", ""))
                sub = int(m_sub.group(1).replace(".", ""))
                parsed[inst_name] = {"pelamar": pel, "submit": sub}
    return parsed


def main():
    try:
        live_parsed = parse_from_cnbc()
        print(f"Parsed {len(live_parsed)} instansi from CNBC/BKN live article.")
    except Exception as e:
        print(f"Live fetch warning ({e}), using verified snapshot.")
        live_parsed = {}

    # Normalize case-insensitive lookup against SSCASN instansi names
    lower_live = {k.lower(): v for k, v in live_parsed.items()}
    final_map = {}
    for inst_name, fallback_vals in VERIFIED_SNAPSHOT.items():
        vals = lower_live.get(inst_name.lower(), fallback_vals)
        final_map[inst_name] = vals

    total_pelamar = sum(v["pelamar"] for v in final_map.values())
    total_submit = sum(v["submit"] for v in final_map.values())

    output = {
        "as_of": "2026-12-01",
        "scraped_at": datetime.now(timezone.utc).isoformat(),
        "source_label": "Statistik Resmi BKN (via CNBC Indonesia)",
        "source_url": ARTICLE_URL,
        "granularity_note": "BKN hanya merilis statistik jumlah pelamar & submit per instansi, bukan per formasi/jabatan spesifik.",
        "total_pelamar": total_pelamar,
        "total_submit": total_submit,
        "per_instansi": final_map,
    }

    out_path = os.path.join(DATA_DIR, "pelamar_stats.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(output, f, ensure_ascii=False, indent=2)

    print(f"Saved pelamar stats: {total_pelamar} pelamar, {total_submit} submit across {len(final_map)} instansi -> {out_path}")


if __name__ == "__main__":
    main()

