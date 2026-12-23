"""Generate a native Panorama addon for Dota 2."""
import argparse
import json
import os
import time
from pathlib import Path
import shutil
import sys
import tempfile

SOURCE = Path(__file__).resolve().parent
sys.path.insert(0, str(SOURCE.parent / "panorama"))
from build_ui import generate
from package_vpk import create_vpk, read_vpk
from compiler import ADDON, WORK, bundle, compile_source, prepare, stage_compiler_tree

DOTA = Path(os.environ.get("CALCULATOR_DOTA2_DIR", Path.home() / ".local/share/Steam/steamapps/common/dota 2 beta"))
INSTALL = DOTA / "game/dota_addons/roselt_calculator"


def sources(content):
    resources = generate(ADDON, content, script="file://{resources}/scripts/custom_game/calculator.js")
    layout = content / "panorama/layout/custom_game/calculator.xml"
    shutil.copyfile(SOURCE / "custom_ui_manifest.xml", layout.with_name("custom_ui_manifest.xml"))
    with (content / "panorama/styles/custom_game/calculator.css").open("a") as css:
        css.write((SOURCE / "dota.css").read_text())
    bundle("dota2", content / "panorama/scripts/custom_game/calculator.js")
    return resources


def package(output):
    listing = json.loads((SOURCE / "workshop/listing.json").read_text())
    folder = ADDON / ".build-tools/dota2/workshop"
    folder.mkdir(parents=True, exist_ok=True)
    path = folder / f"{listing['id']}.vpk"
    files = {file.relative_to(output).as_posix(): file.read_bytes()
             for file in output.rglob("*") if file.is_file()}
    path.write_bytes(create_vpk(files))
    if read_vpk(path) != files:
        raise ValueError("Workshop VPK failed verification")
    (folder / "publish_data.txt").write_text(
        '"publish_data"\n{\n'
        f'    "title" "{listing["title"]}"\n'
        f'    "source_folder" "{INSTALL.name}"\n'
        f'    "publish_time" "{int(time.time())}"\n'
        f'    "publish_time_readable" "{time.strftime("%m/%d/%Y %I:%M:%S %p")}"\n'
        '}\n'
    )
    print(f"Verified {len(files)} files in {path}")


def build(smoke=False):
    if not (DOTA / "game/dota/gameinfo.gi").is_file():
        raise FileNotFoundError("Set CALCULATOR_DOTA2_DIR to your Dota 2 install.")
    prepare()
    with tempfile.TemporaryDirectory(dir=WORK, prefix="dota-") as directory:
        stage = Path(directory)
        content, output = stage_compiler_tree(stage)
        shutil.copytree(SOURCE / "game", output, dirs_exist_ok=True)
        shutil.copyfile(output / "addoninfo.txt", content / "addoninfo.txt")
        resources = sources(content)
        if smoke:
            with (content / "panorama/scripts/custom_game/calculator.js").open("a") as script:
                script.write((SOURCE.parent / "panorama/smoke.js").read_text())
        for path in ("layout/custom_game/calculator.xml", "layout/custom_game/custom_ui_manifest.xml"):
            file = Path("panorama") / path
            compile_source(stage / "game/csgo", content / file, output / file.with_suffix(".vxml_c"))
        for path in [*resources, "panorama/scripts/custom_game/calculator.vjs_c", "panorama/styles/custom_game/calculator.vcss_c"]:
            if not (output / path).is_file():
                raise FileNotFoundError(path)
        if not smoke:
            package(output)
        shutil.copytree(output, INSTALL, dirs_exist_ok=True)
        print("Installed", INSTALL)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--smoke", action="store_true")
    build(**vars(parser.parse_args()))
