{
  const $ = id => document.getElementById(id);
  const every = WORKS.flatMap(g => g.items);
  const all = every.filter(w => !w.reelOnly);   // reelOnly: named in the showreel, no card and no player
  const find = id => every.find(w => w.id === id);
  const ver = w => w.v ? `?v=${w.v}` : "";      // raise v on an item when its cover or preview changes
  const t = w => w[lang];

  let stored = null;
  try { stored = localStorage.getItem("lang"); } catch {}
  let lang = stored || (navigator.language.startsWith("ar") ? "ar" : "en");

  /* Work sections */
  const card = w => `<button class="card${w.wide ? " wide" : ""}${w.clip ? " yt" : ""}" type="button" data-id="${w.id}">
    <span class="shot"><img src="media/${w.id}.jpg${ver(w)}" alt="" loading="lazy">${w.yt ? "" : `<video src="media/${w.id}-loop.mp4${ver(w)}" muted loop playsinline preload="none"></video>`}</span>
    <b>${t(w)}</b><small dir="auto">${w.by}</small></button>`;

  const onScreen = new Set();
  const preview = v => { v.muted = true; v.play().then(() => v.classList.add("live")).catch(() => {}); };

  /* YouTube cards: the player loads hidden under the thumbnail while the card is still about two screens away, then waits, paused at its first frame.
     Once the card is on screen the thumbnail holds HOLD ms, then the muted video shows, looping clip: [from, to], at slow speed if set.
     With exact, it starts a second early under the thumbnail, so the reveal lands right on "from".
     If the phone refuses to autoplay, or YouTube is slow, the thumbnail simply stays. */
  const YT = "https://www.youtube-nocookie.com", HOLD = 1100, ytOn = new Map();
  const ytSay = (f, m) => f.contentWindow?.postMessage(JSON.stringify(m), YT);
  const ytDo = (f, func, args = []) => ytSay(f, { event: "command", func, args });
  const ytFrom = w => w.clip[0] - (w.exact ? 1 : 0);
  function ytLoad(c) {
    if (ytOn.has(c)) return;
    const w = find(c.dataset.id), f = document.createElement("iframe"), p = { f, w, jumped: 0 };
    f.allow = "autoplay; encrypted-media"; f.tabIndex = -1; f.title = ""; f.setAttribute("aria-hidden", "true");
    f.src = `${YT}/embed/${w.yt}?autoplay=1&mute=1&controls=0&disablekb=1&fs=0&playsinline=1&rel=0&iv_load_policy=3&enablejsapi=1&start=${ytFrom(w)}&origin=${encodeURIComponent(location.origin)}`;
    f.onload = () => ytSay(f, { event: "listening", id: w.yt });
    ytOn.set(c, p);
    c.querySelector(".shot").append(f);
  }
  function ytDrop(c) {
    const p = ytOn.get(c);
    if (!p) return;
    clearTimeout(p.timer);
    p.f.remove();
    ytOn.delete(c);
  }
  function ytShow(c) {
    ytLoad(c);
    const p = ytOn.get(c);
    if (p.shown) return;
    p.shown = performance.now();
    if (p.ready) p.timer = setTimeout(() => ytDo(p.f, "playVideo"), HOLD - (p.w.exact ? 1000 : 300));
  }
  function ytHide(c) {
    const p = ytOn.get(c);
    if (!p?.shown) return;
    clearTimeout(p.timer);
    p.shown = 0;
    p.f.classList.remove("live");
    if (p.ready) ytPark(p);
  }
  const ytPark = p => { ytDo(p.f, "pauseVideo"); ytDo(p.f, "seekTo", [ytFrom(p.w), true]); };
  addEventListener("message", e => {
    if (e.origin !== YT || typeof e.data !== "string") return;
    const p = [...ytOn.values()].find(p => p.f.contentWindow === e.source);
    if (!p) return;
    let m; try { m = JSON.parse(e.data); } catch { return; }
    const i = m.info;
    if (!i || typeof i !== "object") return;
    if ("playerState" in i) p.playing = i.playerState === 1;
    if (p.playing && !p.ready) { p.ready = true; if (!p.shown) return ytPark(p); }
    if (!p.shown || !p.playing) return;
    if (!p.f.classList.contains("live") && i.currentTime >= p.w.clip[0]) {
      clearTimeout(p.timer);
      p.timer = setTimeout(() => {
        if (p.w.slow) ytDo(p.f, "setPlaybackRate", [p.w.slow]);
        p.f.classList.add("live");
      }, Math.max(0, HOLD - (performance.now() - p.shown)));
    }
    if (i.currentTime >= p.w.clip[1] && performance.now() - p.jumped > 1000) { p.jumped = performance.now(); ytDo(p.f, "seekTo", [p.w.clip[0], true]); }
  });
  const near = new IntersectionObserver(entries => {
    for (const e of entries) e.isIntersecting ? ytLoad(e.target) : ytDrop(e.target);
  }, { rootMargin: "200% 0px" });

  const seen = new IntersectionObserver(entries => {
    for (const e of entries) {
      if (e.target.classList.contains("yt")) { e.isIntersecting ? ytShow(e.target) : ytHide(e.target); continue; }
      const v = e.target.querySelector("video");
      if (e.isIntersecting) { onScreen.add(v); preview(v); }
      else { onScreen.delete(v); v.pause(); }
    }
  }, { threshold: .35 });

  /* Most watched reels: same-size covers on a moving strip, two identical halves so the loop has no seam */
  const views = v => `<div class="views" dir="ltr"><p class="wrap" dir="${lang === "ar" ? "rtl" : "ltr"}">${v[lang]}</p>
    <ul>${[0, 1, 2, 3].map(n => v.top.map(r =>
      `<li${n ? ' aria-hidden="true"' : ""}><img src="img/${r.img}.jpg" alt=""><b><svg viewBox="0 0 10 12" aria-hidden="true"><path d="M1 1l8 5-8 5z"/></svg>${r.n}</b></li>`).join("")).join("")}</ul></div>`;

  function drawWork() {
    seen.disconnect();
    onScreen.clear();
    near.disconnect();
    [...ytOn.keys()].forEach(ytDrop);
    $("work").innerHTML = WORKS.map(g => {
      const wide = g.items.filter(w => w.wide), tall = g.items.filter(w => !w.wide && !w.reelOnly);
      const tallGrid = tall.length ? `<div class="grid${tall.length === 4 ? " four" : ""}" style="--n:${tall.length > 7 ? Math.ceil(tall.length / 2) : Math.max(tall.length, 4)}">${tall.map(card).join("")}</div>` : "";
      const wideGrid = wide.length ? `<div class="grid wides${wide.length === 4 ? " two" : wide.length === 5 ? " five" : ""}">${wide.map(card).join("")}</div>` : "";
      const grids = wide.length === 3 && tall.length === 2
        ? `<div class="mixed">${tall.map(card).join("")}<div class="trio">${wide.map(card).join("")}</div></div>` : wideGrid + tallGrid;
      return `<section class="band"><div class="wrap"><header><h2>${g[lang]}</h2><p>${g[lang + "Text"]}</p></header>${g.views ? `</div>${views(g.views)}<div class="wrap">` : ""}${grids}</div></section>`;
    }).join("");
    document.querySelectorAll(".card").forEach(c => {
      c.onclick = () => openPlayer(c.dataset.id);
      if (c.classList.contains("yt")) near.observe(c);
      if (c.querySelector("video") || c.classList.contains("yt")) seen.observe(c);
    });
  }


  /* Moving strips of clients: two identical halves per row, so the loop has no seam.
     Every logo gets the same visual area, whatever its shape. */
  const logo = (b, copy) => {
    const h = Math.min(Math.sqrt(9200 / b.r), 98);
    return `<li${copy ? ' aria-hidden="true"' : ""}><img src="img/logos/${b.logo}" alt="${b.name}" style="--h:${h.toFixed(0)};aspect-ratio:${b.r}"></li>`;
  };
  $("brands").innerHTML = BRANDS.map(row =>
    `<ul>${[0, 1, 2, 3].map(n => row.map(b => logo(b, n)).join("")).join("")}</ul>`).join("");

  /* Showreel timeline */
  const reel = $("reel"), SEG = 2, LEN = REEL.length * SEG;
  let current = -1;

  function drawClips() {
    $("v1").innerHTML = [0, 1, 2].map(() => REEL.map((id, i) =>
      `<div class="clip"><img src="media/reel-${i + 1}.jpg?v=16" alt="" draggable="false"></div>`).join("")).join("");
    measure();
    current = -1;
    showTime();
  }

  /* The strip holds three copies of the clips and slides under a fixed playhead, so it never ends */
  let step = 1, half = 0, dragging = false, want = 0;
  function measure() {
    const c = $("v1").children;
    step = c[1].offsetLeft - c[0].offsetLeft;
    half = $("tracks").clientWidth / 2;
  }

  function showTime() {
    const s = Math.min(dragging ? want : reel.currentTime, LEN - .01), i = Math.floor(s / SEG);
    $("v1").style.transform = `translateX(${half - (LEN + s) / SEG * step}px)`;
    const two = n => String(Math.floor(n)).padStart(2, "0");
    $("tc").textContent = `00:${two(s)}:${two(s % 1 * 30)}`;
    if (i === current) return;
    current = i;
    const w = find(REEL[i]);
    $("nowTitle").textContent = t(w);
    $("nowBy").textContent = w.by;
    $("tracks").setAttribute("aria-valuenow", Math.floor(s));
    $("tracks").setAttribute("aria-valuetext", t(w));
    [...$("v1").children].forEach((c, n) => c.classList.toggle("on", n % REEL.length === i));
  }

  (function tick() { if (!reel.paused || reel.seeking) showTime(); requestAnimationFrame(tick); })();
  reel.addEventListener("seeked", showTime);
  addEventListener("resize", () => { measure(); showTime(); });

  const syncPlay = () => {
    $("play").classList.toggle("off", reel.paused);
    $("play").setAttribute("aria-label", reel.paused ? "Play" : "Pause");
  };
  reel.addEventListener("play", syncPlay);
  reel.addEventListener("pause", syncPlay);
  let blocked = false;
  const playReel = () => { reel.muted = true; return reel.play().then(() => { blocked = false; }).catch(e => { blocked = e.name === "NotAllowedError"; syncPlay(); }); };
  $("play").onclick = () => { if (reel.paused) playReel(); else reel.pause(); };

  const seek = s => { reel.currentTime = Math.max(0, Math.min(LEN - .05, s)); };
  const wrap = s => (s % LEN + LEN) % LEN;
  let resume = false, fromX = 0, fromS = 0, moved = false;
  $("tracks").onpointerdown = e => {
    resume = !reel.paused; reel.pause();
    fromX = e.clientX; fromS = want = reel.currentTime; moved = false; dragging = true;
    $("tracks").setPointerCapture(e.pointerId);
  };
  $("tracks").onpointermove = e => {
    if (!dragging) return;
    const dx = e.clientX - fromX;
    if (!moved && Math.abs(dx) < 5) return;
    moved = true;
    want = wrap(fromS - dx / step * SEG);
    showTime();
    if (!reel.seeking) seek(want);
  };
  $("tracks").onpointerup = $("tracks").onpointercancel = e => {
    if (!dragging) return;
    if (!moved && e.type === "pointerup") {
      const x = e.clientX - $("tracks").getBoundingClientRect().left - half;
      want = Math.floor(wrap(fromS + x / step * SEG) / SEG) * SEG + .02;
    }
    seek(want);
    dragging = false; if (resume) playReel();
  };
  $("tracks").onkeydown = e => {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (by) { e.preventDefault(); seek(wrap(reel.currentTime + by)); }
  };
  $("monitor").onclick = () => openPlayer(REEL[Math.max(current, 0)]);

  /* Client messages: each one "types", lands, then they light up in turn */
  const msgs = $("msgs");
  msgs.innerHTML = REVIEWS.map((m, i) => `<li style="--i:${i}"><span dir="auto">${m}</span><i aria-hidden="true"><b></b><b></b><b></b></i></li>`).join("");
  {
    msgs.className = "wait";
    let turn = 0, timer, ready = 0;
    const light = () => {
      msgs.querySelector(".on")?.classList.remove("on");
      msgs.children[turn].classList.add("on");
      turn = (turn + 5) % REVIEWS.length;
    };
    new IntersectionObserver(([e]) => {
      clearInterval(timer);
      if (!e.isIntersecting) return;
      const first = msgs.classList.replace("wait", "go");
      timer = setInterval(() => { if (performance.now() > ready) light(); }, 1800);
      if (first) ready = performance.now() + REVIEWS.length * 300 + 900;
    }, { threshold: .2 }).observe(msgs);
  }

  /* Hero: shapes and portrait follow the pointer a little */
  if (matchMedia("(hover: hover)").matches) {
    const hero = $("hero");
    hero.onpointermove = e => {
      hero.style.setProperty("--px", (e.clientX / innerWidth - .5).toFixed(3));
      hero.style.setProperty("--py", (e.clientY / innerHeight - .5).toFixed(3));
    };
  }

  /* Full player */
  const player = $("player"), pv = $("pVideo"), frame = $("pFrame");
  const stop = () => { pv.pause(); pv.removeAttribute("src"); pv.load(); frame.removeAttribute("src"); };
  let playing = 0, reelWasOn = false;
  function show(i) {
    playing = (i + all.length) % all.length;
    const w = all[playing];
    player.className = w.wide ? "flat" : "tall";
    $("pTitle").textContent = t(w);
    $("pBy").textContent = w.by;
    stop();
    pv.hidden = !!w.yt;
    frame.hidden = $("pYt").hidden = !w.yt;
    if (w.yt) {
      frame.src = `https://www.youtube-nocookie.com/embed/${w.yt}?autoplay=1&rel=0`;
      $("pYt").href = `https://www.youtube.com/watch?v=${w.yt}`;
      return;
    }
    pv.poster = `media/${w.id}.jpg${ver(w)}`;
    pv.src = `media/${w.id}.mp4`;
    pv.play().catch(() => {});
  }
  function openPlayer(id) {
    const i = all.findIndex(w => w.id === id);
    if (i < 0) return;
    reelWasOn = !reel.paused; reel.pause();
    player.showModal();
    show(i);
  }
  $("prev").onclick = () => show(playing - 1);
  $("next").onclick = () => show(playing + 1);
  $("close").onclick = () => player.close();
  player.onclick = e => { if (e.target === player) player.close(); };
  player.onclose = () => { stop(); if (reelWasOn) playReel(); };

  /* Language */
  function setLang(l) {
    lang = l;
    document.documentElement.lang = l;
    document.documentElement.dir = l === "ar" ? "rtl" : "ltr";
    document.querySelectorAll("[data-en]").forEach(e => { e.textContent = e.dataset[l]; });
    $("lang").textContent = l === "ar" ? "English" : "العربية";
    $("lang").lang = l === "ar" ? "en" : "ar";
    $("monitor").setAttribute("aria-label", l === "ar" ? "شاهد الفيديو كاملا" : "Watch the full video");
    drawWork();
    drawClips();
  }
  $("lang").onclick = () => {
    setLang(lang === "ar" ? "en" : "ar");
    try { localStorage.setItem("lang", lang); } catch {}
  };

  /* Phones in battery-saver mode refuse to start videos alone: any tap starts the ones on screen */
  addEventListener("click", e => {
    if (player.open) return;
    onScreen.forEach(v => { if (v.paused) preview(v); });
    if (blocked && !e.target.closest("#play")) playReel();
  });

  setLang(lang);
  syncPlay();
  playReel();
}
