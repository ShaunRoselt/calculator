"""Build and install the calculator map with the installed CS2 Workshop Tools."""

from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "panorama"))
from compiler import ADDON, CS2, WORK, bundle, compile_source, prepare, stage_compiler_tree
from build_ui import generate
from package_vpk import create_vpk, read_vpk

SOURCE = Path(__file__).resolve().parent
GAME = CS2 / "game/csgo_addons/calculator"
COMPILED_MAP = GAME / "maps/calculator.vpk"
PLAYABLE_MAP = GAME / "maps/.installed-calculator.vpk"
LOCAL_MAP = CS2 / "game/csgo/maps/calculator.vpk"


def compile_map(stage):
    content, output = stage_compiler_tree(stage)
    shutil.copyfile(SOURCE / "addoninfo.txt", content / "addoninfo.txt")
    shutil.copyfile(SOURCE / "addoninfo.txt", output / "addoninfo.txt")
    shutil.copyfile(SOURCE / "maps/calculator.vmap", content / "maps/calculator.vmap")
    game = stage / "game/csgo"
    script = content / "maps/scripts/calculator.js"
    bundle("cs2", script)
    image_resources = generate(ADDON, content)

    resources = [
        ("panorama/layout/custom_game/calculator.xml", "panorama/layout/custom_game/calculator.vxml_c"),
        ("maps/scripts/calculator.js", "maps/scripts/calculator.vjs_c"),
    ]
    for source, target in resources:
        compile_source(game, content / source, output / target)
    calculator_resources = [target for _, target in resources] + image_resources + [
        "panorama/styles/custom_game/calculator.vcss_c",
    ]

    compiled_map = output / "maps/calculator.vpk"
    compile_source(game, content / "maps/calculator.vmap", compiled_map, "-world", "-phys", "-vis", "-nobakedlighting")
    files = read_vpk(compiled_map)
    for name in calculator_resources:
        files[name] = (output / name).read_bytes()
    required_map_resources = {
        "maps/calculator.vmap_c",
        "maps/calculator/world_physics.vmdl_c", "maps/calculator/world_visibility.vvis_c",
    }
    if missing := required_map_resources - files.keys():
        raise RuntimeError("Missing packaged resources: " + ", ".join(sorted(missing)))
    compiled_map.write_bytes(create_vpk(files))
    if files != read_vpk(compiled_map):
        raise RuntimeError("Packaged VPK did not pass resource verification")
    return compiled_map, len(files)


def install_map(package):
    COMPILED_MAP.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(SOURCE / "addoninfo.txt", GAME / "addoninfo.txt")
    # Publish verified copies atomically while CS2 may be reading the current map.
    with tempfile.TemporaryDirectory(dir=COMPILED_MAP.parent) as destination:
        staged = Path(destination) / COMPILED_MAP.name
        for target in (COMPILED_MAP, PLAYABLE_MAP):
            shutil.copyfile(package, staged)
            staged.replace(target)
    if LOCAL_MAP.resolve() != PLAYABLE_MAP:
        with tempfile.TemporaryDirectory(dir=LOCAL_MAP.parent) as destination:
            staged = Path(destination) / LOCAL_MAP.name
            staged.symlink_to(PLAYABLE_MAP)
            staged.replace(LOCAL_MAP)


def build():
    prepare()
    if LOCAL_MAP.is_symlink() and LOCAL_MAP.resolve() not in (COMPILED_MAP, PLAYABLE_MAP):
        raise FileExistsError(f"{LOCAL_MAP} points to a different addon")
    if LOCAL_MAP.exists() and not LOCAL_MAP.is_symlink():
        raise FileExistsError(f"{LOCAL_MAP} already belongs to a separate map")

    with tempfile.TemporaryDirectory(dir=WORK, prefix="build-") as directory:
        package, resource_count = compile_map(Path(directory))
        install_map(package)
    print(f"Installed {LOCAL_MAP} ({resource_count} resources)", flush=True)


if __name__ == "__main__":
    try:
        build()
    except (OSError, RuntimeError, ValueError, subprocess.CalledProcessError) as error:
        print(f"Build failed: {error}", file=sys.stderr)
        sys.exit(1)
