# /// script
# requires-python = ">=3.10"
# dependencies = ["pillow>=10.1", "pillow-heif>=0.16"]
# ///
"""Puts screen-sized copies of your photos into Pictures\\Album.

    uv run import_photos.py "C:\\Users\\you\\Downloads\\Album.zip"
    uv run import_photos.py "D:\\Camera" --album Holidays

Accepts folders and zip files (Google Photos). Converts HEIC and .JPG to .jpg, rotates
portraits correctly and keeps the date taken. The originals are not changed.
"""
import argparse
import io
import sys
import zipfile
from pathlib import Path

from PIL import Image, ImageCms, ImageOps
from pillow_heif import register_heif_opener

register_heif_opener()
ENDINGS = {".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif", ".tif", ".tiff", ".bmp"}
LONGEST_SIDE = 2560
ORIENTATION = 0x0112


def pictures_folder() -> Path:
    """The real Pictures folder, even if OneDrive has moved it."""
    if sys.platform == "win32":
        import os
        import winreg

        key = r"Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders"
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, key) as folders:
            return Path(os.path.expandvars(winreg.QueryValueEx(folders, "My Pictures")[0]))
    return Path.home() / "Pictures"


def photos(source: Path):
    """Yields (name, bytes) of all photos in a folder, a zip file or a single file."""
    if source.is_dir():
        for path in sorted(source.rglob("*")):
            if path.is_file() and path.suffix.lower() in ENDINGS:
                yield path.name, path.read_bytes()
    elif zipfile.is_zipfile(source):
        with zipfile.ZipFile(source) as archive:
            for entry in archive.infolist():
                if not entry.is_dir() and Path(entry.filename).suffix.lower() in ENDINGS:
                    yield Path(entry.filename).name, archive.read(entry)
    else:
        yield source.name, source.read_bytes()


def to_srgb(image: Image.Image) -> Image.Image:
    """Phone photos often use Display P3 and look pale without conversion."""
    profile = image.info.get("icc_profile")
    if profile:
        try:
            image = ImageCms.profileToProfile(image, ImageCms.ImageCmsProfile(io.BytesIO(profile)), ImageCms.createProfile("sRGB"), outputMode="RGB")
        except ImageCms.PyCMSError:
            pass  # unusable profile: leave the colours as they are
    return image.convert("RGB")


def convert(data: bytes) -> bytes:
    with Image.open(io.BytesIO(data)) as original:
        exif = original.getexif()
        image = to_srgb(ImageOps.exif_transpose(original))
    image.thumbnail((LONGEST_SIDE, LONGEST_SIDE), Image.Resampling.LANCZOS)
    exif[ORIENTATION] = 1
    result = io.BytesIO()
    image.save(result, "JPEG", quality=88, exif=exif)
    return result.getvalue()


def store(folder: Path, name: str, jpeg: bytes) -> None:
    """Never overwrites an existing photo; an identical one is kept once."""
    stem, number = Path(name).stem, 1
    target = folder / f"{stem}.jpg"
    while target.exists():
        if target.read_bytes() == jpeg:
            return
        number += 1
        target = folder / f"{stem} ({number}).jpg"
    target.write_bytes(jpeg)


def main() -> int:
    parser = argparse.ArgumentParser(description="Prepare photos for the Photo Frame widget")
    parser.add_argument("source", type=Path, help="folder, zip file or single photo")
    parser.add_argument("--album", default="Album", help="name of the album in Pictures (default: Album)")
    parser.add_argument("--pictures", type=Path, help="use a different Pictures folder")
    options = parser.parse_args()
    if not options.source.exists():
        parser.error(f"not found: {options.source}")

    target = (options.pictures or pictures_folder()) / options.album
    if options.source.is_dir() and target.resolve().is_relative_to(options.source.resolve()):
        parser.error("The album must not be inside the source folder. Choose another source folder.")
    target.mkdir(parents=True, exist_ok=True)

    done = 0
    failed: list[str] = []
    for name, data in photos(options.source):
        try:
            store(target, name, convert(data))
            done += 1
        except (OSError, ValueError, Image.DecompressionBombError):
            failed.append(name)
    print(f"{done} photos are in {target}")
    if failed:
        print("Unreadable, skipped:", ", ".join(failed))
    return 0 if done else 1


if __name__ == "__main__":
    raise SystemExit(main())
