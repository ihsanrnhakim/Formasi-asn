import json
import os
import re
import ssl
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from html.parser import HTMLParser

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(BASE_DIR, "data")
REGISTRY_PATH = os.path.join(BASE_DIR, "scripts", "instansi_registry.json")

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
}

CASN_KEYWORDS = re.compile(
    r"(cpns|casn|pppk|formasi|pengumuman|rekrutmen|seleksi|penerimaan|sscasn|\.pdf)",
    re.IGNORECASE,
)
EMAIL_REGEX = re.compile(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.go\.id", re.IGNORECASE)


class PageParser(HTMLParser):
    def __init__(self, base_url: str):
        super().__init__()
        self.base_url = base_url
        self.in_title = False
        self.title_parts = []
        self.meta_desc = ""
        self.links = []
        self._current_href = None
        self._current_text = []

    def handle_starttag(self, tag, attrs):
        tag_l = tag.lower()
        attr_dict = dict(attrs)
        if tag_l == "title":
            self.in_title = True
        elif tag_l == "meta":
            name = (attr_dict.get("name") or attr_dict.get("property") or "").lower()
            if name in ("description", "og:description") and not self.meta_desc:
                self.meta_desc = (attr_dict.get("content") or "").strip()
        elif tag_l == "a":
            href = (attr_dict.get("href") or "").strip()
            if href and not href.startswith(("#", "javascript:", "mailto:", "tel:")):
                self._current_href = urllib.parse.urljoin(self.base_url, href)
                self._current_text = []

    def handle_endtag(self, tag):
        tag_l = tag.lower()
        if tag_l == "title":
            self.in_title = False
        elif tag_l == "a" and self._current_href:
            text = re.sub(r"\s+", " ", "".join(self._current_text)).strip()
            if text or self._current_href.lower().endswith(".pdf"):
                self.links.append({"text": text[:140] or "Dokumen PDF", "url": self._current_href})
            self._current_href = None
            self._current_text = []

    def handle_data(self, data):
        if self.in_title:
            self.title_parts.append(data)
        if self._current_href is not None:
            self._current_text.append(data)


def slugify(text: str) -> str:
    s = text.lower().strip()
    s = re.sub(r"[^a-z0-9]+", "-", s)
    return s.strip("-")


def fetch_page(url: str):
    ctx_default = ssl.create_default_context()
    ctx_unverified = ssl._create_unverified_context()
    for ctx in (ctx_default, ctx_unverified):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=12, context=ctx) as resp:
                status = resp.status
                final_url = resp.geturl()
                ctype = resp.headers.get("Content-Type", "")
                raw = resp.read(512 * 1024)
                html = raw.decode("utf-8", errors="replace")
                return status, final_url, ctype, html, None
        except urllib.error.HTTPError as e:
            return e.code, url, "", "", f"HTTP {e.code}"
        except ssl.SSLError:
            continue
        except Exception as e:
            return None, url, "", "", str(e)[:120]
    return None, url, "", "", "SSL/Connection error"


def scrape_agency(entry: dict) -> dict:
    urls = entry.get("urls", [])
    best_result = {
        "portal_status": "unreachable",
        "active_url": urls[0] if urls else None,
        "all_urls": urls,
        "http_status": None,
        "page_title": None,
        "meta_description": None,
        "casn_links": [],
        "emails": [],
        "error": None,
        "scraped_at": datetime.now(timezone.utc).isoformat(),
    }

    collected_links = []
    seen_urls = set()
    collected_emails = set()

    for url in urls:
        status, final_url, ctype, html, err = fetch_page(url)
        if status and 200 <= status < 400 and html:
            parser = PageParser(final_url)
            try:
                parser.feed(html)
            except Exception:
                pass
            title = re.sub(r"\s+", " ", "".join(parser.title_parts)).strip()

            # Check if blocked by Cloudflare/WAF
            is_waf = any(k in title.lower() for k in ("just a moment", "attention required", "access denied", "403 forbidden"))
            if best_result["portal_status"] != "online":
                best_result["portal_status"] = "waf_blocked" if is_waf else "online"
                best_result["active_url"] = final_url
                best_result["http_status"] = status
                best_result["page_title"] = title[:160] if title else None
                best_result["meta_description"] = parser.meta_desc[:280] if parser.meta_desc else None
                best_result["error"] = None

            for ln in parser.links:
                u = ln["url"]
                t = ln["text"]
                if u not in seen_urls and (CASN_KEYWORDS.search(t) or CASN_KEYWORDS.search(u)):
                    seen_urls.add(u)
                    collected_links.append({
                        "title": t,
                        "url": u,
                        "is_pdf": u.lower().endswith(".pdf"),
                    })

            for em in EMAIL_REGEX.findall(html):
                collected_emails.add(em.lower())

        elif status in (403, 429) and best_result["portal_status"] == "unreachable":
            best_result["portal_status"] = "waf_blocked"
            best_result["http_status"] = status
            best_result["active_url"] = url
            best_result["error"] = err
        elif best_result["portal_status"] == "unreachable" and not best_result["error"]:
            best_result["http_status"] = status
            best_result["error"] = err

    best_result["casn_links"] = collected_links[:10]
    best_result["emails"] = sorted(collected_emails)[:5]
    return best_result


def main():
    with open(REGISTRY_PATH, "r", encoding="utf-8") as f:
        registry = json.load(f)

    sscasn_path = os.path.join(DATA_DIR, "sscasn_instansi_summary.json")
    with open(sscasn_path, "r", encoding="utf-8") as f:
        sscasn_list = json.load(f)

    sscasn_by_name = {item["nama"]: item for item in sscasn_list}
    registry_by_name = {item["nama"]: item for item in registry}

    out_path = os.path.join(DATA_DIR, "instansi_enriched.json")
    existing_logos = {}
    if os.path.exists(out_path):
        try:
            with open(out_path, "r", encoding="utf-8") as f:
                for item in json.load(f):
                    if item.get("logo_url"):
                        existing_logos[item["nama"]] = item["logo_url"]
        except Exception:
            pass
    # Also scan dist/logos and public/logos by slug so cached logos are never lost
    slug_logos = {}
    for ldir in (os.path.join(BASE_DIR, "dist", "logos"), os.path.join(BASE_DIR, "public", "logos")):
        if os.path.isdir(ldir):
            for fn in os.listdir(ldir):
                stem, _ = os.path.splitext(fn)
                if stem not in slug_logos:
                    slug_logos[stem] = f"/logos/{fn}"

    # Ensure every SSCASN instansi is represented
    all_entries = list(registry)
    for name in sscasn_by_name:
        if name not in registry_by_name:
            all_entries.append({"nama": name, "kategori": "Instansi", "urls": []})

    print(f"Scraping {len(all_entries)} agency websites concurrently...")
    scraped_map = {}
    with ThreadPoolExecutor(max_workers=12) as pool:
        future_map = {pool.submit(scrape_agency, entry): entry for entry in all_entries}
        for fut in as_completed(future_map):
            entry = future_map[fut]
            name = entry["nama"]
            try:
                res = fut.result()
            except Exception as e:
                res = {"portal_status": "unreachable", "error": str(e), "casn_links": [], "emails": []}
            scraped_map[name] = res
            print(f"  [{res['portal_status']:11}] {name} -> {res.get('active_url')} (links: {len(res.get('casn_links', []))})")

    enriched = []
    for entry in all_entries:
        name = entry["nama"]
        sscasn_data = sscasn_by_name.get(name)
        web_data = scraped_map.get(name, {})

        logo_url = existing_logos.get(name) or slug_logos.get(slugify(name))
        if sscasn_data:
            merged = {
                **sscasn_data,
                "kategori": entry.get("kategori", "Instansi"),
                "status_sscasn": "Tersedia di SSCASN",
                "website": web_data,
                "logo_url": logo_url,
            }
        else:
            merged = {
                "nama": name,
                "slug": slugify(name),
                "in_sscasn": False,
                "status_sscasn": "Belum Rilis di SSCASN",
                "kategori": entry.get("kategori", "Instansi"),
                "total_formasi": 0,
                "total_kuota": 0,
                "jenis_formasi": {},
                "group_pendidikan": {},
                "top_jabatan": [],
                "unique_jabatan_count": 0,
                "top_lokasi": [],
                "penghasilan_min": None,
                "penghasilan_max": None,
                "usia_min": None,
                "usia_max": None,
                "disabilitas_kuota": 0,
                "butuh_str_rows": 0,
                "sample_persyaratan": [],
                "website": web_data,
                "logo_url": logo_url,
            }
        enriched.append(merged)

    # Sort: SSCASN agencies first by kuota desc, then non-SSCASN agencies alphabetically
    enriched.sort(key=lambda x: (0 if x["in_sscasn"] else 1, -x["total_kuota"], x["nama"]))

    out_path = os.path.join(DATA_DIR, "instansi_enriched.json")
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(enriched, f, ensure_ascii=False, indent=2)

    online_cnt = sum(1 for x in enriched if x["website"].get("portal_status") == "online")
    print(f"\nDone! Saved {len(enriched)} enriched agencies to {out_path} ({online_cnt} portals online).")


if __name__ == "__main__":
    main()

