import json
import os
import re
import ssl
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from html.parser import HTMLParser

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(BASE_DIR, "data")
ENRICHED_PATH = os.path.join(DATA_DIR, "instansi_enriched.json")
LOGOS_DIR = os.path.join(BASE_DIR, "public", "logos")

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/*,*/*;q=0.8",
}


class LogoParser(HTMLParser):
    def __init__(self, base_url: str):
        super().__init__()
        self.base_url = base_url
        self.logo_imgs = []
        self.apple_icons = []
        self.icons = []
        self.og_images = []

    def handle_starttag(self, tag, attrs):
        tag_l = tag.lower()
        d = dict((k.lower(), v) for k, v in attrs if v)
        if tag_l == "img":
            src = d.get("src") or d.get("data-src") or ""
            if not src or src.startswith("data:"):
                return
            meta = " ".join([src, d.get("alt", ""), d.get("class", ""), d.get("id", "")]).lower()
            if any(k in meta for k in ("logo", "lambang", "garuda", "emblem", "brand", "header")):
                if not any(bad in meta for bad in ("facebook", "twitter", "instagram", "youtube", "whatsapp", "tiktok", "playstore", "appstore", "bsre", "kominfo")):
                    self.logo_imgs.append(urllib.parse.urljoin(self.base_url, src))
        elif tag_l == "link":
            rel = d.get("rel", "").lower()
            href = d.get("href", "")
            if not href or href.startswith("data:"):
                return
            abs_u = urllib.parse.urljoin(self.base_url, href)
            if "apple-touch-icon" in rel:
                self.apple_icons.append(abs_u)
            elif "icon" in rel:
                self.icons.append(abs_u)
        elif tag_l == "meta":
            prop = (d.get("property") or d.get("name") or "").lower()
            content = d.get("content", "")
            if prop in ("og:image", "twitter:image") and content and not content.startswith("data:"):
                self.og_images.append(urllib.parse.urljoin(self.base_url, content))


def fetch_bytes(url: str, timeout: int = 10):
    ctx_default = ssl.create_default_context()
    ctx_unverified = ssl._create_unverified_context()
    for ctx in (ctx_default, ctx_unverified):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=timeout, context=ctx) as resp:
                if 200 <= resp.status < 400:
                    ctype = (resp.headers.get("Content-Type") or "").lower()
                    data = resp.read(1024 * 1024)
                    return resp.geturl(), ctype, data
        except ssl.SSLError:
            continue
        except Exception:
            return None, "", b""
    return None, "", b""


def ext_from_ctype_or_url(ctype: str, url: str) -> str | None:
    if "svg" in ctype or url.lower().split("?")[0].endswith(".svg"):
        return ".svg"
    if "png" in ctype or url.lower().split("?")[0].endswith(".png"):
        return ".png"
    if "webp" in ctype or url.lower().split("?")[0].endswith(".webp"):
        return ".webp"
    if "jpeg" in ctype or "jpg" in ctype or url.lower().split("?")[0].endswith((".jpg", ".jpeg")):
        return ".jpg"
    if "icon" in ctype or "x-icon" in ctype or url.lower().split("?")[0].endswith(".ico"):
        return ".ico"
    return None


def find_and_download_logo(inst: dict):
    slug = inst["slug"]
    urls = []
    web = inst.get("website") or {}
    if web.get("active_url"):
        urls.append(web["active_url"])
    for u in web.get("all_urls") or []:
        if u not in urls:
            urls.append(u)

    candidates = []
    for page_url in urls:
        final_u, ctype, raw = fetch_bytes(page_url, timeout=10)
        if raw and "html" in ctype:
            parser = LogoParser(final_u or page_url)
            try:
                parser.feed(raw.decode("utf-8", errors="replace"))
            except Exception:
                pass
            candidates.extend(parser.logo_imgs)
            candidates.extend(parser.apple_icons)
            candidates.extend(parser.icons)
            candidates.extend(parser.og_images)
        # Also try standard /favicon.ico on root
        parsed = urllib.parse.urlparse(page_url)
        if parsed.scheme and parsed.netloc:
            candidates.append(f"{parsed.scheme}://{parsed.netloc}/favicon.ico")

    seen = set()
    for cand in candidates:
        if cand in seen:
            continue
        seen.add(cand)
        _, ctype, img_bytes = fetch_bytes(cand, timeout=8)
        if not img_bytes or len(img_bytes) < 200:
            continue
        # Reject HTML error pages masquerading as images
        if b"<html" in img_bytes[:200].lower() or b"<!doctype" in img_bytes[:200].lower():
            continue
        ext = ext_from_ctype_or_url(ctype, cand)
        if not ext:
            continue
        out_name = f"{slug}{ext}"
        out_path = os.path.join(LOGOS_DIR, out_name)
        with open(out_path, "wb") as f:
            f.write(img_bytes)
        return slug, f"/logos/{out_name}", cand

    return slug, None, None


def main():
    os.makedirs(LOGOS_DIR, exist_ok=True)
    with open(ENRICHED_PATH, "r", encoding="utf-8") as f:
        instansi_list = json.load(f)

    print(f"Fetching logos for {len(instansi_list)} instansi...")
    logo_map = {}
    with ThreadPoolExecutor(max_workers=12) as pool:
        futs = {pool.submit(find_and_download_logo, inst): inst for inst in instansi_list}
        for fut in as_completed(futs):
            slug, local_url, src_url = fut.result()
            logo_map[slug] = local_url
            status = local_url or "FALLBACK_MONOGRAM"
            print(f"  {slug:45} -> {status}")

    for inst in instansi_list:
        inst["logo_url"] = logo_map.get(inst["slug"])

    with open(ENRICHED_PATH, "w", encoding="utf-8") as f:
        json.dump(instansi_list, f, ensure_ascii=False, indent=2)

    ok_cnt = sum(1 for v in logo_map.values() if v)
    print(f"\nDone! Downloaded {ok_cnt}/{len(instansi_list)} agency logos into public/logos/")


if __name__ == "__main__":
    main()

