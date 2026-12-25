"""Build a standalone Portal 2: Community Edition map using the installed Strata SDK."""
import argparse
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from xml.etree import ElementTree as ET

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
sys.path.insert(0, str(HERE.parent / "panorama"))
from p2ce.layout import adapt
from source1.room import block, room
from build_ui import generate
from compiler import ADDON, bundle

NAME = "roselt_calculator"
WORK = ADDON / ".build-tools/p2ce"
DEFAULT_GAME = Path.home() / ".local/share/Steam/steamapps/common/Portal 2 Community Edition"
GAME = Path(os.environ.get("P2CE_DIR", DEFAULT_GAME)).expanduser().resolve()
TOOLS = GAME / "bin" / ("win64" if os.name == "nt" else "linux64")


def sdk_tool(name):
    path = TOOLS / (name + ".exe" if os.name == "nt" else name)
    if not path.is_file():
        raise SystemExit(f"Missing {path}. Set P2CE_DIR to the installed game's directory.")
    return path


def sources(content, smoke=False):
    generate(ADDON, content, adapt=adapt, script="file://{scripts}/roselt/calculator.js")
    ui = content / "panorama"
    layouts = ui / "layout/custom_game"
    # The world screen and the interactive window use the same layout.
    background = ET.parse(layouts / "calculator.xml")
    background.find("./scripts/include").set("src", "file://{scripts}/roselt/boot.js")
    background.write(layouts / "roselt_boot.xml", encoding="unicode", short_empty_elements=False)
    shutil.copyfile(HERE / "input.xml", layouts / "roselt_input.xml")
    script = ui / "scripts/roselt/calculator.js"
    bundle("p2ce", script)
    if smoke:
        with script.open("a", encoding="utf-8") as output:
            output.write("\n;$.GetContextPanel().AddClass('RoseltSmoke');\n")
            output.write((HERE.parent / "panorama/smoke.js").read_text(encoding="utf-8"))
    shutil.copyfile(HERE / "boot.js", ui / "scripts/roselt/boot.js")


def build_map(content):
    vmf = room() + block("entity", dict(id=2, classname="info_player_start", origin="0 0 -1136"))
    # A 90-degree 4:3 reference FOV sees 1.5 times the distance vertically.
    # Center the screen on the camera axis and leave room for ultrawide layouts.
    screen = json.loads((HERE / "screen.json").read_text(encoding="utf-8"))
    width, height = screen["width"], screen["height"]
    offset = height / 3
    placement = dict(origin=f"{offset:g} {width / 2:g} {-height / 2:g}", angles="0 180 0",
                     width=width, height=height, panel_scale=2)
    vmf += block("entity", dict(id=3, classname="panorama_screen", **placement, start_active=1,
                                layout="file://{resources}/layout/custom_game/roselt_boot.xml"))
    # Lock the camera, freeze movement and keep the FOV for the whole map.
    vmf += block("entity", dict(id=4, classname="point_viewcontrol", origin=f"{-offset:g} 0 0",
                                targetname="roselt_camera", angles="0 0 0", target="roselt_target",
                                spawnflags=4 | 8 | 16 | 128, fov=90, fov_rate=0, wait=-1))
    vmf += block("entity", dict(id=5, classname="info_target", origin="700 0 0", targetname="roselt_target"))
    vmf += block("entity", dict(id=6, classname="logic_auto", origin="0 0 64", spawnflags=1),
                 block("connections", dict(OnMapSpawn="roselt_camera,Enable,,0.05,-1")))
    compiler = sdk_tool("vbsp")
    source = WORK / f"{NAME}.vmf"
    target = source.with_suffix(".bsp")
    if not target.exists() or not source.exists() or source.read_text() != vmf:
        source.write_text(vmf)
        target.unlink(missing_ok=True)
        with (WORK / "vbsp.log").open("w") as log:
            subprocess.run([compiler, "-game", GAME / "p2ce", source], cwd=GAME,
                           env={**os.environ, "LD_LIBRARY_PATH": str(TOOLS)},
                           stdout=log, stderr=subprocess.STDOUT, check=True)
    (content / "maps").mkdir()
    shutil.copyfile(target, content / "maps" / target.name)


def pack(content, folder):
    # P2:CE lists loose Workshop maps but only mounts the VPKs for play.
    # Keep addon.kv3 and .assets outside so the menu can read them first.
    archive = folder / "pak01_dir.vpk"
    subprocess.run([sdk_tool("vpkeditcli"), "--no-progress", "-o", archive, content],
                   cwd=GAME, env={**os.environ, "LD_LIBRARY_PATH": str(TOOLS)}, check=True)
    if not archive.is_file() or not (folder / "pak01_000.vpk").is_file():
        raise RuntimeError("Missing P2:CE Workshop archive")


def install(path):
    dest = GAME / "p2ce/addons" / NAME
    # Preserve a publisher's Workshop identity, edits and unrelated local maps.
    if dest.exists():
        metadata = dest / "addon.kv3"
        if (dest.is_symlink() or not metadata.is_file()
                or metadata.read_bytes() != (path / "addon.kv3").read_bytes()
                or not (dest / "pak01_dir.vpk").is_file()):
            raise SystemExit(f"Move the previous loose or customized add-on out of {dest} before installing.")
    shutil.copytree(path, dest, dirs_exist_ok=True)
    print(f"Installed {dest}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--install', action='store_true', help='Install in P2CE_DIR/p2ce/addons')
    parser.add_argument('--smoke', action='store_true', help='Run the control tests with a throwaway profile on map load')
    args = parser.parse_args()
    WORK.mkdir(exist_ok=True, parents=True)
    with tempfile.TemporaryDirectory(dir=WORK) as tmp:
        content = Path(tmp) / "content"
        folder = Path(tmp) / NAME
        content.mkdir()
        folder.mkdir()
        build_map(content)
        sources(content, args.smoke)
        pack(content, folder)
        shutil.copyfile(HERE / 'addon.kv3', folder / 'addon.kv3')
        assets = folder / '.assets'
        assets.mkdir()
        shutil.copyfile(ADDON / 'marketing/steam/store/Shortcut Icon.png', assets / 'thumb.png')
        for index in (1, 2):
            shutil.copyfile(ADDON / 'marketing/steam/store/Library Hero.png', assets / f'loading_screen_{index}.png')
        path = (WORK / "smoke" if args.smoke else WORK) / NAME
        if path.exists():
            shutil.rmtree(path)
        shutil.copytree(folder, path)
        print(f"Built {path}")
        if args.install:
            install(path)


if __name__ == "__main__":
    main()
