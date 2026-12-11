"""Import named Downloads photos into product galleries and image metadata.

Example:
  python scripts/import_product_photos.py --source "$HOME/Downloads/Mist-new-photos" \
      --notes golden-peak,hunza,indus-oud,haramosh,shandur-sports,karakoram,k2,glacier-wave,broad-peak,fairy-meadows,deosai-night \
      --extras 23:deosai-night,24:fairy-meadows

Check the supplied numbered photos before choosing the --notes mapping.
"""

from __future__ import annotations

import argparse
import html
import json
import re
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BASE_URL = "https://www.mistandmemories.com/"
PRODUCTS_FILE = ROOT / "js/products.js"
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}


def image_source(source_dir: Path, number: int) -> tuple[Path, str]:
    matches = []
    for path in source_dir.iterdir():
        if not path.is_file():
            continue
        parts = path.name.lower().split(".")
        if parts[0] == str(number) and len(parts) > 1 and all(
            f".{part}" in ALLOWED_EXTENSIONS for part in parts[1:]
        ):
            matches.append(path)
    if len(matches) != 1:
        raise ValueError(
            f"Expected exactly one image named {number} in {source_dir}; found: "
            + (", ".join(str(p) for p in matches) or "none")
        )
    path = matches[0]
    header = path.open("rb").read(12)
    if header.startswith(b"\xff\xd8\xff"):
        extension = ".jpg"
    elif header.startswith(b"\x89PNG\r\n\x1a\n"):
        extension = ".png"
    elif header[:4] == b"RIFF" and header[8:12] == b"WEBP":
        extension = ".webp"
    else:
        raise ValueError(f"Not a recognized JPEG, PNG, or WebP image: {path}")
    return path, extension


def parse_products() -> tuple[list[dict], str, str]:
    contents = PRODUCTS_FILE.read_text(encoding="utf-8")
    prefix = "const products="
    if not contents.startswith(prefix):
        raise ValueError("Unexpected js/products.js format")
    products, end = json.JSONDecoder().raw_decode(contents[len(prefix) :])
    return products, prefix, contents[len(prefix) + end :]


def update_page(slug: str, product: dict) -> str:
    path = ROOT / f"{slug}.html"
    contents = path.read_text(encoding="utf-8")
    gallery = product.get("galleryImages", product["images"])
    scripts = re.compile(r'(<script type="application/ld\+json">)(.*?)(</script>)', re.DOTALL)
    found = 0

    def product_schema(match: re.Match[str]) -> str:
        nonlocal found
        data = json.loads(match.group(2))
        if data.get("@type") != "Product":
            return match.group(0)
        if data.get("name") != product["name"]:
            raise ValueError(f"Wrong structured product in {path}")
        found += 1
        data["image"] = [BASE_URL + image for image in gallery]
        return match.group(1) + json.dumps(data, ensure_ascii=False) + match.group(3)

    contents = scripts.sub(product_schema, contents)
    if found != 1:
        raise ValueError(f"Expected one Product schema in {path}; found {found}")

    thumbs_pattern = re.compile(r'<div class="thumbs">.*?</div>', re.DOTALL)
    thumbs = '<div class="thumbs">' + "".join(
        f'<button aria-label="Show image {index}" class="thumb{ " current" if index == 1 else "" }" '
        f'data-photo="{index - 1}"><img alt="{html.escape(product["name"], quote=True)} '
        f'photograph {index}" src="{html.escape(src, quote=True)}"/></button>'
        for index, src in enumerate(gallery, 1)
    ) + '</div>'
    contents, count = thumbs_pattern.subn(lambda _: thumbs, contents, count=1)
    if count != 1:
        raise ValueError(f"Expected gallery thumbnails in {path}")
    return contents


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=Path.home() / "Downloads")
    parser.add_argument("--notes", required=True, help="11 product slugs corresponding to 1 through 11")
    parser.add_argument("--extras", default="", help="Extra photo mappings, e.g. 23:deosai-night,24:fairy-meadows")
    args = parser.parse_args()

    products, prefix, suffix = parse_products()
    slug_to_product = {p.get("slug", p["name"].lower().replace(" ", "-")): p for p in products}
    notes = [slug.strip().lower() for slug in args.notes.split(",")]
    if len(notes) != 11 or set(notes) != set(slug_to_product) - {"siachen"}:
        raise ValueError("--notes must list each of the 11 current product slugs exactly once")
    extras = {}
    for item in filter(None, (entry.strip() for entry in args.extras.split(","))):
        number, slug = item.split(":", 1)
        if int(number) in extras or int(number) in range(1, 12) or slug not in slug_to_product:
            raise ValueError(f"Invalid extra photo mapping: {item}")
        extras[int(number)] = slug

    mappings = [(i, slug) for i, slug in enumerate(notes, 1)] + list(extras.items())
    files = []
    source_dir = args.source.expanduser().resolve(strict=True)
    for number, slug in mappings:
        source, extension = image_source(source_dir, number)
        destination = ROOT / "assets/products/notes" / f"{slug}-notes{extension}" if number <= 11 else \
            ROOT / "assets/products/collection-2026" / f"{number}{extension}"
        if destination.exists() and destination.read_bytes() != source.read_bytes():
            raise FileExistsError(f"Refusing to overwrite a different image: {destination}")
        files.append((source, destination, slug))

    # Preserve the supplied order: other product photos, then the note artwork.
    for source, destination, slug in sorted(files, key=lambda item: item[1].parent.name == "notes"):
        relative = destination.relative_to(ROOT).as_posix()
        if relative not in slug_to_product[slug]["images"]:
            slug_to_product[slug]["images"].append(relative)
        gallery = slug_to_product[slug].get("galleryImages")
        if gallery is not None and relative not in gallery:
            note_index = next((i for i, src in enumerate(gallery) if "/notes/" in src), len(gallery))
            gallery.insert(note_index if destination.parent.name != "notes" else len(gallery), relative)

    changed_pages = {slug: update_page(slug, slug_to_product[slug]) for _, _, slug in files}
    for source, destination, _ in files:
        destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(source, destination)
        print(f"{source.name} -> {destination.relative_to(ROOT)}")
    PRODUCTS_FILE.write_text(prefix + json.dumps(products, indent=2, ensure_ascii=False) + suffix, encoding="utf-8")
    for slug, contents in changed_pages.items():
        (ROOT / f"{slug}.html").write_text(contents, encoding="utf-8")
    subprocess.run(["python", str(ROOT / "scripts/build_image_sitemap.py")], check=True, cwd=ROOT)
    print("Updated galleries, static thumbnails, Product image data, and image sitemap.")


if __name__ == "__main__":
    main()
