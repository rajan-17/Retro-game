#!/usr/bin/env python3
"""
scripts/fetch_top_roms.py
Download and extract the Top 10 ROMs for SNES, Genesis, Master System, Game Gear, GBA, and Atari 2600.
"""

import os
import sys
import json
import urllib.request
import urllib.parse
import subprocess
import tempfile
import shutil

BASE_DIR = os.path.realpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
ROMS_DIR = os.path.join(BASE_DIR, 'roms')

COLLECTIONS = {
    'snes': 'No-Intro_Super_Nintendo_SNES',
    'genesis': 'nointro.md',
    'mastersystem': 'nointro.ms-mkiii',
    'gamegear': 'nointro.gg',
    'gba': 'No-Intro_GBA',
    'atari2600': 'nointro.atari-2600'
}

HEADERS = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}

EXACT_MAP = {
    'snes': {
        'Chrono Trigger': 'Chrono Trigger (USA).zip',
        'Super Mario World': 'Super Mario World (USA).zip',
        'The Legend of Zelda: A Link to the Past': 'Legend of Zelda, The - A Link to the Past (USA).zip',
        'Super Metroid': 'Super Metroid (Japan, USA) (En,Ja).zip',
        'Final Fantasy VI': 'Final Fantasy III (USA).zip',
        "Donkey Kong Country 2: Diddy's Kong Quest": "Donkey Kong Country 2 - Diddy's Kong Quest (USA) (En,Fr).zip",
        'Street Fighter II Turbo': 'Street Fighter II Turbo (USA).zip',
        'Mega Man X': 'Mega Man X (USA).zip',
        'Super Mario Kart': 'Super Mario Kart (USA).zip',
        'EarthBound': 'EarthBound (USA).zip'
    },
    'genesis': {
        'Sonic the Hedgehog 2': 'Sonic The Hedgehog 2 (World) (Rev A).7z',
        'Streets of Rage 2': 'Streets of Rage 2 (USA).7z',
        'Gunstar Heroes': 'Gunstar Heroes (USA).7z',
        'Shinobi III: Return of the Ninja Master': 'Shinobi III - Return of the Ninja Master (USA).7z',
        'Phantasy Star IV': 'Phantasy Star IV (USA).7z',
        'Castlevania: Bloodlines': 'Castlevania - Bloodlines (USA).7z',
        'Sonic 3 & Knuckles': 'Sonic & Knuckles + Sonic The Hedgehog 3 (USA) (Lock-on Combination).7z',
        "Disney's Aladdin": 'Aladdin (USA).7z',
        'Comix Zone': 'Comix Zone (USA).7z',
        'Golden Axe': 'Golden Axe (USA) (Rev B) (Sega Smash Pack).7z'
    },
    'mastersystem': {
        'Phantasy Star': 'Phantasy Star (USA, Europe).7z',
        'Alex Kidd in Miracle World': 'Alex Kidd in Miracle World (USA, Europe).7z',
        "Wonder Boy III: The Dragon's Trap": "Wonder Boy III - The Dragon's Trap (USA, Europe).7z",
        'Sonic the Hedgehog (8-bit)': 'Sonic The Hedgehog (USA, Europe, Brazil) (En).7z',
        'Shinobi': 'Shinobi (USA, Europe, Brazil) (En) (Rev 1).7z',
        'Master of Darkness': 'Master of Darkness (Europe, Brazil) (En).7z',
        'Castle of Illusion Starring Mickey Mouse': 'Castle of Illusion Starring Mickey Mouse (USA, Europe, Brazil) (En).7z',
        'Golden Axe (8-bit)': 'Golden Axe (USA, Europe, Brazil) (En).7z',
        'R-Type': 'R-Type (World).7z',
        'Fantasy Zone': 'Fantasy Zone (World) (Rev 1).7z'
    },
    'gamegear': {
        'Sonic the Hedgehog: Triple Trouble': 'Sonic The Hedgehog - Triple Trouble (USA, Europe, Brazil) (En).7z',
        'Shining Force: The Sword of Hajya': 'Shining Force - The Sword of Hajya (USA).7z',
        'Defenders of Oasis': 'Defenders of Oasis (USA, Europe).7z',
        'Columns': 'Columns (USA, Europe, Brazil) (En).7z',
        'Shinobi II: The Silent Objective': 'Shinobi II - The Silent Fury (World).7z',
        'Mega Man (Game Gear)': 'Mega Man (USA).7z',
        'Gunstar Heroes (Game Gear)': 'Gunstar Heroes (Japan).7z',
        'Tails Adventure': 'Tails Adventure (World) (En,Ja).7z',
        'Road Rash': 'Road Rash (USA).7z',
        'Ristar': 'Ristar (World).7z'
    },
    'gba': {
        'The Legend of Zelda: The Minish Cap': 'Legend of Zelda, The - The Minish Cap (USA).7z',
        'Pokémon Emerald Version': 'Pokemon - Emerald Version (USA, Europe).7z',
        'Metroid Fusion': 'Metroid Fusion (USA).7z',
        'Castlevania: Aria of Sorrow': 'Castlevania - Aria of Sorrow (USA).7z',
        'Golden Sun': 'Golden Sun (USA, Europe).7z',
        'Advance Wars': 'Advance Wars (USA) (Rev 1).7z',
        'Mario & Luigi: Superstar Saga': 'Mario & Luigi - Superstar Saga (USA).7z',
        'Mega Man Zero 3': 'Megaman Zero 3 (USA).7z',
        'Fire Emblem': 'Fire Emblem (USA, Australia).7z',
        'Mother 3': 'Mother 3 (Japan).7z'
    },
    'atari2600': {
        'Pitfall!': "Pitfall! - Pitfall Harry's Jungle Adventure (USA).7z",
        'River Raid': 'River Raid (USA).7z',
        'Space Invaders': 'Space Invaders (USA).7z',
        'Adventure': 'Adventure (USA).7z',
        "Yars' Revenge": "Yars' Revenge (USA).7z",
        'Kaboom!': 'Kaboom! (USA).7z',
        'Asteroids': 'Asteroids (USA) (Alt).7z',
        'Frogger': 'Frogger (USA).7z',
        'Demon Attack': 'Demon Attack (USA) (Rev 1).7z',
        'Centipede': 'Centipede (Japan, USA) (En).7z'
    }
}

def get_item_files(item_id):
    """Retrieve all file names in an Internet Archive item."""
    url = f"https://archive.org/metadata/{item_id}"
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=20) as resp:
        data = json.loads(resp.read().decode())
    return [f['name'] for f in data.get('files', [])]

def download_and_extract(item_id, archive_name, target_path):
    """Download archive file from IA and extract the ROM to target_path."""
    encoded_name = urllib.parse.quote(archive_name)
    url = f"https://archive.org/download/{item_id}/{encoded_name}"
    
    with tempfile.TemporaryDirectory() as tmpdir:
        archive_local = os.path.join(tmpdir, os.path.basename(archive_name))
        print(f"Downloading {archive_name} ...")
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=90) as resp, open(archive_local, 'wb') as out_f:
            shutil.copyfileobj(resp, out_f)

        ext_dir = os.path.join(tmpdir, 'extracted')
        os.makedirs(ext_dir, exist_ok=True)

        if archive_name.lower().endswith('.zip'):
            res = subprocess.run(['unzip', '-q', '-o', archive_local, '-d', ext_dir], capture_output=True)
            if res.returncode != 0:
                print(f"Unzip failed: {res.stderr.decode()}")
                return False
        elif archive_name.lower().endswith(('.7z', '.rar')):
            res = subprocess.run(['7z', 'x', '-y', f"-o{ext_dir}", archive_local], capture_output=True)
            if res.returncode != 0:
                print(f"7z failed: {res.stderr.decode()}")
                return False
        else:
            # Direct binary
            shutil.copy(archive_local, target_path)
            return True

        # Find extracted ROM file
        valid_exts = ('.sfc', '.smc', '.md', '.bin', '.gen', '.sms', '.gg', '.gba', '.a26')
        extracted_files = []
        for root, _, files in os.walk(ext_dir):
            for f in files:
                if f.lower().endswith(valid_exts):
                    extracted_files.append(os.path.join(root, f))

        if not extracted_files:
            print(f"No valid ROM found inside {archive_name}")
            return False

        # If multiple files, choose largest
        extracted_files.sort(key=lambda p: os.path.getsize(p), reverse=True)
        chosen = extracted_files[0]
        os.makedirs(os.path.dirname(target_path), exist_ok=True)
        shutil.copy(chosen, target_path)
        print(f"-> Successfully placed {os.path.basename(target_path)} ({os.path.getsize(target_path)} bytes)")
        return True

def main():
    sys.path.insert(0, BASE_DIR)
    import server
    top_games = server.BATOCERA_TOP_CLASSICS

    success_count = 0
    skip_count = 0
    fail_count = 0

    for console, m in EXACT_MAP.items():
        item_id = COLLECTIONS[console]
        print(f"\n==========================================")
        print(f"Processing Console: {console} ({len(m)} games) from {item_id}")
        print(f"==========================================")
        targets = top_games.get(console, [])

        for game in targets:
            title = game['title']
            default_rom = game['default_rom']
            target_path = os.path.join(BASE_DIR, default_rom)

            if os.path.exists(target_path) and os.path.getsize(target_path) > 0:
                print(f"[SKIP] {title} exists at {default_rom}")
                skip_count += 1
                continue

            archive = m.get(title)
            if not archive:
                print(f"[FAIL] No archive mapping for {title}")
                fail_count += 1
                continue

            ok = download_and_extract(item_id, archive, target_path)
            if ok:
                success_count += 1
            else:
                fail_count += 1

    print(f"\n==========================================")
    print(f"Download Summary: {success_count} downloaded, {skip_count} skipped, {fail_count} failed")
    print(f"==========================================")

    print("Rescanning ROMs catalog...")
    server.scan_roms()
    print("Catalog updated successfully.")

if __name__ == '__main__':
    main()
