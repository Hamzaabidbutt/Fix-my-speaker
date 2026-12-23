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
    var CIRC = 2 * Math.PI * 104;
    bar.style.strokeDasharray = CIRC; bar.style.strokeDashoffset = CIRC;
    var osc = null, gate = null, timer = null, vibTimer = null, startAt = 0, total = 0, running = false;

    if (vib && !("vibrate" in navigator)) {
      vib.disabled = true;
      var vl = vib.closest("label"); if (vl) vl.title = "Your browser does not allow vibration (iPhone Safari never does).";
    }
    function val(name) { var el = cleaner.querySelector("[name=" + name + "]:checked"); return el ? el.value : null; }
    function fmt(s) { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ":" + ("0" + (s % 60)).slice(-2); }

    function stop(done) {
      if (!running) return;
      running = false;
      clearInterval(timer); clearInterval(vibTimer);
      try { navigator.vibrate && navigator.vibrate(0); } catch (e) {}
      if (ctx) {
        fadeTo(0, 0.1);
        var o = osc; setTimeout(function () { try { o.stop(); o.disconnect(); } catch (e) {} }, 150);
      }
      playBtn.setAttribute("aria-pressed", "false");
      label.textContent = done ? "Run again" : "Start";
      timeEl.textContent = fmt(total);
      bar.style.strokeDashoffset = done ? 0 : CIRC;
      status.textContent = done ? "Done. Wipe the grille, then play some music to check the sound." : "Stopped.";
    }

    function start() {
      if (!audio()) { status.textContent = "Your browser does not support the Web Audio API. Try Chrome, Safari or Firefox."; return; }
      var pattern = cleaner.getAttribute("data-cleaner") === "dust" ? "dust" : (val("mode") || "water");
      total = parseInt(val("length") || "60", 10);
      osc = ctx.createOscillator(); osc.type = "sine";
      gate = ctx.createGain();
      osc.connect(gate); gate.connect(master);
      var t0 = ctx.currentTime + 0.02;
      sched(pattern, osc, gate, t0, total);
      osc.start(t0); osc.stop(t0 + total + 0.3);
      fadeTo(parseFloat(vol.value), 0.12);
      running = true; startAt = performance.now();
      playBtn.setAttribute("aria-pressed", "true");
      label.textContent = "Stop";
      status.textContent = pattern === "dust" ? "Playing the dust sweep… keep the speaker facing down." : "Playing… keep the speaker facing down.";
      drawScope(scope, function () { return running; });
      timer = setInterval(function () {
        var el = (performance.now() - startAt) / 1000;
        timeEl.textContent = fmt(total - el);
        bar.style.strokeDashoffset = CIRC * (1 - Math.min(1, el / total));
        if (el >= total) stop(true);
      }, 200);
      if (vib && vib.checked && navigator.vibrate) {
        navigator.vibrate(500);
        vibTimer = setInterval(function () { navigator.vibrate(500); }, 700);
      }
    }
    playBtn.addEventListener("click", function () { running ? stop(false) : start(); });
    vol.addEventListener("input", function () { if (running && ctx) fadeTo(parseFloat(vol.value), 0.05); });
    cleaner.addEventListener("change", function (e) {
      if (e.target.name === "length" && !running) timeEl.textContent = fmt(parseInt(e.target.value, 10));
    });
    document.addEventListener("visibilitychange", function () { if (document.hidden && running) stop(false); });
    timeEl.textContent = fmt(parseInt(val("length") || "60", 10));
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
