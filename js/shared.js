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

  // ---- switching between the portfolio and the weddings site ----
  // The other site is loaded once into a full-window frame on top of this page (invisible) and then kept: a switch is a
  // cross-fade between two live pages. Nothing reloads, so there is no empty, frozen or wrong frame in between; the
  // hidden site's hero is paused and plays on from the very same frame when you come back. A switch only starts once
  // the incoming hero is really playing, and a new one only after the fade is done. The address bar follows (history);
  // reloading simply opens that site on its own. Inside the frame (EMB) this page answers to the one that holds it.
  let readyFn;
  const heroReady = new Promise(r => { readyFn = r; setTimeout(r, 3000); });
  const EMB = (() => { try{ return window !== parent && window.name === "tnm-other" && parent.location.origin === location.origin; }catch(e){ return false; } })();
  if(EMB) root.classList.add("emb");
  const FADE = 500;
  const switchLinks = () => [...document.querySelectorAll(".switch a:not([aria-current]), .dr-sites a:not([aria-current])")];
  const plainClick = e => !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button);
  // resolves once the video shows n new frames (or after max ms)
  const frames = (v, n = 2, max = 900) => new Promise(r => {
    if(!v) return r();
    setTimeout(r, max);
    if("requestVideoFrameCallback" in v){ let k = 0; const f = () => v.requestVideoFrameCallback(() => { if(++k >= n) r(); else f(); }); f(); }
    else { const t0 = v.currentTime; const chk = () => { if(v.currentTime > t0 + .03) r(); else requestAnimationFrame(chk); }; chk(); }
  });
  // main.js / wd.js register their hero here: {video() → the clip on screen, play(), pause()}
  let ctl = {video: () => null, play(){}, pause(){}};
  const hero = {
    set: c => { ctl = c; },
    play: () => { ctl.play(); return new Promise(r => setTimeout(r, 0)).then(() => frames(ctl.video())); },
    pause: () => ctl.pause(),
    video: () => ctl.video()
  };
  // the line under the site logos slides to the other logo while the pages cross-fade (to: true = to the other logo)
  const slideLine = (doc, to) => {
    const sw = doc.querySelector(".bar .switch"), line = sw && sw.querySelector(".sw-line");
    const cur = sw && sw.querySelector("a[aria-current]"), oth = sw && sw.querySelector("a:not([aria-current])");
    if(!line || !cur || !oth) return;
    if(!to){ line.style.transform = ""; return; }
    const a = cur.getBoundingClientRect(), b = oth.getBoundingClientRect();
    line.style.transform = `translateX(${b.left - a.left}px) scaleX(${b.width / a.width})`;
  };
  // the language follows from one site to the other: set when switching, and live when changed (storage event)
  let langCtl = {get: () => null, set(){}};
  const lang = {use: c => { langCtl = c; }, get: () => langCtl.get(), to: l => { if(l && l !== langCtl.get()) langCtl.set(l); }};
  addEventListener("storage", e => { if(e.key === "tnm-lang" && e.newValue) lang.to(e.newValue); });
  // visitor statistics (StatCounter, without cookies: sc_client_storage). Only on the live site, and the site that waits
  // hidden in the frame counts only once it is actually shown
  const stats = () => {
    if(stats.on || location.hostname !== "tristannijs.media") return;
    stats.on = true;
    Object.assign(window, {sc_project: 13179411, sc_invisible: 1, sc_security: "f0b575df", sc_client_storage: "disabled"});
    const s = document.createElement("script"); s.async = true; s.src = "https://www.statcounter.com/counter/counter.js";
    document.head.appendChild(s);
  };
  const embApi = {};
  if(EMB){
    // in the frame: wait, paused on the first frames, until shown; the switch and other links act on the whole window
    let shownOnce = false;
    heroReady.then(() => { if(!shownOnce) hero.pause(); });
    embApi.shown = () => { shownOnce = true; stats(); };
    switchLinks().forEach(a => a.addEventListener("click", e => { if(!plainClick(e)) return; e.preventDefault(); parent.TNM.switchTo(false); }));
    document.addEventListener("click", e => {
      const a = e.target.closest && e.target.closest("a[href]");
      if(!a || e.defaultPrevented || !plainClick(e) || a.target || a.hasAttribute("download")) return;
      const u = new URL(a.href, location.href);
      if(!/^https?:$/.test(u.protocol) || (u.origin === location.origin && u.pathname === location.pathname && u.search === location.search)) return;
      e.preventDefault(); parent.location.href = u.href;
    });
  }
  let switchTo = () => {};
  if(!EMB){
    stats();
    const links = switchLinks(), otherHref = links[0] && links[0].href;
    const otherPath = otherHref && new URL(otherHref).pathname;
    let frame = null, loading = null, away = false, busy = false, selfHref = location.href, selfTitle = document.title;
    const load = () => {
      if(loading || !otherHref) return loading;
      frame = document.createElement("iframe");
      frame.name = "tnm-other"; frame.className = "tnm-other"; frame.title = ""; frame.tabIndex = -1; frame.inert = true; frame.setAttribute("aria-hidden", "true");
      frame.src = otherHref;
      root.appendChild(frame);
      loading = new Promise(r => frame.addEventListener("load", () => {
        let T = null; try{ T = frame.contentWindow.TNM; }catch(e){}
        if(T && T.whenReady) T.whenReady.then(() => r(T)); else r(null);
      }, {once:true}));
      return loading;
    };
    const within = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);
    switchTo = async (toOther, fromHistory) => {
      if(busy || away === toOther) return;
      busy = true;
      const T = toOther ? await within(load(), 8000) : frame.contentWindow.TNM;
      if(!T){ location.href = otherHref; return; }               // the frame didn't come: plain page change
      if(toOther){ selfHref = location.href; selfTitle = document.title; T.emb.shown(); }
      (toOther ? T.lang : lang).to((toOther ? lang : T.lang).get());   // same language on the site that comes in
      frame.classList.add("vis");                                     // rendered (still transparent) while its hero starts
      await within(toOther ? T.hero.play() : hero.play(), 1200);    // the incoming hero is moving...
      (toOther ? hero : T.hero).pause();                             // ...and the outgoing one stops on its frame
      const fdoc = frame.contentDocument;
      slideLine(document, toOther); slideLine(fdoc, !toOther);
      const menu = (toOther ? document : fdoc).querySelector('#menuBtn[aria-expanded="true"]');   // switched from the phone menu
      if(menu) menu.click();
      frame.classList.toggle("on", toOther);
      frame.inert = !toOther; frame.setAttribute("aria-hidden", toOther ? "false" : "true");
      document.body.inert = toOther;
      away = toOther;
      if(!fromHistory) history.pushState({tnmSite: toOther ? "other" : "self"}, "", toOther ? frame.contentWindow.location.href : selfHref);
      document.title = toOther ? fdoc.title : selfTitle;
      if(toOther) frame.contentWindow.focus();
      // hidden, the frame is taken out of the page entirely: on the iPhone an invisible frame still caught the scrolling
      setTimeout(() => { if(!away) frame.classList.remove("vis"); busy = false; }, FADE + 80);
    };
    links.forEach(a => {
      a.addEventListener("click", e => { if(!plainClick(e)) return; e.preventDefault(); switchTo(true); });
      ["pointerenter", "focus", "touchstart"].forEach(ev => a.addEventListener(ev, load, {passive:true, once:true}));
    });
    // back/forward between the two sites: handled here only (the page's own router must not see it as a change of view)
    addEventListener("popstate", e => {
      if(!frame || !otherPath) return;
      const toOther = location.pathname === otherPath;
      if(toOther === away) return;
      e.stopImmediatePropagation(); switchTo(toOther, true);
    });
    // load the other site in the background once this one is up and the browser is idle (not on a data saver)
    const net = navigator.connection;
    if(!(net && (net.saveData || /(^|-)2g$/.test(net.effectiveType || ""))))
      heroReady.then(() => setTimeout(() => (window.requestIdleCallback || (f => f()))(load), 1500));
  }
  // the logo: back to the very top (also on phones, where the bar stayed dark just short of it). On a phone, already at
  // the top, it opens a small dropdown under it with the other site's logo, same size and left-aligned: tap = switch.
  {
    const logo = document.querySelector(".bar .logo-link"), bar = logo && logo.closest(".bar");
    const other = switchLinks()[0];
    const PHONE = matchMedia("(max-width:900px)");
    const ASSETS = new URL("../assets/", document.currentScript.src).href;
    if(logo && other){
      const wd = /\/weddings\/$/.test(new URL(other.href).pathname);           // the other site is the weddings one
      const alt = document.createElement("a");
      alt.className = "logo-alt"; alt.href = other.href; alt.tabIndex = -1;
      alt.setAttribute("aria-label", wd ? "Tristan Nijs Media Weddings" : "Tristan Nijs Media");
      alt.innerHTML = `<span class="lg" style="--m:url(${ASSETS}${wd ? "wd/logo-wd.png" : "logo-tnm.png"});aspect-ratio:${wd ? "1779/245" : "1321/245"};height:30px"></span>`;
      bar.appendChild(alt);
      const open = on => { bar.classList.toggle("alt-open", on); alt.tabIndex = on ? 0 : -1; };
      logo.addEventListener("click", e => {
        if(!plainClick(e) || document.body.classList.contains("is-work")) return;   // the portfolio's work view: its own route home
        e.preventDefault(); e.stopPropagation();
        if(PHONE.matches && scrollY <= 8) open(!bar.classList.contains("alt-open"));
        else { open(false); if(location.hash) history.replaceState(history.state, "", location.pathname + location.search); glide(0); }
      });
      alt.addEventListener("click", e => {
        if(!plainClick(e)) return;
        e.preventDefault(); open(false);
        if(EMB) parent.TNM.switchTo(false); else switchTo(true);
      });
      document.addEventListener("click", e => { if(!logo.contains(e.target) && !alt.contains(e.target)) open(false); });
      addEventListener("scroll", () => { if(scrollY > 8) open(false); }, {passive:true});
      document.addEventListener("keydown", e => { if(e.key === "Escape") open(false); });
      PHONE.addEventListener("change", () => open(false));
    }
  }

  const leaving = [];          // fn(true/false): the page goes away (keeps the hero's spot for when you come back)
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
    onLeave: fn => { leaving.push(fn); }   // fn(false) whenever the page goes away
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
        if(v.currentTime !== lastT){ lastT = v.currentTime; still = 0; v.kicked = false; return; }
        still++;
        const end = v.duration - v.currentTime < .3 || v.ended;
        // stuck mid-clip for 2 s (Safari drops its video decoders after the Mac or the tab was idle a while):
        // reload the clip at the same spot once, before giving up on it
        if(!end && still === 4 && !v.kicked){ v.kicked = true; revive(v, true); return; }
        if((end && still >= 2) || (v.readyState >= 3 && still >= 6) || still >= 16){
          still = 0; lastT = -1;
          const box = v.parentElement;           // the clip that comes next must be able to play too
          if(box) box.querySelectorAll("video").forEach(o => { if(o !== v && (o.error || o.readyState < 2)) revive(o, false); });
          v.dispatchEvent(new Event("ended"));
        }
      }, 500);
      // fresh source at the same time; play on if it should
      const revive = (v, run) => {
        if(!v.clip) return;
        const t = v.currentTime || v.startT || 0, u = (v.currentSrc || v.src).split("#")[0];
        if(!u) return;
        v.src = u + "#t=" + t.toFixed(3); v.load();
        if(run) v.play().catch(() => {});
      };
      document.addEventListener("visibilitychange", () => {
        if(document.hidden || !active()) return;
        const v = current(); still = 0; lastT = -1;
        if(v.error || v.readyState < 2) revive(v, true); else tryPlay(v);
      });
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

  const esc = s => String(s).replace(/[&<>"]/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
  return {WK, glide, glideTo, resume, clip, esc, lists, hero, lang, switchTo: t => switchTo(t), emb: embApi, whenReady: heroReady, ready: () => readyFn()};
})();
