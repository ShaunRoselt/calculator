"""Measure the shared HUD before compiling a game or a standalone test."""
import os
from pathlib import Path
import subprocess


def measure_hud(work):
    from ..preview.hud import build_hud

    source = Path(__file__).resolve().parent
    root = source.parents[2]
    build_hud(work / 'hud')
    executable = 'electron.exe' if os.name == 'nt' else 'electron'
    electron = root / 'node_modules/electron/dist' / executable
    subprocess.run([electron, source / 'bake.cjs', work], cwd=root, check=True)
