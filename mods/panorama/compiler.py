"""Compile Source 2 resources in a private Workshop Tools staging tree."""

import os
from pathlib import Path
import subprocess

SOURCE = Path(__file__).resolve().parent
ADDON = SOURCE.parents[1]
DEFAULT_CS2 = ADDON.parents[2] if len(ADDON.parents) > 2 else ADDON
if not (DEFAULT_CS2 / "game/csgo/gameinfo.gi").is_file():
    DEFAULT_CS2 = Path.home() / ".local/share/Steam/steamapps/common/Counter-Strike Global Offensive"
CS2 = Path(os.environ.get("CALCULATOR_CS2_DIR", DEFAULT_CS2)).expanduser().resolve()
STEAM = CS2.parents[2]
WORK = ADDON / ".build-tools/cs2"
STAGED_RUNTIME = WORK / "windows-runtime"
DEFAULT_RUNTIME = (STAGED_RUNTIME if (STAGED_RUNTIME / "game/bin/win64/resourcecompiler.exe").is_file()
                   else Path.home() / ".local/share/cs2-workshop-tools/windows-runtime")
TOOL_RUNTIME = Path(os.environ.get("CS2_WORKSHOP_WINDOWS_RUNTIME", DEFAULT_RUNTIME)).expanduser()
TOOL_BIN = TOOL_RUNTIME / "game/bin/win64"
DEFAULT_BIN = TOOL_BIN if (TOOL_BIN / "resourcecompiler.exe").is_file() else CS2 / "game/bin/win64"
BIN = Path(os.environ.get("CALCULATOR_COMPILER_BIN", DEFAULT_BIN)).expanduser().absolute()
BIN_GAME = BIN.resolve().parents[1] / "csgo"
COMPILER_GAME = BIN_GAME if (BIN_GAME / "gameinfo.gi").is_file() else CS2 / "game/csgo"
PROTON = Path(os.environ.get("CALCULATOR_PROTON", CS2.parent / "Proton - Experimental/proton"))
PROTON_DIRECTORY = PROTON.resolve().parent.name
PREFIX_NAMES = {"Proton - Experimental": "proton-experimental", "Proton 10.0": "proton"}
DEFAULT_PREFIX = WORK / PREFIX_NAMES.get(PROTON_DIRECTORY, f"proton-{PROTON_DIRECTORY}")
PREFIX = Path(os.environ.get("CALCULATOR_PROTON_PREFIX", DEFAULT_PREFIX))
PROTON_ENV = {
    **os.environ,
    "STEAM_COMPAT_CLIENT_INSTALL_PATH": str(STEAM),
    "STEAM_COMPAT_DATA_PATH": str(PREFIX),
    "WINEDEBUG": "-all",
}


def win(path):
    return "Z:" + str(path.absolute()).replace("/", "\\")


def tool(exe, arguments, log_name):
    log_path = WORK / log_name
    with log_path.open("w", encoding="utf-8") as log:
        result = subprocess.run(
            [PROTON, "runinprefix", exe, *arguments], cwd=CS2, env=PROTON_ENV,
            stdout=log, stderr=subprocess.STDOUT, check=False,
        )
    if result.returncode:
        raise RuntimeError(f"{exe} exited with {result.returncode}. See {log_path}")


def compile_source(game, source, target, *args):
    tool(game.parent / "bin/win64/resourcecompiler.exe", [
        "-i", win(source), "-game", win(game),
        "-addon", "calculator", "-nop4", "-noassert", "-fshallow", "-vulkan", *args,
    ], f"compile-{source.name}.log")
    if not target.is_file():
        raise RuntimeError(f"Resource compiler did not generate {target}. See {WORK}")
    print(f"Compiled {source.name}", flush=True)


def stage_tools(target):
    # The Windows compiler may live outside Steam. Pair it with Valve's
    # current VPK catalog for the installed game, without modifying either.
    catalog = CS2 / "game/bin/win64/vpk.signatures"
    if not catalog.exists() or catalog.read_bytes() == (BIN / catalog.name).read_bytes():
        target.symlink_to(BIN.parent)
        return
    (target / "win64").mkdir(parents=True)
    for entry in BIN.parent.iterdir():
        if entry.name != "win64":
            (target / entry.name).symlink_to(entry)
    for entry in BIN.iterdir():
        (target / "win64" / entry.name).symlink_to(catalog if entry.name == catalog.name else entry)


def stage_compiler_tree(stage):
    # Valve resolves addon resources relative to sibling content/ and game/
    # trees. Give this compilation its own addon paths and link the base game.
    for folder, original in (("content", CS2 / "content"), ("game", COMPILER_GAME.parent)):
        root = stage / folder
        root.mkdir()
        for entry in original.iterdir():
            if folder == "game" and entry.name == "bin":
                stage_tools(root / "bin")
            elif entry.name != "csgo_addons":
                (root / entry.name).symlink_to(entry)
        (root / "csgo_addons/calculator/maps").mkdir(parents=True)
    content = stage / "content/csgo_addons/calculator"
    output = stage / "game/csgo_addons/calculator"
    return content, output


def bundle(game, script):
    vendor = ADDON / ".build-tools/panorama/npm"
    esbuild = vendor / "node_modules/esbuild"
    version = "0.28.2"
    metadata = esbuild / "package.json"
    if not metadata.is_file() or f'"version": "{version}"' not in metadata.read_text(encoding="utf-8"):
        subprocess.run(["npm", "install", "--prefix", vendor, "--no-package-lock", "--no-save",
                        f"esbuild@{version}"], cwd=ADDON, check=True)

    script.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run([
        "node", "mods/panorama/bundle.js", esbuild / "lib/main.js", script, game,
    ], cwd=ADDON, check=True)
    subprocess.run(["node", "--check", script], check=True)


def prepare():
    if not (CS2 / "game/csgo/gameinfo.gi").is_file():
        raise FileNotFoundError(f"CS2 is missing at {CS2}. Set CALCULATOR_CS2_DIR to its install path.")
    if not PROTON.is_file():
        raise FileNotFoundError(f"Proton is missing at {PROTON}. Set CALCULATOR_PROTON to its path.")
    if not (BIN / "resourcecompiler.exe").is_file():
        raise FileNotFoundError(f"Workshop Tools are missing at {BIN}. Set CALCULATOR_COMPILER_BIN to their path.")
    WORK.mkdir(parents=True, exist_ok=True)
    PREFIX.mkdir(parents=True, exist_ok=True)
