"""Attach already-copied 1.4 through 11.4 images to their product pages.

Pass eleven product slugs in image-number order. Inspect the artwork before
choosing the mapping; the existing product-photo numbers are not a reliable
guide to the note artwork's product identity.
"""

from __future__ import annotations

import argparse
import html
import json
import re
import subprocess
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
BASE_URL = "https://www.mistandmemories.com/"
ASSET_DIR = ROOT / "assets/products/collection-2026"


def note_image(number: int) -> Path:
    pattern = re.compile(rf"{number}\.4(?:\.(?:jpe?g|png|webp))+", re.I)
    matches = [path for path in ASSET_DIR.iterdir() if path.is_file() and pattern.fullmatch(path.name)]
    if len(matches) != 1:
        raise ValueError(f"Expected one image for {number}.4; found {len(matches)}: {matches}")
    path = matches[0]
    header = path.open("rb").read(12)
    if not (header.startswith(b"\xff\xd8\xff") or header.startswith(b"\x89PNG\r\n\x1a\n")
            or header[:4] == b"RIFF" and header[8:12] == b"WEBP"):
        raise ValueError(f"Invalid image: {path}")
    return path


def update_page(slug: str, product: dict) -> str:
    path = ROOT / f"{slug}.html"
    page = path.read_text(encoding="utf-8")
    found = 0

    def schema(match: re.Match[str]) -> str:
        nonlocal found
        data = json.loads(match.group(2))
        if data.get("@type") != "Product":
            return match.group(0)
        if data.get("name") != product["name"]:
            raise ValueError(f"Unexpected Product schema in {path}")
        found += 1
        data["image"] = [BASE_URL + image for image in product["images"]]
        return match.group(1) + json.dumps(data, ensure_ascii=False) + match.group(3)

    page = re.sub(r'(<script type="application/ld\+json">)(.*?)(</script>)', schema, page, flags=re.S)
    if found != 1:
        raise ValueError(f"Expected one Product schema in {path}; found {found}")
    thumbs = '<div class="thumbs">' + "".join(
        f'<button aria-label="Show image {i}" class="thumb{ " current" if i == 1 else "" }" '
        f'data-photo="{i-1}"><img alt="{html.escape(product["name"], quote=True)} '
        f'photograph {i}" src="{html.escape(src, quote=True)}"/></button>'
        for i, src in enumerate(product["images"], 1)
    ) + '</div>'
    page, count = re.subn(r'<div class="thumbs">.*?</div>', lambda _: thumbs, page, count=1, flags=re.S)
    if count != 1:
        raise ValueError(f"Expected product thumbnails in {path}")
    return page


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--notes", required=True, help="Comma-separated product slugs for images 1.4 to 11.4")
    args = parser.parse_args()
    slugs = [slug.strip().lower() for slug in args.notes.split(",")]

    products_path = ROOT / "js/products.js"
    source = products_path.read_text(encoding="utf-8")
    prefix = "const products="
    if not source.startswith(prefix):
        raise ValueError("Unexpected js/products.js format")
    products, end = json.JSONDecoder().raw_decode(source[len(prefix):])
    by_slug = {product["name"].lower().replace(" ", "-"): product for product in products}
    expected = set(by_slug) - {"siachen"}  # Siachen has its own supplied notes artwork.
    if len(slugs) != 11 or set(slugs) != expected:
        raise ValueError("--notes must name each of the 11 original products exactly once")

    for number, slug in enumerate(slugs, 1):
        packaged = f"assets/products/notes/{slug}-notes.webp"
        if packaged in by_slug[slug]["images"] and (ROOT / packaged).is_file():
            print(f"{by_slug[slug]['name']} already has its notes artwork")
            continue
        relative = note_image(number).relative_to(ROOT).as_posix()
        if relative not in by_slug[slug]["images"]:
            by_slug[slug]["images"].append(relative)
        print(f"{number}.4 -> {by_slug[slug]['name']}")

    pages = {slug: update_page(slug, by_slug[slug]) for slug in slugs}
    products_path.write_text(prefix + json.dumps(products, indent=2, ensure_ascii=False)
                             + source[len(prefix) + end:], encoding="utf-8")
    for slug, content in pages.items():
        (ROOT / f"{slug}.html").write_text(content, encoding="utf-8")
    subprocess.run(["python", str(ROOT / "scripts/build_image_sitemap.py")], cwd=ROOT, check=True)
    print("Updated the product galleries, structured data and image sitemap.")


if __name__ == "__main__":
    main()
