"""Version stamp per hero clip: "v" in clips.js, a short hash over all of the clip's files.

The site loads clips from media.tristannijs.media with ?v=<stamp> and lets browsers keep them for a year,
so a clip whose files change (re-encoded, new framing, replaced) gets a new stamp and is fetched again.
Run on its own after changing files by hand:  python3 tools/ver.py
"""
import hashlib, json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIST = os.path.join(ROOT, "assets", "clips", "clips.js")
KEYS = ("src", "av1", "hevc", "mob", "poster", "mobposter")

def md5(path):
    h = hashlib.md5()
    with open(path, "rb") as fh:
        for b in iter(lambda: fh.read(1 << 20), b""): h.update(b)
    return h.hexdigest()

def stamp(data):
    for clips in data.values():
        for c in clips:
            parts = [md5(os.path.join(ROOT, c[k])) for k in KEYS if c.get(k) and os.path.exists(os.path.join(ROOT, c[k]))]
            c["v"] = hashlib.md5("".join(parts).encode()).hexdigest()[:8]
    return data

if __name__ == "__main__":
    s = open(LIST).read()
    data = stamp(json.loads(s[s.index("{"):s.rindex("}") + 1]))
    open(LIST, "w").write("window.CLIPS = " + json.dumps(data, indent=1) + ";\n")
    print(sum(len(v) for v in data.values()), "clips stamped")
