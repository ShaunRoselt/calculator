#!/usr/bin/env bash
set -euo pipefail
dota="${CALCULATOR_DOTA2_DIR:-$HOME/.local/share/Steam/steamapps/common/dota 2 beta}"
addon=roselt_calculator
if [[ "${1:-}" == "--workshop" ]]; then
    addon=3860242059
    shift
    if [[ ! -s "$dota/../../workshop/content/570/$addon/$addon.vpk" ]]; then
        echo 'Wait for Steam to finish the Workshop download, or run without --workshop for the local copy.' >&2
        exit 1
    fi
elif [[ ! -f "$dota/game/dota_addons/$addon/panorama/layout/custom_game/custom_ui_manifest.vxml_c" ]]; then
    echo 'Run python3 mods/dota2/build.py first.' >&2
    exit 1
fi
exec steam -applaunch 570 -insecure -fullscreen -w 1920 -h 1080 -novid "$@" +dota_launch_custom_game "$addon" test_basic
