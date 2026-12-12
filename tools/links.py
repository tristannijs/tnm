#!/usr/bin/env python3
"""A link of its own per project: v/<id>/index.html. Nobody sees these pages: chat apps (WhatsApp, Messenger, iMessage,
Instagram) read them for the preview card (the project's cover and title), a visitor is sent straight on to the site,
where that project's preview opens (#v/<id>, handled in js/main.js). Pages of projects that are gone are removed.
Run after changing js/data.js by hand:  python3 tools/links.py      (/admin keeps them up to date itself)"""
import html, json, os, shutil, subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = "https://tristannijs.media"
KIND = {"event": "Aftermovie", "trouw": "Trouwfilm", "promo": "Promo", "fictie": "Fictie", "docu": "Documentaire",
        "iao": "IAO", "film": "Film", "persoonlijk": "Persoonlijk"}
# the same page is built in admin/index.html (stub()): keep the two alike

def projects():
    js = "global.window={};" + open(os.path.join(ROOT, "js", "data.js")).read() + ";process.stdout.write(JSON.stringify(window.PROJECTS))"
    return json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout)

def page(p):
    t = (p["gt"] + (": " + p["gs"] if p.get("gs") else "")) if p.get("gt") else (p.get("name") or p.get("label") or p["id"])
    t = " ".join(t.split())
    d = " · ".join(x for x in [p.get("sub") or KIND.get(p.get("cat"), ""), p.get("date", "")] if x) + " — Tristan Nijs Media"
    c = p.get("cover", "")
    img = SITE + "/" + c.replace("assets/covers/", "assets/covers/t/") if c.startswith("assets/covers/") else \
          SITE + "/" + c if c else f"https://i.ytimg.com/vi/{p['yt']}/hqdefault.jpg" if p.get("yt") else SITE + "/assets/og.jpg"
    e = lambda s: html.escape(s, quote=True)
    go = "/#v/" + p["id"]
    return f"""<!doctype html>
<html lang="nl"><head><meta charset="utf-8">
<title>{e(t)} — Tristan Nijs Media</title>
<meta name="robots" content="noindex">
<meta name="description" content="{e(d)}">
<meta property="og:type" content="video.other">
<meta property="og:site_name" content="Tristan Nijs Media">
<meta property="og:title" content="{e(t)}">
<meta property="og:description" content="{e(d)}">
<meta property="og:image" content="{e(img)}">
<meta property="og:url" content="{SITE}/v/{p['id']}/">
<meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0;url={go}">
<script>location.replace("{go}")</script>
</head><body style="background:#111"></body></html>
"""

if __name__ == "__main__":
    ps = projects(); ids = {p["id"] for p in ps}
    base = os.path.join(ROOT, "v"); os.makedirs(base, exist_ok=True)
    for p in ps:
        os.makedirs(os.path.join(base, p["id"]), exist_ok=True)
        open(os.path.join(base, p["id"], "index.html"), "w").write(page(p))
    for d in os.listdir(base):
        if d not in ids and os.path.isdir(os.path.join(base, d)): shutil.rmtree(os.path.join(base, d))
    print(len(ps), "links in v/")
