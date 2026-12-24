#!/usr/bin/env bash
# Run the local project with Steam already running. Never publish or subscribe.
set -eu
project="$(cd "$(dirname "$0")" && pwd -P)"
common="${STEAM_COMMON:-$HOME/.local/share/Steam/steamapps/common}"
runtime="$common/SteamLinuxRuntime_4/run"
game="$common/sbox"

# -rungame retains literal quotes when the absolute project path contains spaces.
if [[ "$project" == *" "* ]]; then
    cache="${XDG_CACHE_HOME:-$HOME/.cache}/roselt-calculator"
    mkdir -p "$cache"
    if [[ ! "$cache/sbox" -ef "$project" ]]; then
        ln -sT "$project" "$cache/sbox"
    fi
    project="$cache/sbox"
fi

if [[ ! -f "$project/Assets/scenes/calculator.scene_c" ]]; then
    echo "Open $project/roselt_calculator.sbproj in the s&box editor once to compile the scene." >&2
    exit 1
fi

cd "$game"
export SteamAppId=590830 SteamGameId=590830
exec "$runtime" -- ./sbox -rungame "$project/roselt_calculator.sbproj" "$@"
