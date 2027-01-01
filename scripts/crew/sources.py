"""Téléchargement facultatif des seules données CC0 requises par export.py."""
import hashlib
from pathlib import Path
import shutil
import sys
import urllib.request
import zipfile

ROOT = Path(sys.argv[1])
REV = "a8bc2d54ff0ac92e78ff71431b1023eda42bf482"
BASE = f"https://raw.githubusercontent.com/makehumancommunity/makehuman/{REV}/makehuman/data/"
PACK = "https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip"
DIGEST = "b542127a8e25547c7c29c19f2d1d2adb9a664c80396ecd694095dbc8028a0107"


def download(url, dest):
    if dest.exists():
        return
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(".part")
    with urllib.request.urlopen(url, timeout=180) as src, tmp.open("wb") as out:
        shutil.copyfileobj(src, out)
    tmp.replace(dest)


files = ["3dobjs/base.obj", "eyes/high-poly/high-poly.obj", "eyes/high-poly/high-poly.mhclo"]
for target in ("african-male-young", "asian-female-young", "caucasian-male-young", "caucasian-male-old"):
    files.append(f"targets/macrodetails/{target}.target")
for item in files:
    download(BASE + item, ROOT / Path(item).name)
for ancestry in ("african", "asian", "caucasian"):
    for unit in ("mouth-open", "eye-left-closure", "eye-right-closure"):
        download(BASE + f"targets/expression/units/{ancestry}/{unit}.target",
                 ROOT / f"{ancestry}-{unit}.target")

archive = ROOT / "mh.zip"
download(PACK, archive)
with archive.open("rb") as stream:
    if hashlib.file_digest(stream, "sha256").hexdigest() != DIGEST:
        raise ValueError("Le paquet système a changé. Vérifier la révision et les licences.")
required = [
    "skins/young_african_male/young_darkskinned_male_diffuse.png",
    "skins/young_asian_female/young_lightskinned_female_diffuse3.png",
    "skins/young_caucasian_male/young_lightskinned_male_diffuse.png",
    "skins/middleage_caucasian_male/middleage_lightskinned_male_diffuse.png",
]
required.extend("eyes/materials/" + color + "_eye.png" for color in ("brownlight", "grey", "green"))
required.extend("eyebrows/eyebrow001/eyebrow001" + suffix for suffix in (".obj", ".mhclo", ".png"))
required.extend("clothes/male_worksuit01/male_worksuit01" + suffix for suffix in (
    ".obj", ".mhclo", "_ao.png", "_diffuse.png", "_normal.png"))
with zipfile.ZipFile(archive) as pack:
    for resource in required:
        pack.extract(resource, ROOT)
print("Données de l'atelier prêtes dans", ROOT)
