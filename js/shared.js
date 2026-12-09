// Shared by the portfolio (js/main.js) and the weddings site (weddings/wd.js).
window.TNM = (() => {
  const WK = "GestureEvent" in window;          // Safari / WebKit
  const root = document.documentElement;
  if(WK) root.classList.add("wk");

  // pictures and video can't be dragged out of the page
  document.addEventListener("dragstart", e => { if(e.target instanceof Element && e.target.closest("img,video,canvas,.hero-bg,.layer")) e.preventDefault(); });

  // Safari's own smooth scrolling is quick and abrupt; there we glide with an ease-in-out curve instead (Chrome keeps its own)
  const glide = top => {
    top = Math.max(0, Math.min(top, root.scrollHeight - innerHeight));
    if(!WK) return scrollTo({top, behavior:"smooth"});
    const y0 = scrollY, d = top - y0, T = Math.min(1400, 650 + Math.abs(d) * .35);
    let t0 = 0, stop = false;
    const quit = () => { stop = true; };
    addEventListener("wheel", quit, {once:true, passive:true}); addEventListener("touchstart", quit, {once:true, passive:true});
    root.style.scrollBehavior = "auto";
    const step = t => {
      if(stop){ root.style.scrollBehavior = ""; return; }
      t0 = t0 || t; const k = Math.min(1, (t - t0) / T), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      scrollTo(0, y0 + d * e);
      if(k < 1) requestAnimationFrame(step); else { root.style.scrollBehavior = ""; removeEventListener("wheel", quit); removeEventListener("touchstart", quit); }
    };
    requestAnimationFrame(step);
  };
  const glideTo = el => glide(el.getBoundingClientRect().top + scrollY - (parseFloat(getComputedStyle(root).scrollPaddingTop) || 0));

  // switching sites. The new page is only shown once its hero has a real video frame on screen: until then the
  // transition holds the old page (or, without view transitions, the page stays faded out). ready() is called by
  // main.js / wd.js on the first frame; after 2.5 s it goes anyway.
  let readyFn;
  const heroReady = new Promise(r => { readyFn = r; setTimeout(r, 2500); });
  // html.vt-hold pauses the transition (see the CSS). pagereveal can come before or after this script runs:
  // the head script keeps it in window.__vt for the "before" case.
  const hold = vt => {
    if(!vt) return;
    const release = () => root.classList.remove("vt-hold");
    root.classList.add("vt-hold");
    heroReady.then(release); vt.finished.finally(release); setTimeout(release, 3000);
  };
  if(window.__vt !== undefined) hold(window.__vt);
  else addEventListener("pagereveal", e => hold(e.viewTransition), {once:true});
  if(root.classList.contains("sw-in")) heroReady.then(() => requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add("sw-show"))));

  const switchLinks = () => document.querySelectorAll(".switch a:not([aria-current]), .dr-sites a:not([aria-current])");
  const plainClick = e => !(e.metaKey || e.ctrlKey || e.shiftKey || e.button);
  const leaving = [];          // fn(true): we're going to the other site; fn(false): the page goes away some other way
  let warmNow = null, going = false;
  // The click waits until the other site is fully loaded into the cache (see warm below), at most 3 s.
  // Chrome then cross-fades with a view transition. Safari's view transition froze and glitched on the old page,
  // so Safari (like browsers without view transitions) dips to black instead: this page fades out while its clip
  // keeps playing, the next one stays black until its hero shows a frame and then fades in.
  const fade = WK || !("onpagereveal" in window);
  if(WK) addEventListener("pageswap", e => { if(e.viewTransition) e.viewTransition.skipTransition(); });
  switchLinks().forEach(a => a.addEventListener("click", async e => {
    if(!plainClick(e)) return;
    e.preventDefault();
    if(going) return; going = true;
    await Promise.race([warmNow ? warmNow() : 0, new Promise(r => setTimeout(r, 3000))]);
    if(!fade){ leaving.forEach(fn => fn(true)); location.href = a.href; return; }
    try{ sessionStorage.setItem("tnm-sw", "1"); }catch(err){}
    root.classList.add("sw-out");
    setTimeout(() => { leaving.forEach(fn => fn(true)); location.href = a.href; }, 300);
  }));
  addEventListener("pageshow", e => { if(e.persisted){ root.classList.remove("sw-out"); going = false; } });
  addEventListener("pagehide", () => leaving.forEach(fn => fn(false)));

  // ...and the hero clip pauses when you leave and picks up at the same frame when you come back
  const snap = v => {
    try{
      const w = Math.min(1280, v.videoWidth), h = Math.round(v.videoHeight * w / v.videoWidth), c = document.createElement("canvas");
      c.width = w; c.height = h; c.getContext("2d").drawImage(v, 0, 0, w, h);
      return c.toDataURL("image/jpeg", .8);
    }catch(e){ return ""; }
  };
  const resume = {
    take: key => { try{ const r = JSON.parse(sessionStorage.getItem(key) || "null"); sessionStorage.removeItem(key); return r; }catch(e){ return null; } },
    put: (key, v) => { if(!v.clip || v.readyState < 2) return; try{ sessionStorage.setItem(key, JSON.stringify({src:v.clip.src, t:v.currentTime, img:snap(v)})); }catch(e){} },
    onLeave: fn => { leaving.push(fn); }   // fn(true) right before going to the other site, fn(false) whenever the page goes away
  };

  // hero clips: which file to play. AV1 where it decodes smoothly in hardware, HEVC for Safari, H.264 otherwise;
  // phones (portrait) play the -mob.mp4 versions, which have the crop.html framing baked in
  const av1ok = (async () => {
    if(!navigator.mediaCapabilities) return false;
    try{
      const r = await navigator.mediaCapabilities.decodingInfo({type:"file", video:{contentType:'video/mp4; codecs="av01.0.08M.10"', width:1920, height:1080, bitrate:3700000, framerate:25}});
      return !!(r.supported && r.smooth && r.powerEfficient);
    }catch(e){ return false; }
  })();
  const HEVC = (() => { try{ return !!document.createElement("video").canPlayType('video/mp4; codecs="hvc1.1.6.L120.90"'); }catch(e){ return false; } })();
  const MQ = matchMedia("(orientation: portrait) and (max-aspect-ratio: 2/3)");
  // hero clip files come from Cloudflare R2 (media.tristannijs.media; browsers may keep them a year, ?v= changes when a
  // clip's files change). The same files still live on GitHub: if R2 fails once, this visit uses those instead.
  const CDN = "https://media.tristannijs.media/clips/", OWN = new URL("../assets/clips/", document.currentScript.src).href;
  let cdnOk = true; try{ cdnOk = sessionStorage.getItem("tnm-cdn") !== "0"; }catch(e){}
  const cdn = (p, c) => { const m = cdnOk && p && p.match(/^(?:\.\.\/)?assets\/clips\/(.+)$/); return m ? CDN + m[1] + (c.v ? "?v=" + c.v : "") : p; };
  const own = u => OWN + u.slice(CDN.length).replace(/\?[^#]*/, "");
  const cdnDown = () => { cdnOk = false; try{ sessionStorage.setItem("tnm-cdn", "0"); }catch(e){} };
  const clip = {
    av1ok, MQ,
    get mob(){ return MQ.matches; },
    // seek: the clip starts somewhere in the middle (coming back, or the window changed shape). The HEVC and AV1
    // files then showed blocky garbage in Safari until the next keyframe, so those starts use the H.264 file.
    src: (c, av1, seek) => cdn(MQ.matches && c.mob ? c.mob : seek ? c.src : av1 ? c.av1 : HEVC && c.hevc ? c.hevc : c.src, c),
    // start a clip at t: the #t= in the address makes the browser start there instead of showing frame 0 first
    startAt(v, t){
      t = Math.max(0, t); v.startT = t;
      v.src = v.src.split("#")[0] + "#t=" + t.toFixed(3); v.load();
      v.addEventListener("loadedmetadata", () => { const k = Math.min(t, v.duration - .2); if(Math.abs(v.currentTime - k) > .1) v.currentTime = k; }, {once:true});
    },
    // calls fn once the video really plays from its start point on: a few frames presented in a row (in Safari the
    // first frame could come long before playback got going, so the page showed a frozen frame)
    firstFrame(v, fn){
      let done = false, n = 0, prev = -1;
      const start = () => v.startT || 0;
      const fire = () => { if(done) return; done = true; requestAnimationFrame(fn); };
      if("requestVideoFrameCallback" in v){
        const rv = () => v.requestVideoFrameCallback((now, m) => {
          if(done) return;
          if(m.mediaTime >= start() - .1 && m.mediaTime > prev){ n++; prev = m.mediaTime; } else { n = 0; prev = m.mediaTime; }
          if(n >= 3) fire(); else rv();
        });
        rv();
      }
      const tu = () => { if(v.currentTime >= start() + .15){ v.removeEventListener("timeupdate", tu); fire(); } };
      v.addEventListener("timeupdate", tu);
    },
    poster: c => MQ.matches && c.mobposter || c.poster,
    // right after a switch, Chrome sometimes shows the new page a few frames before the video picture itself (an
    // empty hero flashes). A copy of the current frame painted underneath the video covers that gap; gone after 2s.
    under(v){
      try{
        if(!v.videoWidth) return;
        const c = document.createElement("canvas"), cs = getComputedStyle(v);
        c.width = v.videoWidth; c.height = v.videoHeight; c.getContext("2d").drawImage(v, 0, 0);
        c.className = "under"; c.style.objectPosition = cs.objectPosition; c.style.transform = cs.transform;
        v.parentNode.insertBefore(c, v);
        setTimeout(() => c.remove(), 2000);
      }catch(e){}
    },
    newVideo: () => {
      const v = document.createElement("video");
      v.muted = true; v.setAttribute("muted", ""); v.playsInline = true; v.setAttribute("playsinline", "");
      v.crossOrigin = "anonymous";              // R2 sends CORS headers; keeps the resume snapshot (canvas) readable
      v.addEventListener("error", () => {       // R2 unreachable: same file from GitHub, same spot
        const u = v.currentSrc || v.src;
        if(!u.startsWith(CDN)) return;
        cdnDown(); const run = !v.paused || v.autoplay; v.src = own(u); v.load(); if(run) v.play().catch(() => {});
      });
      return v;
    },
    // the window crosses between phone shape and wider (e.g. resizing Safari): switch every clip to the matching file, same spot
    followShape: (vids, load) => MQ.addEventListener("change", () => vids.forEach(v => {
      if(!v.clip) return;
      const t = v.seekT ?? v.currentTime, run = v.runT ?? !v.paused;
      v.seekT = t; v.runT = run;
      load(v, v.clip, true); clip.startAt(v, Math.min(t, (v.clip.dur || 99) - .1));
      v.addEventListener("loadedmetadata", () => { v.seekT = v.runT = undefined; if(run) v.play().catch(() => {}); }, {once:true});
    })),
    // where the frame sits (0–1) at time t: the crop.html keyframes, eased between them.
    // Safari draws the frame after the one it reports, so there the framing looks one frame (1/25 s) ahead.
    at(c, t, box){
      if(MQ.matches && c.mob || box.clientWidth >= box.clientHeight * 1.2) return [.5, .5];
      const f = c.focus;
      if(!f) return [c.x ?? .5, c.y ?? .5];
      t += WK ? .05 : .01;
      let i = 0; while(i < f.length - 1 && f[i + 1][0] <= t) i++;
      if(i === f.length - 1 || !f[i][3]) return [f[i][1], f[i][2]];
      const [t0, x0, y0] = f[i], [t1, x1, y1] = f[i + 1], k = (1 - Math.cos(Math.PI * Math.min(1, Math.max(0, (t - t0) / (t1 - t0))))) / 2;
      return [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k];
    },
    // a focus point (0–1) → the offset (0–1) of a window that shows the fraction vis of the frame
    pos: (p, vis) => vis >= 1 ? .5 : Math.min(1, Math.max(0, (p - vis / 2) / (1 - vis))),
    // Safari sometimes stops a clip by itself (a clip that never fires "ended", or playback paused by the system):
    // if the current clip stands still, nudge it, and move on to the next one if that doesn't help
    // Low Power Mode on iPhone refuses autoplay. Then the hero plays on as images: Safari animates an mp4 inside an <img>,
    // which Low Power Mode leaves alone. If even that fails, the clips' stills with a slow zoom. A tap anywhere
    // brings back the real videos. fb = {box, next() → the clip after the shown one}
    watchdog(current, active, fb){
      let lastT = -1, still = 0, blocked = false, alt = null;
      const tryPlay = v => v.play().then(() => { blocked = false; if(alt){ alt.stop(); alt = null; } }, e => { if(e && e.name === "NotAllowedError") blocked = true; });
      const unlock = () => {
        if(!blocked) return;
        const v = current(), box = v.parentElement;
        tryPlay(v);
        if(box) box.querySelectorAll("video").forEach(o => { if(o !== v) o.play().then(() => { if(o !== current()) o.pause(); }, () => {}); });
      };
      ["touchend", "click", "keydown"].forEach(ev => document.addEventListener(ev, unlock, {capture:true, passive:true}));
      setInterval(() => {
        const v = current();
        const on = active();
        if(!(on || fb && fb.want && fb.want()) || document.hidden){ still = 0; if(alt){ alt.stop(); alt = null; } return; }
        if(v.paused && !v.ended) tryPlay(v);
        if(blocked){ still = 0; lastT = -1; if(fb && !alt && v.clip) alt = clip.alt(fb.box, v.clip, fb.next); return; }
        if(!on){ still = 0; return; }
        if(v.currentTime !== lastT){ lastT = v.currentTime; still = 0; return; }
        still++;
        const end = v.duration - v.currentTime < .3 || v.ended;
        if((end && still >= 2) || (v.readyState >= 3 && still >= 6) || still >= 16){ still = 0; lastT = -1; v.dispatchEvent(new Event("ended")); }
      }, 500);
      document.addEventListener("visibilitychange", () => { if(!document.hidden && active()) tryPlay(current()); });
    },
    alt(box, first, next){
      const el = document.createElement("div"); el.className = "alt"; box.appendChild(el);
      let mode = "mp4", timer = 0, stopped = false, shown = null;
      const file = c => cdn(MQ.matches && c.mob ? c.mob : c.src, c);     // H.264: what an <img> surely decodes
      const fit = (im, c) => { if(!(MQ.matches && c.mob)){ const [x, y] = clip.at(c, 0, box); im.style.objectPosition = `${x * 100}% ${y * 100}%`; } };
      const warm = c => { if(mode === "mp4") fetch(file(c)).catch(() => {}); else new Image().src = clip.poster(c); };
      function show(c){
        if(stopped) return;
        const im = new Image(); im.alt = ""; im.draggable = false; fit(im, c);
        let ok = false;
        const fail = () => { if(ok || stopped || mode !== "mp4") return; mode = "still"; el.classList.add("kb"); im.remove(); show(c); };
        const guard = setTimeout(fail, 3500);
        im.onerror = () => { clearTimeout(guard); fail(); };
        im.onload = () => {
          if(stopped || ok) return;
          if(mode === "mp4" && !im.naturalWidth){ clearTimeout(guard); fail(); return; }
          ok = true; clearTimeout(guard);
          requestAnimationFrame(() => {
            im.classList.add("on");
            const old = shown; shown = im;
            if(old) setTimeout(() => old.remove(), mode === "mp4" ? 50 : 900);
            const n = next(); warm(n);
            const ms = mode === "mp4" ? Math.max(.4, c.dur || 3) * 1000 : Math.min(6, Math.max(3.5, c.dur || 0)) * 1000;
            timer = setTimeout(() => show(n), ms);
          });
        };
        im.src = mode === "mp4" ? file(c) : clip.poster(c);
        el.appendChild(im);
      }
      show(first);
      return { stop(){ stopped = true; clearTimeout(timer); el.classList.add("out"); setTimeout(() => el.remove(), 400); } };
    }
  };

  // the clips each hero opens with: the portfolio home layer (index.html, data-skip there must match HOME_SKIP)
  // and the weddings hero (paths as the weddings page uses them, from /weddings/)
  const HOME_SKIP = ["jonathan", "nelson", "elevator", "koffer"];
  const C = () => window.CLIPS || {};
  const lists = {
    home: () => Object.entries(C()).filter(([k]) => k !== "weddings").flatMap(([, v]) => v).filter(c => !HOME_SKIP.includes(c.project)),
    wd: () => [...(C().videografie || []), ...(C().weddings || [])].filter(c => c.project === "elienjens" || c.project === "joachimfelien")
      .map(c => ({...c, src:"../" + c.src, av1:"../" + c.av1, hevc:c.hevc && "../" + c.hevc, mob:c.mob && "../" + c.mob, mobposter:c.mobposter && "../" + c.mobposter, poster:"../" + c.poster, p:c.project}))
  };

  // the first switch to the other site was slow: nothing of it was cached yet, so the page and its first clip had to
  // load during the transition. Once this page has loaded and is idle (or as soon as you click the switch), fetch the
  // other site's page, styles, scripts and fonts, and the clip it will open with: the one you left there (H.264, see
  // clip.src) or else one picked now and remembered under hintKey. Everything is read to the end, so it is fully cached.
  const warm = (other, hintKey, backKey, list) => {
    const net = navigator.connection;
    if(net && (net.saveData || /(^|-)2g$/.test(net.effectiveType || ""))) return;
    const get = u => fetch(u, {credentials:"same-origin"}).then(r => r.ok ? r.blob().then(() => r) : null).catch(() => null);
    const css = u => fetch(u, {credentials:"same-origin"}).then(r => r.ok ? r.text() : "").catch(() => "");
    let p = null;
    const go = async () => {
      const base = new URL(other, location.href);
      const page = await fetch(base, {credentials:"same-origin"}).then(r => r.ok ? r.text() : "").catch(() => "");
      if(!page) return;
      const doc = new DOMParser().parseFromString(page, "text/html"), jobs = [];
      for(const e of doc.querySelectorAll("link[rel=stylesheet][href], link[rel=preload][href], script[src]")){
        const u = new URL(e.getAttribute("href") || e.getAttribute("src"), base).href;
        jobs.push(/\.css(\?|$)/.test(u) ? css(u).then(t => Promise.all([...t.matchAll(/url\(["']?([^)"']+\.woff2)["']?\)/g)].map(m => get(new URL(m[1], u).href)))) : get(u));
      }
      const read = k => { try{ return JSON.parse(sessionStorage.getItem(k) || "null"); }catch(e){ return null; } };
      const back = read(backKey), hint = read(hintKey), av1 = await av1ok;
      let c = back && list.find(x => x.src === back.src);
      if(c) jobs.push(get(new URL(clip.src(c, av1, true), base).href));
      else if(list.length){
        c = hint && list.find(x => x.src === hint.src) || list[Math.random() * list.length | 0];
        try{ sessionStorage.setItem(hintKey, JSON.stringify({src:c.src})); }catch(e){}
        jobs.push(get(new URL(clip.poster(c), base).href), get(new URL(clip.src(c, av1), base).href));
      }
      await Promise.all(jobs);
    };
    warmNow = () => p || (p = go());
    const later = () => setTimeout(() => (window.requestIdleCallback || (f => f()))(warmNow, {timeout:4000}), 2500);
    document.readyState === "complete" ? later() : addEventListener("load", later, {once:true});
  };

  const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  return {WK, glide, glideTo, resume, clip, esc, lists, warm, ready: () => readyFn()};
})();
