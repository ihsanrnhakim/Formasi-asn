import json
import os
import urllib.request
from collections import Counter, defaultdict
from datetime import datetime, timezone

BASE_URL = "https://api-rekrutmen.bkn.go.id/portal/api"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept": "application/json",
}

DATA_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")
RAW_DIR = os.path.join(DATA_DIR, "raw")


def fetch_json(url: str) -> dict:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=45) as resp:
        return json.loads(resp.read().decode("utf-8"))


def slugify(text: str) -> str:
    import re
    s = text.lower().strip()
    s = re.sub(r"[^a-z0-9]+", "-", s)
    return s.strip("-")


def main():
    os.makedirs(RAW_DIR, exist_ok=True)
    print("Fetching SSCASN events...")
    events_resp = fetch_json(f"{BASE_URL}/event")
    events = events_resp.get("data", [])
    with open(os.path.join(RAW_DIR, "events.json"), "w", encoding="utf-8") as f:
        json.dump(events, f, ensure_ascii=False, indent=2)

    all_cpns = []
    event_summaries = []

    for ev in events:
        eid = ev["event_id"]
        ename = ev["nama_event"]
        print(f"Fetching formasi for: {ename} ({eid})...")
        spf_resp = fetch_json(f"{BASE_URL}/spf/{eid}")
        rows = spf_resp.get("data", [])
        total_kuota = sum((r.get("jumlah") or 0) for r in rows)
        jenis_counter = Counter(r.get("jenis_pengadaan") for r in rows)

        event_summaries.append({
            "event_id": eid,
            "nama_event": ename,
            "total_formasi_rows": len(rows),
            "total_kuota": total_kuota,
            "jenis_pengadaan": dict(jenis_counter),
        })

        with open(os.path.join(RAW_DIR, f"spf_{eid}.json"), "w", encoding="utf-8") as f:
            json.dump(rows, f, ensure_ascii=False)

        for r in rows:
            if r.get("jenis_pengadaan") == "CPNS":
                all_cpns.append(r)

    print(f"\nTotal CPNS rows: {len(all_cpns)}, total kuota: {sum((r.get('jumlah') or 0) for r in all_cpns)}")

    # Build normalized CPNS dataset
    normalized_cpns = []
    instansi_agg = defaultdict(lambda: {
        "nama": "",
        "slug": "",
        "in_sscasn": True,
        "total_formasi": 0,
        "total_kuota": 0,
        "jenis_formasi": Counter(),
        "group_pendidikan": Counter(),
        "jabatan_counter": Counter(),
        "jabatan_kuota": Counter(),
        "lokasi_counter": Counter(),
        "penghasilan_min_list": [],
        "penghasilan_max_list": [],
        "usia_min_list": [],
        "usia_max_list": [],
        "disabilitas_kuota": 0,
        "butuh_str_rows": 0,
        "sample_persyaratan": [],
        "persyaratan_seen": set(),
    })

    for r in all_cpns:
        inst_name = (r.get("instansi") or "").strip()
        if not inst_name:
            continue
        jumlah = int(r.get("jumlah") or 0)
        jf = (r.get("jenis_formasi") or "UMUM").strip()
        gp = (r.get("group_pendidikan") or "Lainnya").strip()
        jabatan = (r.get("nama_jabatan") or "").strip()
        lokasi = (r.get("lokasi_formasi") or "").strip()
        is_dis = str(r.get("is_disabilitas") or "0") == "1" or "DISABILITAS" in jf.upper()
        butuh_str = str(r.get("is_butuh_str") or "0") == "1"

        pmin = r.get("penghasilan_min")
        pmax = r.get("penghasilan_max")
        umin = r.get("usia_min")
        umax = r.get("usia_max")

        persyaratan_list = []
        for p in (r.get("persyaratan") or []):
            pname = (p.get("nama") or "").strip()
            if pname:
                persyaratan_list.append({
                    "nama": pname,
                    "mandatory": p.get("mandatory", 1),
                    "jenis_formasi_nama": p.get("jenis_formasi_nama"),
                })

        norm_row = {
            "id": r.get("id"),
            "instansi": inst_name,
            "instansi_slug": slugify(inst_name),
            "jenis_pengadaan": r.get("jenis_pengadaan"),
            "jenis_formasi": jf,
            "jabatan_kode": r.get("jabatan_kode"),
            "nama_jabatan": jabatan,
            "group_pendidikan": gp,
            "nama_pendidikan": (r.get("nama_pendidikan") or "").strip(),
            "lokasi_formasi": lokasi,
            "is_disabilitas": is_dis,
            "is_butuh_str": butuh_str,
            "jumlah": jumlah,
            "usia_min": umin,
            "usia_max": umax,
            "jobdesc": (r.get("jobdesc") or "").strip(),
            "penghasilan_min": pmin,
            "penghasilan_max": pmax,
            "persyaratan": persyaratan_list,
        }
        normalized_cpns.append(norm_row)

        agg = instansi_agg[inst_name]
        agg["nama"] = inst_name
        agg["slug"] = slugify(inst_name)
        agg["total_formasi"] += 1
        agg["total_kuota"] += jumlah
        agg["jenis_formasi"][jf] += jumlah
        for g in [x.strip() for x in gp.split("|") if x.strip()]:
            agg["group_pendidikan"][g] += jumlah
        if jabatan:
            agg["jabatan_counter"][jabatan] += 1
            agg["jabatan_kuota"][jabatan] += jumlah
        if lokasi:
            # Extract top-level unit / region
            top_loc = lokasi.split("|")[0].strip() if "|" in lokasi else lokasi
            agg["lokasi_counter"][top_loc] += jumlah
        if pmin and pmin > 0:
            agg["penghasilan_min_list"].append(pmin)
        if pmax and pmax > 0:
            agg["penghasilan_max_list"].append(pmax)
        if umin is not None:
            agg["usia_min_list"].append(umin)
        if umax is not None:
            agg["usia_max_list"].append(umax)
        if is_dis:
            agg["disabilitas_kuota"] += jumlah
        if butuh_str:
            agg["butuh_str_rows"] += 1
        for p in persyaratan_list:
            if p["nama"] not in agg["persyaratan_seen"] and len(agg["sample_persyaratan"]) < 15:
                agg["persyaratan_seen"].add(p["nama"])
                agg["sample_persyaratan"].append(p["nama"])

    instansi_summary = []
    for name, agg in sorted(instansi_agg.items(), key=lambda kv: -kv[1]["total_kuota"]):
        instansi_summary.append({
            "nama": agg["nama"],
            "slug": agg["slug"],
            "in_sscasn": True,
            "total_formasi": agg["total_formasi"],
            "total_kuota": agg["total_kuota"],
            "jenis_formasi": dict(agg["jenis_formasi"]),
            "group_pendidikan": dict(agg["group_pendidikan"]),
            "top_jabatan": [
                {"nama": k, "kuota": v, "formasi_rows": agg["jabatan_counter"][k]}
                for k, v in agg["jabatan_kuota"].most_common(15)
            ],
            "unique_jabatan_count": len(agg["jabatan_counter"]),
            "top_lokasi": [
                {"lokasi": k, "kuota": v}
                for k, v in agg["lokasi_counter"].most_common(15)
            ],
            "penghasilan_min": min(agg["penghasilan_min_list"]) if agg["penghasilan_min_list"] else None,
            "penghasilan_max": max(agg["penghasilan_max_list"]) if agg["penghasilan_max_list"] else None,
            "usia_min": min(agg["usia_min_list"]) if agg["usia_min_list"] else None,
            "usia_max": max(agg["usia_max_list"]) if agg["usia_max_list"] else None,
            "disabilitas_kuota": agg["disabilitas_kuota"],
            "butuh_str_rows": agg["butuh_str_rows"],
            "sample_persyaratan": agg["sample_persyaratan"],
        })

    meta = {
        "scraped_at": datetime.now(timezone.utc).isoformat(),
        "source": "https://sscasn.bkn.go.id/daftar-formasi/",
        "events": event_summaries,
        "cpns_total_rows": len(normalized_cpns),
        "cpns_total_kuota": sum(r["jumlah"] for r in normalized_cpns),
        "cpns_instansi_count": len(instansi_summary),
    }

    with open(os.path.join(DATA_DIR, "cpns_formasi.json"), "w", encoding="utf-8") as f:
        json.dump(normalized_cpns, f, ensure_ascii=False)
    with open(os.path.join(DATA_DIR, "sscasn_instansi_summary.json"), "w", encoding="utf-8") as f:
        json.dump(instansi_summary, f, ensure_ascii=False, indent=2)
    with open(os.path.join(DATA_DIR, "sscasn_meta.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=2)

    # Fetch dasar-hukum regulations
    print("Fetching SSCASN dasar hukum...")
    try:
        dh_resp = fetch_json(f"{BASE_URL}/dasar-hukum")
        dh_groups = []
        for grp in dh_resp.get("data", []):
            docs = []
            for doc in grp.get("dasar_hukum", []):
                raw_path = (doc.get("path") or "").strip()
                if raw_path:
                    pdf_url = raw_path if raw_path.startswith("http") else f"https://api-rekrutmen.bkn.go.id/{raw_path.lstrip('/')}"
                else:
                    pdf_url = None
                docs.append({
                    "id": doc.get("id"),
                    "nama": (doc.get("nama") or "").strip(),
                    "tentang": (doc.get("tentang") or "").strip() or None,
                    "tanggal": doc.get("tanggal"),
                    "pdf_url": pdf_url,
                })
            dh_groups.append({
                "event_id": grp.get("event_id"),
                "event_nama": (grp.get("event_nama") or "").strip(),
                "dasar_hukum": docs,
            })
        with open(os.path.join(DATA_DIR, "dasar_hukum.json"), "w", encoding="utf-8") as f:
            json.dump(dh_groups, f, ensure_ascii=False, indent=2)
        print(f"Saved {len(dh_groups)} dasar hukum groups to data/dasar_hukum.json")
    except Exception as e:
        print(f"Warning: failed to fetch dasar-hukum: {e}")

    print("Saved normalized CPNS data and summaries to data/")


if __name__ == "__main__":
    main()

