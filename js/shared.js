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

  // switching sites: browsers without cross-document view transitions get a plain fade
  const switchLinks = () => document.querySelectorAll(".switch a:not([aria-current]), .dr-sites a:not([aria-current])");
  const plainClick = e => !(e.metaKey || e.ctrlKey || e.shiftKey || e.button);
  if(root.classList.contains("sw-in")) requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add("sw-show")));
  if(!("onpagereveal" in window)){
    switchLinks().forEach(a => a.addEventListener("click", e => {
      if(!plainClick(e)) return;
      e.preventDefault();
      try{ sessionStorage.setItem("tnm-sw", "1"); }catch(err){}
      root.classList.add("sw-out");
      setTimeout(() => { location.href = a.href; }, 280);
    }));
    addEventListener("pageshow", e => { if(e.persisted) root.classList.remove("sw-out"); });
  }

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
    onLeave: fn => {   // fn(true) on a click to the other site, fn(false) whenever the page goes away
      switchLinks().forEach(a => a.addEventListener("click", e => { if(plainClick(e)) fn(true); }));
      addEventListener("pagehide", () => fn(false));
    }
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
  const clip = {
    av1ok, MQ,
    get mob(){ return MQ.matches; },
    // seek: the clip starts somewhere in the middle (coming back, or the window changed shape). The HEVC and AV1
    // files then showed blocky garbage in Safari until the next keyframe, so those starts use the H.264 file.
    src: (c, av1, seek) => MQ.matches && c.mob ? c.mob : seek ? c.src : av1 ? c.av1 : HEVC && c.hevc ? c.hevc : c.src,
    poster: c => MQ.matches && c.mobposter || c.poster,
    newVideo: () => {
      const v = document.createElement("video");
      v.muted = true; v.setAttribute("muted", ""); v.playsInline = true; v.setAttribute("playsinline", "");
      return v;
    },
    // the window crosses between phone shape and wider (e.g. resizing Safari): switch every clip to the matching file, same spot
    followShape: (vids, load) => MQ.addEventListener("change", () => vids.forEach(v => {
      if(!v.clip) return;
      const t = v.seekT ?? v.currentTime, run = v.runT ?? !v.paused;
      v.seekT = t; v.runT = run;
      load(v, v.clip, true);
      v.addEventListener("loadedmetadata", () => { v.currentTime = Math.min(t, v.duration - .1); v.seekT = v.runT = undefined; if(run) v.play().catch(() => {}); }, {once:true});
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
    watchdog(current, active){
      let lastT = -1, still = 0;
      setInterval(() => {
        const v = current();
        if(!active() || document.hidden){ still = 0; return; }
        if(v.paused && !v.ended) v.play().catch(() => {});
        if(v.currentTime !== lastT){ lastT = v.currentTime; still = 0; return; }
        still++;
        const end = v.duration - v.currentTime < .3 || v.ended;
        if((end && still >= 2) || (v.readyState >= 3 && still >= 6) || still >= 16){ still = 0; lastT = -1; v.dispatchEvent(new Event("ended")); }
      }, 500);
      document.addEventListener("visibilitychange", () => { if(!document.hidden && active()) current().play().catch(() => {}); });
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
  // load during the transition. Once this page has loaded and is idle, fetch the other site's page, styles, scripts and
  // fonts, pick the clip it will open with (remembered in sessionStorage) and fetch that clip too.
  const warm = (other, key, list) => {
    const net = navigator.connection;
    if(net && (net.saveData || /(^|-)2g$/.test(net.effectiveType || ""))) return;
    const get = u => fetch(u, {credentials:"same-origin", priority:"low"}).catch(() => null);
    const go = async () => {
      const base = new URL(other, location.href), r = await get(base);
      if(!r || !r.ok) return;
      const doc = new DOMParser().parseFromString(await r.text(), "text/html");
      for(const e of doc.querySelectorAll("link[rel=stylesheet][href], link[rel=preload][href], script[src]")){
        const u = new URL(e.getAttribute("href") || e.getAttribute("src"), base).href, res = await get(u);
        if(res && /\.css(\?|$)/.test(u)) for(const m of (await res.text()).matchAll(/url\(["']?([^)"']+\.woff2)["']?\)/g)) get(new URL(m[1], u).href);
      }
      if(!list.length || sessionStorage.getItem(key)) return;
      const c = list[Math.random() * list.length | 0], av1 = await av1ok;
      try{ sessionStorage.setItem(key, JSON.stringify({src:c.src})); }catch(e){ return; }
      get(new URL(clip.poster(c), base).href); get(new URL(clip.src(c, av1), base).href);
    };
    const later = () => setTimeout(() => (window.requestIdleCallback || (f => f()))(go, {timeout:4000}), 2500);
    document.readyState === "complete" ? later() : addEventListener("load", later, {once:true});
  };

  const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  return {WK, glide, glideTo, resume, clip, esc, lists, warm};
})();
