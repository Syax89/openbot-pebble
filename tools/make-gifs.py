# README animations: cuts clips from an emulator recording and frames them like the app.
# Usage: python3 tools/make-gifs.py recording.mkv clips.json   (needs ffmpeg and Pillow)
# clips.json: {"name": {"cuts": [[start, end], ...], "ground": "#RRGGBB", "slash": "#RRGGBB"}}
import json, os, subprocess, sys
from PIL import Image, ImageDraw

W, H, SCALE, FPS = 200, 228, 2, 15
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# How each of the 64 colours looks on the watch: the same table that `pebble screenshot` uses.
REAL = {tuple(bytes.fromhex(k)): tuple(bytes.fromhex(v)) for k, v in json.load(open(os.path.join(root, "tools/real-colours.json"))).items()}


def real(im):
    data = bytearray()
    for p in im.getdata():
        data += bytes(REAL[tuple(min(3, (c + 42) // 85) * 85 for c in p)])
    return Image.frombytes("RGB", im.size, bytes(data))


def frames(video, start, end):
    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-ss", str(start), "-to", str(end), "-i", video, "-vf", "fps=%d" % FPS,
                          "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, check=True).stdout
    n = W * H * 3
    return [Image.frombytes("RGB", (W, H), raw[i:i + n]) for i in range(0, len(raw) - n + 1, n)]


def ground(color, slash):
    im = Image.new("RGB", (480, 536), color)
    d = ImageDraw.Draw(im)
    d.polygon([(300, 0), (480, 0), (480, 150), (310, 536), (90, 536)], fill=slash)
    d.polygon([(278, 0), (292, 0), (82, 536), (68, 536)], fill="#000")
    d.polygon([(54, 50), (456, 44), (450, 512), (48, 516)], fill="#000")      # hard shadow
    d.rectangle((35, 31, 35 + W * SCALE + 9, 31 + H * SCALE + 9), fill="#000")  # frame
    return im


video, clips = sys.argv[1], json.load(open(sys.argv[2]))
for name, clip in clips.items():
    base = ground(clip["ground"], clip["slash"])
    out = []
    for a, b in clip["cuts"]:
        for f in frames(video, a, b):
            im = base.copy()
            im.paste(real(f).resize((W * SCALE, H * SCALE), Image.NEAREST), (40, 36))
            out.append(im)
    # One palette for all frames, and equal neighbours merged, keep the files small.
    strip = Image.new("RGB", (480, 536 * 6))
    for i in range(6):
        strip.paste(out[i * (len(out) - 1) // 5], (0, 536 * i))
    palette = strip.quantize(64, dither=Image.Dither.NONE)
    frames_p, times = [], []
    for im in out:
        q = im.quantize(palette=palette, dither=Image.Dither.NONE)
        if frames_p and q.tobytes() == frames_p[-1].tobytes():
            times[-1] += 1000 // FPS
        else:
            frames_p.append(q)
            times.append(1000 // FPS)
    path = os.path.join(root, "design/readme", name + ".gif")
    frames_p[0].save(path, save_all=True, append_images=frames_p[1:], duration=times, loop=0, optimize=False, disposal=1)
    print(name, len(frames_p), "frames", os.path.getsize(path) // 1024, "KB")
