#!/usr/bin/env python3
import os
import subprocess
import shutil
import urllib.request
from PIL import Image
import io

BASE_DIR = "/home/ubuntu/ascii-platformer"
PS1_DIR = os.path.join(BASE_DIR, "roms", "ps1")
COVERS_DIR = os.path.join(BASE_DIR, "covers")
TMP_DIR = "/tmp/ps1_processing"

def run_cmd(cmd, cwd=None):
    print(f"Running: {' '.join(cmd)}")
    subprocess.check_call(cmd, cwd=cwd)

def process():
    os.makedirs(TMP_DIR, exist_ok=True)
    os.makedirs(COVERS_DIR, exist_ok=True)
    os.makedirs(PS1_DIR, exist_ok=True)

    # 1. Process Tekken 3
    t3_archive = os.path.join(PS1_DIR, "Tekken 3 (U) [SLUS-00402].7z")
    t3_out = os.path.join(PS1_DIR, "Tekken 3 (USA).chd")
    if os.path.exists(t3_archive) and not os.path.exists(t3_out):
        t3_tmp = os.path.join(TMP_DIR, "tekken3")
        os.makedirs(t3_tmp, exist_ok=True)
        print("Extracting Tekken 3...")
        run_cmd(["7z", "x", "-y", t3_archive, f"-o{t3_tmp}"])
        cue_path = os.path.join(t3_tmp, "Tekken 3 (USA).cue")
        print("Creating Tekken 3 CHD...")
        run_cmd(["chdman", "createcd", "-i", cue_path, "-o", t3_out, "-c", "cdzl", "-f"])
        shutil.rmtree(t3_tmp, ignore_errors=True)
        if os.path.exists(t3_archive):
            os.remove(t3_archive)
        print("Tekken 3 CHD created successfully!")
    elif os.path.exists(t3_archive) and os.path.exists(t3_out):
        os.remove(t3_archive)

    # 2. Process WWF SmackDown! 2
    sd2_archive = os.path.join(PS1_DIR, "WWF Smackdown! 2_ Know Your Role.zip")
    sd2_out = os.path.join(PS1_DIR, "WWF SmackDown! 2 - Know Your Role (USA).chd")
    if os.path.exists(sd2_archive) and not os.path.exists(sd2_out):
        sd2_tmp = os.path.join(TMP_DIR, "smackdown2")
        os.makedirs(sd2_tmp, exist_ok=True)
        print("Extracting SmackDown! 2...")
        run_cmd(["7z", "x", "-y", sd2_archive, f"-o{sd2_tmp}"])
        # Find cue file
        cue_file = None
        for root, _, files in os.walk(sd2_tmp):
            for f in files:
                if f.lower().endswith(".cue"):
                    cue_file = os.path.join(root, f)
                    break
            if cue_file:
                break
        if cue_file:
            print(f"Creating SmackDown! 2 CHD from {cue_file}...")
            run_cmd(["chdman", "createcd", "-i", cue_file, "-o", sd2_out, "-c", "cdzl", "-f"])
        shutil.rmtree(sd2_tmp, ignore_errors=True)
        if os.path.exists(sd2_archive):
            os.remove(sd2_archive)
        print("SmackDown! 2 CHD created successfully!")
    elif os.path.exists(sd2_archive) and os.path.exists(sd2_out):
        os.remove(sd2_archive)

    # 3. Ensure Covers
    covers = [
        ("ps1-tekken-3.png", "Tekken%203%20(USA).png"),
        ("ps1-wwf-smackdown-2.png", "WWF%20SmackDown!%202%20-%20Know%20Your%20Role%20(USA).png")
    ]
    for cover_name, remote_name in covers:
        c_path = os.path.join(COVERS_DIR, cover_name)
        if not os.path.exists(c_path):
            url = f"https://raw.githubusercontent.com/libretro-thumbnails/Sony_-_PlayStation/master/Named_Boxarts/{remote_name}"
            print(f"Downloading cover {cover_name} from {url}...")
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
            try:
                with urllib.request.urlopen(req, timeout=15) as resp:
                    data = resp.read()
                    img = Image.open(io.BytesIO(data)).convert("RGB")
                    img.thumbnail((600, 600), Image.LANCZOS)
                    img.save(c_path, format="PNG", optimize=True)
                    print(f"Saved {c_path}")
            except Exception as e:
                print(f"Could not download {cover_name}: {e}")

    shutil.rmtree(TMP_DIR, ignore_errors=True)
    print("All processing finished!")

if __name__ == "__main__":
    process()
