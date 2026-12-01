#!/usr/bin/env python3
"""
scripts/fetch_batocera_covers.py
Download official boxart covers for all 60 Top 10 Batocera platform games
from verified libretro-thumbnails repositories into covers/<id>.png.
"""

import os
import sys
import json
import urllib.request
import urllib.parse
from PIL import Image

BASE_DIR = os.path.realpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
COVERS_DIR = os.path.join(BASE_DIR, 'covers')
os.makedirs(COVERS_DIR, exist_ok=True)

sys.path.insert(0, BASE_DIR)
import server

HEADERS = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)'}

EXACT_COVER_MAP = {
    # SNES (10)
    'snes-chrono-trigger': ('Nintendo_-_Super_Nintendo_Entertainment_System', 'Chrono Trigger (USA).png'),
    'snes-super-mario-world': ('Nintendo_-_Super_Nintendo_Entertainment_System', 'Super Mario World (USA).png'),
    'snes-zelda-link-to-the-past': ('Nintendo_-_Super_Nintendo_Entertainment_System', 'Legend of Zelda, The - A Link to the Past (USA).png'),
    'snes-super-metroid': ('Nintendo_-_Super_Nintendo_Entertainment_System', 'Super Metroid (Japan, USA) (En,Ja).png'),
    'snes-final-fantasy-vi': ('Nintendo_-_Super_Nintendo_Entertainment_System', 'Final Fantasy III (USA) (Rev 1).png'),
    'snes-donkey-kong-country-2': ('Nintendo_-_Super_Nintendo_Entertainment_System', "Donkey Kong Country 2 - Diddy's Kong Quest (USA) (En,Fr).png"),
    'snes-street-fighter-ii-turbo': ('Nintendo_-_Super_Nintendo_Entertainment_System', 'Street Fighter II Turbo (USA).png'),
    'snes-mega-man-x': ('Nintendo_-_Super_Nintendo_Entertainment_System', 'Mega Man X (USA) (Rev 1).png'),
    'snes-super-mario-kart': ('Nintendo_-_Super_Nintendo_Entertainment_System', 'Super Mario Kart (USA).png'),
    'snes-earthbound': ('Nintendo_-_Super_Nintendo_Entertainment_System', 'EarthBound (USA).png'),

    # Genesis (10)
    'genesis-sonic-the-hedgehog-2': ('Sega_-_Mega_Drive_-_Genesis', 'Sonic The Hedgehog 2 (USA).png'),
    'genesis-streets-of-rage-2': ('Sega_-_Mega_Drive_-_Genesis', 'Streets of Rage 2 (USA).png'),
    'genesis-gunstar-heroes': ('Sega_-_Mega_Drive_-_Genesis', 'Gunstar Heroes (USA).png'),
    'genesis-shinobi-iii': ('Sega_-_Mega_Drive_-_Genesis', 'Shinobi III - Return of the Ninja Master (USA).png'),
    'genesis-phantasy-star-iv': ('Sega_-_Mega_Drive_-_Genesis', 'Phantasy Star IV (USA).png'),
    'genesis-castlevania-bloodlines': ('Sega_-_Mega_Drive_-_Genesis', 'Castlevania - Bloodlines (USA).png'),
    'genesis-sonic-3-and-knuckles': ('Sega_-_Mega_Drive_-_Genesis', 'Sonic _ Knuckles + Sonic The Hedgehog 3 (USA).png'),
    'genesis-aladdin': ('Sega_-_Mega_Drive_-_Genesis', 'Aladdin (USA).png'),
    'genesis-comix-zone': ('Sega_-_Mega_Drive_-_Genesis', 'Comix Zone (USA).png'),
    'genesis-golden-axe': ('Sega_-_Mega_Drive_-_Genesis', 'Golden Axe (World) (Rev A).png'),

    # Master System (10)
    'mastersystem-phantasy-star': ('Sega_-_Master_System_-_Mark_III', 'Phantasy Star (USA, Europe).png'),
    'mastersystem-alex-kidd-miracle-world': ('Sega_-_Master_System_-_Mark_III', 'Alex Kidd in Miracle World (USA, Europe).png'),
    'mastersystem-wonder-boy-iii': ('Sega_-_Master_System_-_Mark_III', "Wonder Boy III - The Dragon's Trap (USA, Europe).png"),
    'mastersystem-sonic-the-hedgehog': ('Sega_-_Master_System_-_Mark_III', 'Sonic The Hedgehog (USA, Europe, Brazil) (En).png'),
    'mastersystem-shinobi': ('Sega_-_Master_System_-_Mark_III', 'Shinobi (USA, Europe, Brazil) (En) (Rev 1).png'),
    'mastersystem-master-of-darkness': ('Sega_-_Master_System_-_Mark_III', 'Master of Darkness (Europe, Brazil) (En).png'),
    'mastersystem-castle-of-illusion': ('Sega_-_Master_System_-_Mark_III', 'Castle of Illusion Starring Mickey Mouse (USA, Europe, Brazil) (En).png'),
    'mastersystem-golden-axe': ('Sega_-_Master_System_-_Mark_III', 'Golden Axe (USA, Europe, Brazil) (En).png'),
    'mastersystem-r-type': ('Sega_-_Master_System_-_Mark_III', 'R-Type (World).png'),
    'mastersystem-fantasy-zone': ('Sega_-_Master_System_-_Mark_III', 'Fantasy Zone (World) (Rev 1).png'),

    # Game Gear (10)
    'gamegear-sonic-triple-trouble': ('Sega_-_Game_Gear', 'Sonic The Hedgehog - Triple Trouble (USA, Europe, Brazil) (En).png'),
    'gamegear-shining-force-hajya': ('Sega_-_Game_Gear', 'Shining Force - The Sword of Hajya (USA).png'),
    'gamegear-defenders-of-oasis': ('Sega_-_Game_Gear', 'Defenders of Oasis (USA, Europe).png'),
    'gamegear-columns': ('Sega_-_Game_Gear', 'Columns (USA, Europe, Brazil) (En).png'),
    'gamegear-shinobi-ii': ('Sega_-_Game_Gear', 'Shinobi II - The Silent Fury (USA, Europe).png'),
    'gamegear-mega-man': ('Sega_-_Game_Gear', 'Mega Man (USA).png'),
    'gamegear-gunstar-heroes': ('Sega_-_Game_Gear', 'Gunstar Heroes (Japan).png'),
    'gamegear-tails-adventure': ('Sega_-_Game_Gear', 'Tails Adventure (World) (En,Ja).png'),
    'gamegear-road-rash': ('Sega_-_Game_Gear', 'Road Rash (USA).png'),
    'gamegear-ristar': ('Sega_-_Game_Gear', 'Ristar (World).png'),

    # GBA (10)
    'gba-zelda-minish-cap': ('Nintendo_-_Game_Boy_Advance', 'Legend of Zelda, The - The Minish Cap (USA).png'),
    'gba-pokemon-emerald': ('Nintendo_-_Game_Boy_Advance', 'Pokemon - Emerald Version (USA, Europe).png'),
    'gba-metroid-fusion': ('Nintendo_-_Game_Boy_Advance', 'Metroid Fusion (USA).png'),
    'gba-castlevania-aria-of-sorrow': ('Nintendo_-_Game_Boy_Advance', 'Castlevania - Aria of Sorrow (USA).png'),
    'gba-golden-sun': ('Nintendo_-_Game_Boy_Advance', 'Golden Sun (USA, Europe).png'),
    'gba-advance-wars': ('Nintendo_-_Game_Boy_Advance', 'Advance Wars (USA) (Rev 1).png'),
    'gba-mario-and-luigi-superstar-saga': ('Nintendo_-_Game_Boy_Advance', 'Mario _ Luigi - Superstar Saga (USA).png'),
    'gba-mega-man-zero-3': ('Nintendo_-_Game_Boy_Advance', 'Mega Man Zero 3 (USA).png'),
    'gba-fire-emblem': ('Nintendo_-_Game_Boy_Advance', 'Fire Emblem (USA, Australia).png'),
    'gba-mother-3': ('Nintendo_-_Game_Boy_Advance', 'Mother 3 (Japan) [T-En by Chewy, Jeffman and Tomato].png'),

    # Atari 2600 (10)
    'atari2600-pitfall': ('Atari_-_2600', "Pitfall! - Pitfall Harry's Jungle Adventure (USA).png"),
    'atari2600-river-raid': ('Atari_-_2600', 'River Raid (USA).png'),
    'atari2600-space-invaders': ('Atari_-_2600', 'Space Invaders (USA).png'),
    'atari2600-adventure': ('Atari_-_2600', 'Adventure (1978)(Atari - Sears)(NTSC)[CX2613, 49-75154].png'),
    'atari2600-yars-revenge': ('Atari_-_2600', "Yars' Revenge (USA).png"),
    'atari2600-kaboom': ('Atari_-_2600', 'Kaboom! (USA).png'),
    'atari2600-asteroids': ('Atari_-_2600', 'Asteroids (1981)(Atari - Sears)(NTSC)[CX2649, 49-75163].png'),
    'atari2600-frogger': ('Atari_-_2600', 'Frogger (1982)(Parker Bros)(NTSC).png'),
    'atari2600-demon-attack': ('Atari_-_2600', 'Demon Attack (1982)(Imagic)(NTSC).png'),
    'atari2600-centipede': ('Atari_-_2600', 'Centipede (1982)(Atari)(NTSC).png')
}

def main():
    print(f"Starting download of {len(EXACT_COVER_MAP)} official covers...")
    success = 0
    fail = 0

    for gid, (repo, fname) in EXACT_COVER_MAP.items():
        dest = os.path.join(COVERS_DIR, f"{gid}.png")
        if os.path.exists(dest) and os.path.getsize(dest) > 1000:
            print(f"[SKIP] {gid}.png already exists.")
            success += 1
            continue

        quoted = urllib.parse.quote(fname)
        url = f"https://raw.githubusercontent.com/libretro-thumbnails/{repo}/master/Named_Boxarts/{quoted}"
        req = urllib.request.Request(url, headers=HEADERS)

        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                data = resp.read()

            # Follow git symlinks in repository if served as text pointer
            hops = 0
            while not data.startswith(b'\x89PNG') and len(data) < 500 and hops < 5:
                target_name = data.decode('utf-8', errors='ignore').strip()
                quoted_target = urllib.parse.quote(target_name)
                url_target = f"https://raw.githubusercontent.com/libretro-thumbnails/{repo}/master/Named_Boxarts/{quoted_target}"
                req_target = urllib.request.Request(url_target, headers=HEADERS)
                with urllib.request.urlopen(req_target, timeout=15) as resp_target:
                    data = resp_target.read()
                hops += 1

            temp_dest = dest + '.tmp'
            with open(temp_dest, 'wb') as f:
                f.write(data)

            # Validate and optimize image with PIL
            with Image.open(temp_dest) as im:
                im = im.convert('RGBA')
                # Constrain max width/height to 600px maintaining aspect ratio
                max_dim = 600
                resample_filter = getattr(Image, 'Resampling', Image).LANCZOS if hasattr(getattr(Image, 'Resampling', Image), 'LANCZOS') else getattr(Image, 'LANCZOS', getattr(Image, 'ANTIALIAS', None))
                if max(im.size) > max_dim:
                    if resample_filter:
                        im.thumbnail((max_dim, max_dim), resample_filter)
                    else:
                        im.thumbnail((max_dim, max_dim))
                im.save(dest, format='PNG', optimize=True)

            if os.path.exists(temp_dest):
                os.remove(temp_dest)

            size = os.path.getsize(dest)
            print(f"[OK] {gid} -> {dest} ({size} bytes)")
            success += 1
        except Exception as e:
            print(f"[ERROR] Failed to fetch {gid} ({url}): {e}")
            fail += 1

    print(f"\nCompleted: {success} succeeded, {fail} failed.")
    print("Rescanning games catalog to update cover paths...")
    server.scan_roms()
    print("Catalog updated successfully.")

if __name__ == '__main__':
    main()
