"""Generate Qudio's original, seamless ribbon video and its matching poster.

Requires NumPy, Pillow and FFmpeg (FFMPEG_BINARY or imageio-ffmpeg).
Run from the repository root. The generated files are ordinary static assets.
"""
import math
import os
from pathlib import Path
import subprocess
import sys

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / ".openai/local/media-tools"))
if os.environ.get("FFMPEG_BINARY"):
    ffmpeg = os.environ["FFMPEG_BINARY"]
else:
    import imageio_ffmpeg
    ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()

width, height, fps, seconds = 1280, 720, 24, 12
destination = ROOT / "public/media"
destination.mkdir(parents=True, exist_ok=True)
y, x = np.mgrid[0:height, 0:width].astype(np.float32)
u = (x - width / 2) * math.cos(math.radians(42)) - (y - height / 2) * math.sin(math.radians(42))
stops = [0, .09, .30, .66, .91, 1]
colors = np.array([[157, 189, 187], [157, 189, 187], [92, 146, 150], [26, 83, 92], [154, 191, 186], [154, 191, 186]], dtype=np.float32)
positions = np.linspace(0, 1, 2048)
color_lut = np.stack([np.interp(positions, stops, colors[:, channel]) for channel in range(3)], axis=-1).astype(np.float32)
alpha_lut = np.interp(positions, stops, [0, .30, .70, .85, .40, 0]).astype(np.float32)
vertical = np.clip(np.minimum(y / 150, (height - y) / 130), 0, 1)
radial = np.clip(1 - np.sqrt(((x - width / 2) / 650) ** 2 + ((y - height / 2) / 420) ** 2), 0, 1)
visibility = (vertical * (1 - .42 * radial))[..., None]
bands = [(-570, 165, .55, .2), (-290, 210, .67, 1.6), (0, 185, .62, 3.1), (285, 210, .60, 4.4), (550, 145, .45, 5.5)]

def frame_at(time):
    frame = np.full((height, width, 3), [250, 251, 250], dtype=np.float32)
    for center, band_width, opacity, phase in bands:
        drift = 32 * math.sin(2 * math.pi * time / seconds + phase)
        coordinate = (u - center - drift) / band_width + .5
        index = np.clip(coordinate * 2047, 0, 2047).astype(np.int32)
        alpha = (alpha_lut[index] * opacity)[..., None] * visibility
        frame += (color_lut[index] - frame) * alpha
    return np.clip(frame, 0, 255).astype(np.uint8)

poster = frame_at(0)
Image.fromarray(poster).save(destination / "ribbons-still-v1.webp", quality=88, method=6)
command = [
    ffmpeg, "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24",
    "-s", f"{width}x{height}", "-r", str(fps), "-i", "pipe:0", "-an",
    "-c:v", "libx264", "-preset", "slow", "-crf", "28", "-pix_fmt", "yuv420p",
    "-profile:v", "main", "-level", "3.1", "-movflags", "+faststart",
    str(destination / "ribbons-loop-v1.mp4"),
]
process = subprocess.Popen(command, stdin=subprocess.PIPE, stderr=subprocess.PIPE)
try:
    for number in range(fps * seconds):
        process.stdin.write(frame_at(number / fps).tobytes())
        if number % (fps * 3) == 0:
            print(f"Rendered {number // fps}/{seconds} seconds", flush=True)
    process.stdin.close()
    error = process.stderr.read().decode()
    if process.wait() != 0:
        raise RuntimeError(error)
except Exception:
    process.kill()
    raise
for name in ["ribbons-loop-v1.mp4", "ribbons-still-v1.webp"]:
    print(f"{name}: {(destination / name).stat().st_size:,} bytes")
