"""Build the image sitemap from indexable pages and their visible product images."""

from __future__ import annotations

import json
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlparse
from xml.etree import ElementTree as ET


ROOT = Path(__file__).resolve().parents[1]
SITE = "https://www.mistandmemories.com/"
SITEMAP_NS = "http://www.sitemaps.org/schemas/sitemap/0.9"
IMAGE_NS = "http://www.google.com/schemas/sitemap-image/1.1"

ET.register_namespace("", SITEMAP_NS)
ET.register_namespace("image", IMAGE_NS)


class PageImages(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.images: list[str] = []
        self.product_images: list[str] = []
        self._json_ld = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attributes = dict(attrs)
        if tag == "script" and attributes.get("type") == "application/ld+json":
            self._json_ld = True
        elif tag == "img" and attributes.get("src"):
            self.images.append(attributes["src"])
        elif tag == "source" and attributes.get("srcset"):
            for candidate in attributes["srcset"].split(","):
                self.images.append(candidate.strip().split()[0])

    def handle_endtag(self, tag: str) -> None:
        if tag == "script":
            self._json_ld = False

    def handle_data(self, data: str) -> None:
        if not self._json_ld:
            return
        try:
            structured = json.loads(data)
        except json.JSONDecodeError:
            return
        if structured.get("@type") == "Product":
            urls = structured.get("image", [])
            self.product_images.extend(urls if isinstance(urls, list) else [urls])


def image_url(value: str) -> str:
    parsed = urlparse(value)
    if parsed.scheme and (parsed.scheme != "https" or parsed.netloc not in {
        "mistandmemories.com", "www.mistandmemories.com"
    }):
        raise ValueError(f"Unexpected image domain: {value}")
    relative = parsed.path.lstrip("/")
    if not (ROOT / relative).is_file():
        raise FileNotFoundError(f"Missing referenced image: {relative}")
    return SITE + relative


def main() -> None:
    existing = ET.parse(ROOT / "sitemap.xml")
    pages = [element.text for element in existing.findall(f".//{{{SITEMAP_NS}}}loc")]
    urlset = ET.Element(f"{{{SITEMAP_NS}}}urlset")
    image_count = 0

    for page_url in pages:
        if not page_url or not page_url.startswith(SITE):
            raise ValueError(f"Unexpected page URL: {page_url}")
        relative = page_url[len(SITE):] or "index.html"
        page = ROOT / relative
        parser = PageImages()
        parser.feed(page.read_text(encoding="utf-8"))

        # Product galleries have related-product thumbnails; associate only the
        # product's own photos with its landing page.
        candidates = parser.images if relative in ("index.html", "returns.html", "privacy.html") else parser.product_images
        images = list(dict.fromkeys(image_url(candidate) for candidate in candidates))
        if not images:
            raise ValueError(f"No images found for {page_url}")

        url_element = ET.SubElement(urlset, f"{{{SITEMAP_NS}}}url")
        ET.SubElement(url_element, f"{{{SITEMAP_NS}}}loc").text = page_url
        for url in images:
            entry = ET.SubElement(url_element, f"{{{IMAGE_NS}}}image")
            ET.SubElement(entry, f"{{{IMAGE_NS}}}loc").text = url
        image_count += len(images)

    ET.indent(urlset, space="  ")
    ET.ElementTree(urlset).write(
        ROOT / "image-sitemap.xml", encoding="utf-8", xml_declaration=True
    )
    print(f"Wrote {image_count} image entries across {len(pages)} pages")


if __name__ == "__main__":
    main()
