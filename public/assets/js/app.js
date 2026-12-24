/* Fix My Speaker — tools (Web Audio API). All sound is generated in the browser; nothing is uploaded. */
(function () {
  "use strict";

  // ---------- nav ----------
  var navBtn = document.querySelector(".nav-toggle");
  var nav = document.getElementById("site-nav");
  if (navBtn && nav) {
    navBtn.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      navBtn.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }

  // ---------- shared audio ----------
  var ctx = null, master = null, analyser = null;
  function audio() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) {}
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0;
      analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      master.connect(analyser);
      analyser.connect(ctx.destination);
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }
  function fadeTo(v, t) {
    var now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(v, now + (t || 0.08));
  }

  // pattern builders: schedule frequency/gain on an oscillator for `dur` seconds from t0
  var F = 165;
  function sched(pattern, osc, gate, t0, dur) {
    var f = osc.frequency, g = gate.gain, t, end = t0 + dur;
    f.setValueAtTime(F, t0); g.setValueAtTime(1, t0);
    if (pattern === "water") return;
    if (pattern === "pulse") {
      for (t = t0; t < end; t += 0.75) {
        g.setValueAtTime(1, t); g.setValueAtTime(1, t + 0.48);
        g.linearRampToValueAtTime(0.05, t + 0.52); g.setValueAtTime(0.05, t + 0.72); g.linearRampToValueAtTime(1, t + 0.75);
      }
      return;
    }
    if (pattern === "deep") {
      var third = dur / 3;
      sched("pulse", osc, gate, t0 + third, third);
      g.setValueAtTime(1, t0 + 2 * third);
      for (t = t0 + 2 * third; t < end; t += 4) {
        f.setValueAtTime(120, t); f.linearRampToValueAtTime(300, t + 2); f.linearRampToValueAtTime(120, t + 4);
      }
      return;
    }
    if (pattern === "dust") {
      // alternate a low sweep (100-300 Hz) and a high sweep (2-10 kHz), 6 s each
      for (t = t0; t < end; t += 12) {
        f.setValueAtTime(100, t); f.linearRampToValueAtTime(300, t + 3); f.linearRampToValueAtTime(100, t + 6);
        f.setValueAtTime(2000, t + 6); f.exponentialRampToValueAtTime(10000, t + 11.9);
      }
    }
  }

  function drawScope(canvas, running) {
    var c = canvas.getContext("2d"), buf = new Uint8Array(analyser ? analyser.fftSize : 1024);
    function frame() {
      var w = canvas.width = canvas.clientWidth * (window.devicePixelRatio || 1);
      var h = canvas.height = canvas.clientHeight * (window.devicePixelRatio || 1);
      c.clearRect(0, 0, w, h);
      if (!analyser || !running()) return;
      analyser.getByteTimeDomainData(buf);
      c.lineWidth = 2 * (window.devicePixelRatio || 1);
      c.strokeStyle = "rgba(34,211,238,.55)";
      c.beginPath();
      for (var i = 0; i < buf.length; i++) {
        var x = (i / (buf.length - 1)) * w, y = h / 2 + ((buf[i] - 128) / 128) * h * 0.35;
        if (i) c.lineTo(x, y); else c.moveTo(x, y);
      }
      c.stroke();
      requestAnimationFrame(frame);
    }
    frame();
  }

  // ---------- cleaner (home + dust page) ----------
  var STAGES = {
    water: [
      { at: 0, name: "Warm-up", msgs: ["Starting the 165 Hz tone… keep the speaker pointing down.", "The speaker cone is starting to move. Make sure the volume is at maximum."] },
      { at: 0.1, name: "Push water", msgs: ["Pushing water out with a steady 165 Hz tone…", "Each vibration pushes droplets toward the grille.", "You may feel a light buzz in your hand. That is normal.", "Keep the phone tilted so the water can drip out."] },
      { at: 0.6, name: "Clear drops", msgs: ["Clearing the last droplets from the speaker mesh…", "Water near the edges of the grille is moving out now.", "Hold steady, nearly done with this run."] },
      { at: 0.9, name: "Finish", msgs: ["Finishing up… lowering the tone smoothly."] }
    ],
    pulse: [
      { at: 0, name: "Warm-up", msgs: ["Starting 165 Hz pulses… speaker facing down."] },
      { at: 0.1, name: "Pulse", msgs: ["Pulsing on and off to shake droplets loose…", "The stop-start motion breaks up water stuck to the mesh.", "Keep the volume at maximum for the strongest pulses."] },
      { at: 0.6, name: "Shake out", msgs: ["Shaking out the remaining drops…", "Tilt the phone a little if you can see water at the grille."] },
      { at: 0.9, name: "Finish", msgs: ["Finishing up… almost done."] }
    ],
    deep: [
      { at: 0, name: "Steady 165 Hz", msgs: ["Phase 1 of 3: steady 165 Hz tone to push water out…", "Phase 1 of 3: the cone is moving at full stroke."] },
      { at: 1 / 3, name: "Pulse", msgs: ["Phase 2 of 3: pulsing to break up clinging droplets…", "Phase 2 of 3: short bursts, short pauses."] },
      { at: 2 / 3, name: "Sweep", msgs: ["Phase 3 of 3: sweeping 120–300 Hz to reach every spot…", "Phase 3 of 3: different notes shake different droplets."] },
      { at: 0.95, name: "Finish", msgs: ["Finishing the deep clean…"] }
    ],
    dust: [
      { at: 0, name: "Low sweep", msgs: ["Low sweep (100–300 Hz): moving air through the grille…", "Big cone movements push loose dust outward."] },
      { at: 0.5, name: "High sweep", msgs: ["High sweep (2–10 kHz): rattling light dust and lint…", "Fast, short vibrations loosen fine particles."] }
    ]
  };
  var cleaner = document.querySelector("[data-cleaner]");
  if (cleaner) {
    var playBtn = cleaner.querySelector(".play");
    var label = playBtn.querySelector(".label");
    var timeEl = playBtn.querySelector(".time");
    var bar = cleaner.querySelector(".ring .bar");
    var status = cleaner.querySelector(".status");
    var vol = cleaner.querySelector("[name=volume]");
    var vib = cleaner.querySelector("[name=vibrate]");
    var scope = cleaner.querySelector("canvas");
    var pfill = cleaner.querySelector(".pbar span");
    var pbarEl = cleaner.querySelector(".pbar");
    var pct = cleaner.querySelector(".pct");
    var hzEl = cleaner.querySelector(".hz");
    var stageList = cleaner.querySelector(".stages");
    var done = document.querySelector(".done-card");
    var CIRC = 2 * Math.PI * 104;
    bar.style.strokeDasharray = CIRC; bar.style.strokeDashoffset = CIRC;
    var osc = null, gate = null, timer = null, vibTimer = null, startAt = 0, total = 0, running = false;
    var pattern = "water", stageIdx = -1, msgIdx = 0, lastMsgAt = 0, runs = 0;

    if (vib && !("vibrate" in navigator)) {
      vib.disabled = true;
      var vl = vib.closest("label"); if (vl) vl.title = "Your browser does not allow vibration (iPhone Safari never does).";
    }
    function val(name) { var el = cleaner.querySelector("[name=" + name + "]:checked"); return el ? el.value : null; }
    function fmt(s) { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2); }
    function curPattern() { return cleaner.getAttribute("data-cleaner") === "dust" ? "dust" : (val("mode") || "water"); }
    function drawStages(p) {
      stageList.innerHTML = "";
      STAGES[p].forEach(function (s, i) { var li = document.createElement("li"); li.textContent = s.name; li.setAttribute("data-i", i); stageList.appendChild(li); });
    }
    function setStage(i) {
      stageList.querySelectorAll("li").forEach(function (li, k) {
        li.className = k < i ? "done" : k === i ? "now" : "";
        if (k === i) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
      });
    }
    function say(t) { status.textContent = t; }
    function setProgress(f) {
      var v = Math.round(f * 100);
      pfill.style.width = v + "%"; pct.textContent = v + "%"; pbarEl.setAttribute("aria-valuenow", v);
      bar.style.strokeDashoffset = CIRC * (1 - f);
    }

    function stop(finished) {
      if (!running) return;
      running = false;
      clearInterval(timer); clearInterval(vibTimer);
      try { navigator.vibrate && navigator.vibrate(0); } catch (e) {}
      if (ctx) {
        fadeTo(0, 0.1);
        var o = osc; setTimeout(function () { try { o.stop(); o.disconnect(); } catch (e) {} }, 150);
      }
      cleaner.classList.remove("running");
      playBtn.setAttribute("aria-pressed", "false");
      label.textContent = finished ? "Run again" : "Start";
      timeEl.textContent = fmt(total);
      hzEl.textContent = pattern === "dust" ? "100 Hz – 10 kHz" : "165 Hz";
      if (finished) {
        runs++;
        setProgress(1); stageList.querySelectorAll("li").forEach(function (li) { li.className = "done"; });
        say(runs === 1 ? "Run complete. Wipe the grille, then play a song to check the sound." : "Run " + runs + " complete. If it still sounds dull, let the phone air dry for a few hours.");
        if (done) { done.hidden = false; var rc = done.querySelector(".runs"); if (rc) rc.textContent = runs; try { done.scrollIntoView({ behavior: "smooth", block: "nearest" }); } catch (e) {} }
      } else {
        setProgress(0); setStage(-1);
        say("Stopped. Press Start when you are ready.");
      }
    }

    function start() {
      if (!audio()) { say("Your browser does not support the Web Audio API. Try Chrome, Safari or Firefox."); return; }
      pattern = curPattern();
      total = parseInt(val("length") || "60", 10);
      osc = ctx.createOscillator(); osc.type = "sine";
      gate = ctx.createGain();
      osc.connect(gate); gate.connect(master);
      var t0 = ctx.currentTime + 0.02;
      sched(pattern, osc, gate, t0, total);
      osc.start(t0); osc.stop(t0 + total + 0.3);
      fadeTo(parseFloat(vol.value), 0.12);
      running = true; startAt = performance.now(); stageIdx = -1; msgIdx = 0; lastMsgAt = 0;
      try { document.dispatchEvent(new Event("fms:tool-start")); } catch (e) {}
      if (done) done.hidden = true;
      drawStages(pattern);
      cleaner.classList.add("running");
      playBtn.setAttribute("aria-pressed", "true");
      label.textContent = "Stop";
      drawScope(scope, function () { return running; });
      tick();
      timer = setInterval(tick, 200);
      if (vib && vib.checked && navigator.vibrate) {
        navigator.vibrate(500);
        vibTimer = setInterval(function () { navigator.vibrate(500); }, 700);
      }
    }
    function tick() {
      var el = (performance.now() - startAt) / 1000, f = Math.min(1, el / total);
      timeEl.textContent = fmt(total - el);
      setProgress(f);
      if (osc) { var hz = osc.frequency.value; hzEl.textContent = (hz >= 1000 ? (hz / 1000).toFixed(1) + " kHz" : Math.round(hz) + " Hz"); }
      var st = STAGES[pattern], i;
      if (pattern === "dust") i = (el % 12) < 6 ? 0 : 1;
      else { i = 0; for (var k = 0; k < st.length; k++) if (f >= st[k].at) i = k; }
      if (i !== stageIdx) { stageIdx = i; msgIdx = 0; lastMsgAt = el; setStage(i); say(st[i].msgs[0]); }
      else if (el - lastMsgAt >= 4.5 && st[i].msgs.length > 1) {
        msgIdx = (msgIdx + 1) % st[i].msgs.length; lastMsgAt = el; say(st[i].msgs[msgIdx]);
      }
      if (el >= total) stop(true);
    }
    playBtn.addEventListener("click", function () { running ? stop(false) : start(); });
    vol.addEventListener("input", function () { if (running && ctx) fadeTo(parseFloat(vol.value), 0.05); });
    cleaner.addEventListener("change", function (e) {
      if (running) return;
      if (e.target.name === "length") timeEl.textContent = fmt(parseInt(e.target.value, 10));
      if (e.target.name === "mode") { drawStages(curPattern()); say(readyText()); }
    });
    document.addEventListener("visibilitychange", function () { if (document.hidden && running) stop(false); });
    document.addEventListener("fms:sample-play", function () { if (running) stop(false); });
    function readyText() {
      return curPattern() === "dust" ? "Ready. Turn the volume up, point the speaker down and press Start."
        : "Ready. Volume up, case off, speaker facing down, then press Start.";
    }
    var again = document.querySelector("[data-run-again]");
    if (again) again.addEventListener("click", function () { if (!running) { window.scrollTo({ top: cleaner.getBoundingClientRect().top + window.scrollY - 80, behavior: "smooth" }); start(); } });
    timeEl.textContent = fmt(parseInt(val("length") || "60", 10));
    drawStages(curPattern()); say(readyText());
  }

  // ---------- speaker test ----------
  var st = document.querySelector("[data-speaker-test]");
  if (st) {
    var stStatus = st.querySelector(".status"), stVol = st.querySelector("[name=volume]");
    var cur = null, curBtn = null;
    function stopTest() {
      if (cur) { fadeTo(0, 0.06); var c = cur; setTimeout(function () { try { c.src.stop(); } catch (e) {} }, 90); cur = null; }
      if (curBtn) curBtn.setAttribute("aria-pressed", "false"); curBtn = null;
    }
    function makeSource(kind, t0) {
      if (kind === "noise") {
        var len = ctx.sampleRate * 2, b = ctx.createBuffer(1, len, ctx.sampleRate), d = b.getChannelData(0), last = 0;
        for (var i = 0; i < len; i++) { var wn = Math.random() * 2 - 1; last = (last + 0.02 * wn) / 1.02; d[i] = last * 3.5; }
        var s = ctx.createBufferSource(); s.buffer = b; s.loop = true; return s;
      }
      var o = ctx.createOscillator(); o.type = "sine";
      if (kind === "sweep") {
        for (var t = t0; t < t0 + 60; t += 8) { o.frequency.setValueAtTime(50, t); o.frequency.exponentialRampToValueAtTime(15000, t + 8); }
      } else o.frequency.value = 440;
      return o;
    }
    st.querySelectorAll("[data-pan]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var same = curBtn === btn; stopTest(); if (same) { stStatus.textContent = "Stopped."; return; }
        if (!audio()) { stStatus.textContent = "Web Audio is not supported in this browser."; return; }
        var pan = parseFloat(btn.getAttribute("data-pan")), kind = st.querySelector("[name=signal]:checked").value;
        var t0 = ctx.currentTime + 0.02, src = makeSource(kind, t0), node;
        if (ctx.createStereoPanner) { node = ctx.createStereoPanner(); node.pan.value = pan; }
        else { node = ctx.createPanner(); node.panningModel = "equalpower"; node.setPosition(pan, 0, 1 - Math.abs(pan)); }
        src.connect(node); node.connect(master); src.start(t0);
        fadeTo(parseFloat(stVol.value), 0.08);
        cur = { src: src }; curBtn = btn; btn.setAttribute("aria-pressed", "true");
        stStatus.textContent = "Playing on " + btn.getAttribute("data-name") + ". Tap again to stop.";
      });
    });
    stVol.addEventListener("input", function () { if (cur) fadeTo(parseFloat(stVol.value), 0.05); });
  }

  // ---------- tone generator ----------
  var tg = document.querySelector("[data-tone]");
  if (tg) {
    var slider = tg.querySelector("[name=fslider]"), num = tg.querySelector("[name=freq]"), read = tg.querySelector(".freq-read span");
    var wave = tg.querySelector("[name=wave]"), tVol = tg.querySelector("[name=volume]"), tBtn = tg.querySelector("[data-toggle]");
    var tStatus = tg.querySelector(".status"), tOsc = null, freq = 165;
    var MIN = 20, MAX = 20000, L = Math.log(MAX / MIN);
    function toSlider(f) { return Math.round(1000 * Math.log(f / MIN) / L); }
    function fromSlider(v) { return MIN * Math.exp(L * v / 1000); }
    function setFreq(f, from) {
      f = Math.min(MAX, Math.max(MIN, Math.round(f * 10) / 10));
      freq = f; read.textContent = f >= 1000 ? (f / 1000).toFixed(f >= 10000 ? 1 : 2) + " k" : String(f);
      if (from !== "num") num.value = f;
      if (from !== "slider") slider.value = toSlider(f);
      if (tOsc) tOsc.frequency.setTargetAtTime(f, ctx.currentTime, 0.015);
    }
    slider.addEventListener("input", function () { setFreq(fromSlider(+slider.value), "slider"); });
    num.addEventListener("change", function () { if (+num.value) setFreq(+num.value, "num"); });
    tg.querySelectorAll("[data-step]").forEach(function (b) {
      b.addEventListener("click", function () {
        var s = b.getAttribute("data-step");
        setFreq(s === "x2" ? freq * 2 : s === "d2" ? freq / 2 : freq + parseFloat(s));
      });
    });
    tg.querySelectorAll("[data-preset]").forEach(function (b) {
      b.addEventListener("click", function () { setFreq(parseFloat(b.getAttribute("data-preset"))); });
    });
    wave.addEventListener("change", function () { if (tOsc) tOsc.type = wave.value; });
    tVol.addEventListener("input", function () { if (tOsc) fadeTo(parseFloat(tVol.value), 0.05); });
    tBtn.addEventListener("click", function () {
      if (tOsc) {
        fadeTo(0, 0.08); var o = tOsc; tOsc = null; setTimeout(function () { try { o.stop(); } catch (e) {} }, 110);
        tBtn.setAttribute("aria-pressed", "false"); tBtn.textContent = "Play tone"; tStatus.textContent = "Stopped."; return;
      }
      if (!audio()) { tStatus.textContent = "Web Audio is not supported in this browser."; return; }
      tOsc = ctx.createOscillator(); tOsc.type = wave.value; tOsc.frequency.value = freq;
      tOsc.connect(master); tOsc.start(); fadeTo(parseFloat(tVol.value), 0.1);
      tBtn.setAttribute("aria-pressed", "true"); tBtn.textContent = "Stop tone";
      tStatus.textContent = "Playing " + freq + " Hz.";
    });
    setFreq(165);
  }
})();

/* ---------- install this app (PWA) ---------- */
(function () {
  "use strict";
  var KEY = "fms-install-dismissed", DAYS = 14;
  var standalone = (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
  if (standalone) return;
  var ua = navigator.userAgent || "";
  var isIOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var banner = document.querySelector("[data-install-banner]");
  var rows = document.querySelectorAll("[data-install-row]");
  var deferred = null;
  function dismissedRecently() {
    try { var t = +localStorage.getItem(KEY); return t && (Date.now() - t) < DAYS * 864e5; } catch (e) { return false; }
  }
  function showRows() { rows.forEach(function (r) { r.hidden = false; }); }
  function hideAll() { rows.forEach(function (r) { r.hidden = true; }); if (banner) banner.hidden = true; }
  function showBanner() { if (banner && !dismissedRecently()) { banner.hidden = false; document.body.classList.add("has-install-banner"); } }
  function closeBanner() {
    if (!banner) return; banner.hidden = true; document.body.classList.remove("has-install-banner");
    try { localStorage.setItem(KEY, String(Date.now())); } catch (e) {}
  }
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault(); deferred = e; showRows(); setTimeout(showBanner, 1200);
  });
  window.addEventListener("appinstalled", function () { deferred = null; hideAll(); });
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-install],[data-install-dismiss]");
    if (!t) return;
    if (t.hasAttribute("data-install-dismiss")) { closeBanner(); return; }
    if (deferred) {
      deferred.prompt();
      deferred.userChoice.then(function (c) { if (c && c.outcome === "accepted") hideAll(); else closeBanner(); deferred = null; });
    } else if (isIOS) {
      var row = document.querySelector("[data-install-row]");
      var steps = row && row.querySelector(".ios-steps");
      if (steps) { steps.hidden = false; row.hidden = false; row.scrollIntoView({ behavior: "smooth", block: "center" }); }
      closeBanner();
    }
  });
  if (isIOS) {
    showRows();
    if (banner) { var sub = banner.querySelector(".ib-sub"); if (sub) sub.textContent = "Tap Share, then Add to Home Screen."; var ib = banner.querySelector("[data-install]"); if (ib) ib.textContent = "How?"; }
    setTimeout(showBanner, 1200);
  }
})();

/* ---------- downloadable sounds: play one at a time ---------- */
(function () {
  "use strict";
  var items = document.querySelectorAll("[data-sound]");
  if (!items.length) return;
  var current = null;
  function setState(li, playing) {
    var b = li.querySelector(".snd-play"), name = li.querySelector("b").textContent;
    li.classList.toggle("playing", playing);
    b.setAttribute("aria-pressed", playing ? "true" : "false");
    b.setAttribute("aria-label", (playing ? "Pause " : "Play ") + name);
  }
  function pauseCurrent() { if (current) { current.querySelector("audio").pause(); } }
  items.forEach(function (li) {
    var a = li.querySelector("audio"), btn = li.querySelector(".snd-play"), bar = li.querySelector(".snd-bar i");
    btn.addEventListener("click", function () {
      if (!a.paused) { a.pause(); return; }
      if (current && current !== li) pauseCurrent();
      try { document.dispatchEvent(new Event("fms:sample-play")); } catch (e) {}
      current = li;
      var p = a.play(); if (p && p.catch) p.catch(function () { setState(li, false); });
    });
    a.addEventListener("play", function () { setState(li, true); });
    a.addEventListener("pause", function () { setState(li, false); });
    a.addEventListener("ended", function () { setState(li, false); a.currentTime = 0; bar.style.width = "0"; if (current === li) current = null; });
    a.addEventListener("timeupdate", function () { if (a.duration) bar.style.width = (a.currentTime / a.duration * 100) + "%"; });
  });
  document.addEventListener("fms:tool-start", pauseCurrent);
  document.addEventListener("visibilitychange", function () { if (document.hidden) pauseCurrent(); });
})();
