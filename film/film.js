// The island film: a prerendered journey (Blender) drawn frame by frame on a canvas behind the page,
// following the scroll. Fireflies and dust are drawn live on top, so they keep moving when the scroll stops.
// No scroll hijacking: the page scrolls natively, the film only reads where it is.
(function () {
  var cv = document.getElementById('film');
  if (!cv || !cv.getContext) return;
  var cx = cv.getContext('2d');
  var N = 300;                                     // frames in the film
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var conn = navigator.connection || {};
  var light = reduce || conn.saveData || /(^|-)2g|3g/.test(conn.effectiveType || '');
  // the frames that close each part of the journey: always loaded first, and all that light mode loads
  var KEYS = [1, 30, 110, 165, 205, 240, 272, 300];
  var fmt, blobs, bmps, want, ready = 0, anchors = null;
  var fire = function (k, p) { dispatchEvent(new CustomEvent('film-progress', { detail: { k: k, p: p } })); };

  function pick() { return innerWidth / innerHeight < 0.9 ? 'mobile' : 'desktop'; }
  function url(i) { return 'film/' + fmt + '/' + ('000' + i).slice(-4) + '.webp'; }

  // ---------- loading: keys first, then ever finer passes, a few requests at a time ----------
  function order() {
    var seen = {}, out = [];
    function add(i) { if (i >= 1 && i <= N && !seen[i]) { seen[i] = 1; out.push(i); } }
    KEYS.forEach(add);
    if (!light) [16, 8, 4, 2, 1].forEach(function (s) { for (var i = 1; i <= N; i += s) add(i); });
    return out;
  }
  var gen = 0;
  function load() {
    var g = ++gen, q = order(), total = q.length, done = 0, keysLeft = KEYS.length, coarseLeft = Math.ceil(N / 8);
    blobs = []; bmps = []; ready = 0;
    function next() {
      if (g !== gen || !q.length) return;
      var i = q.shift();
      fetch(url(i)).then(function (r) { if (!r.ok) throw 0; return r.blob(); }).then(function (b) {
        if (g !== gen) return;
        blobs[i] = b; ready++;
        if (i === 1) { fire('first', 1); want = true; }
        if (KEYS.indexOf(i) >= 0) { keysLeft--; fire('keys', 1 - keysLeft / KEYS.length); }
        if ((i - 1) % 8 === 0) { coarseLeft--; fire('coarse', 1 - coarseLeft / Math.ceil(N / 8)); }
        want = true;
      }).catch(function () {}).then(function () { done++; if (done === total) { fire('keys', 1); fire('coarse', 1); } next(); });
    }
    for (var k = 0; k < 6; k++) next();
  }
  fetch('film/anchors.json').then(function (r) { return r.json(); }).then(function (a) { anchors = a; }).catch(function () {});

  // ---------- decoding: only a window of frames around the current one stays decoded ----------
  var WIN = 14, decoding = 0;
  function nearest(i) {                         // the closest frame we hold, decoded or not
    for (var d = 0; d < N; d++) { if (blobs[i - d]) return i - d; if (blobs[i + d]) return i + d; }
    return 0;
  }
  function decode(cur) {
    for (var j in bmps) if (Math.abs(j - cur) > WIN && bmps[j] && bmps[j] !== 1) { if (bmps[j].close) bmps[j].close(); delete bmps[j]; }
    if (decoding > 1) return;
    for (var d = 0; d <= WIN; d++) {
      var c = [cur + d, cur - d];
      for (var n = 0; n < 2; n++) { var i = c[n];
        if (blobs[i] && !bmps[i]) { start(i); if (decoding > 1) return; } }
    }
  }
  function start(i) {
    bmps[i] = 1; decoding++;
    var done = function (b) { decoding--; if (bmps[i] === 1) bmps[i] = b || 0; want = true; };
    if (window.createImageBitmap) createImageBitmap(blobs[i]).then(done, function () { done(0); });
    else { var im = new Image(); im.onload = function () { done(im); }; im.onerror = function () { done(0); }; im.src = URL.createObjectURL(blobs[i]); }
  }

  // ---------- scroll → frame: each section rests on its own part of the journey ----------
  function top(id) { var e = document.getElementById(id); return e ? e.getBoundingClientRect().top + scrollY : 0; }
  function height(id) { var e = document.getElementById(id); return e ? e.offsetHeight : 0; }
  var map = [];
  function measure() {
    var max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    var foot = document.querySelector('footer'), fh = foot ? foot.offsetHeight : 0;
    var pts = [
      [0, 1],
      [top('work') - innerHeight * .35, 30],
      [top('work') + height('work') * .35, 110],
      [top('about') - innerHeight * .4, 165],
      [top('about') + height('about') * .45, 205],
      [top('toolkit') - innerHeight * .1, 240],
      [top('contact') - innerHeight * .5, 262],
      [Math.min(top('contact'), max - fh - 2), 272],
      [max, 300]
    ];
    map = [];
    pts.forEach(function (p) {                       // keep it monotonic, whatever the layout does
      var y = Math.min(max, Math.max(map.length ? map[map.length - 1][0] + 1 : 0, p[0]));
      map.push([y, p[1]]);
    });
  }
  function target() {
    var y = scrollY;
    for (var i = 1; i < map.length; i++) if (y <= map[i][0]) {
      var a = map[i - 1], b = map[i], t = (y - a[0]) / Math.max(1, b[0] - a[0]);
      t = t * t * (3 - 2 * t);                       // ease into and out of each resting frame
      return a[1] + (b[1] - a[1]) * t;
    }
    return N;
  }

  // ---------- canvas ----------
  var W = 0, H = 0, dpr = 1;
  function size() {
    var w = innerWidth, h = innerHeight;
    if (w === W && Math.abs(h - H) < 120 && W) return;   // phone address bars: ignore small height changes
    W = w; H = h; dpr = Math.min(devicePixelRatio || 1, 1.5);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    var f = pick(); if (f !== fmt) { fmt = f; load(); }
    measure(); want = true;
  }

  // ---------- live fireflies out of the mailbox slot, dust over the workbench ----------
  var flies = [], dust = [], t = 0;
  for (var k = 0; k < 26; k++) dust.push({ x: Math.random() * 1.6 - .8, y: Math.random() * .7 - .1, p: Math.random() * 9, r: .6 + Math.random() * .8 });
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function anchor(f) {                              // slot / bench position for a fractional frame
    if (!anchors || !anchors[fmt]) return null;
    var A = anchors[fmt], i = Math.max(0, Math.min(N - 1, Math.floor(f) - 1)), j = Math.min(N - 1, i + 1), u = f - 1 - i;
    var a = A[i], b = A[j]; return a.map(function (v, n) { return v + (b[n] - v) * u; });
  }
  function smooth(a, b, x) { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }

  // ---------- loop ----------
  var cur = 1, shown = 0, lt = 0, idle = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = Math.min(.05, (now - (lt || now)) / 1000); lt = now;
    if (document.hidden) return;
    size();
    var tg = target();
    cur = reduce ? tg : cur + (tg - cur) * (1 - Math.exp(-dt * 9));
    if (Math.abs(tg - cur) < .01) cur = tg;
    var fi = Math.round(cur);
    if (!blobs) return;
    decode(fi);
    var night = smooth(255, 266, cur), bench = smooth(208, 222, cur) * (1 - smooth(250, 260, cur));
    var live = !reduce && (night > 0 || bench > 0);
    idle += dt;
    if (!want && !live && fi === shown && (reduce || idle < .066)) return;   // nothing new: about 15 fps for the breathing
    idle = 0; want = false; shown = fi; t += dt;
    // the frame to draw: this one if decoded, else the nearest decoded one
    var img = 0;
    for (var d = 0; d <= WIN && !img; d++) img = (bmps[fi + d] && bmps[fi + d] !== 1 && bmps[fi + d]) || (bmps[fi - d] && bmps[fi - d] !== 1 && bmps[fi - d]);
    if (!img) { var n = nearest(fi); if (n && !bmps[n]) start(n); return; }
    var iw = img.width, ih = img.height;
    var br = reduce ? 1 : 1.006 + .006 * Math.sin(now / 1300);     // a slow breath, so a still frame never feels dead
    var s = Math.max(cv.width / iw, cv.height / ih) * br, ox = (cv.width - iw * s) / 2, oy = (cv.height - ih * s) / 2;
    cx.globalCompositeOperation = 'source-over'; cx.globalAlpha = 1;
    cx.drawImage(img, ox, oy, iw * s, ih * s);
    if (reduce) return;
    var an = anchor(cur); if (!an) return;
    cx.globalCompositeOperation = 'lighter';
    // dust: warm motes floating over the bench in the last light
    if (bench > 0 && an[5] > 0) {
      var bx = ox + an[3] * iw * s, by = oy + an[4] * ih * s, pm = an[5] * ih * s;    // pixels per metre at the bench
      dust.forEach(function (m) {
        var x = bx + (m.x + Math.sin(t * .3 + m.p) * .06) * pm, y = by - (m.y + .2 + Math.sin(t * .23 + m.p) * .05) * pm;
        var a = bench * (.25 + .25 * Math.sin(t * .9 + m.p)) , r = Math.max(.8 * dpr, .006 * m.r * pm);
        cx.fillStyle = 'rgba(255,220,160,' + a.toFixed(3) + ')'; cx.beginPath(); cx.arc(x, y, r, 0, 6.283); cx.fill();
      });
    }
    // fireflies: born in the slot, a steady trickle, each lighting the trunk and the mailbox around it
    if (night > 0 && an[2] > 0) {
      var sx = ox + an[0] * iw * s, sy = oy + an[1] * ih * s, ppm = an[2] * ih * s;      // pixels per metre at the slot
      if (flies.length < 14 && Math.random() < dt * 2.4) flies.push({ x: rnd(-.08, .08), y: 0, vx: rnd(-.06, .06), vy: rnd(.18, .3), age: 0, life: rnd(3, 4.6), p: rnd(0, 9) });
      var glow = 0;
      flies = flies.filter(function (f) {
        f.age += dt; if (f.age > f.life) return false;
        f.x += (f.vx + Math.sin(f.age * 2.1 + f.p) * .1) * dt; f.y += f.vy * dt * (1 - f.age / f.life * .5);
        var a = night * Math.min(1, f.age / .35, (f.life - f.age) / 1.1) * (.6 + .4 * Math.sin(f.age * 5 + f.p));
        var x = sx + f.x * ppm, y = sy - f.y * ppm;
        glow += a * Math.max(0, 1 - f.y / .6);
        var R = .35 * ppm, g = cx.createRadialGradient(x, y, 0, x, y, R);             // the light it casts
        g.addColorStop(0, 'rgba(150,230,90,' + (a * .16).toFixed(3) + ')'); g.addColorStop(1, 'rgba(150,230,90,0)');
        cx.fillStyle = g; cx.beginPath(); cx.arc(x, y, R, 0, 6.283); cx.fill();
        var r = Math.max(2 * dpr, .03 * ppm), c = cx.createRadialGradient(x, y, 0, x, y, r);   // the firefly
        c.addColorStop(0, 'rgba(255,255,225,' + a.toFixed(3) + ')'); c.addColorStop(.3, 'rgba(200,255,140,' + (a * .8).toFixed(3) + ')'); c.addColorStop(1, 'rgba(160,240,110,0)');
        cx.fillStyle = c; cx.beginPath(); cx.arc(x, y, r, 0, 6.283); cx.fill();
        return true;
      });
      // the slot itself glows a little more while fireflies leave it
      var G = .45 * ppm, gg = cx.createRadialGradient(sx, sy, 0, sx, sy, G);
      gg.addColorStop(0, 'rgba(255,200,120,' + (night * Math.min(.22, .05 + glow * .05)).toFixed(3) + ')'); gg.addColorStop(1, 'rgba(255,200,120,0)');
      cx.fillStyle = gg; cx.beginPath(); cx.arc(sx, sy, G, 0, 6.283); cx.fill();
    } else flies.length = 0;
  }
  addEventListener('resize', function () { size(); measure(); want = true; });
  addEventListener('load', function () { measure(); want = true; });
  addEventListener('scroll', function () { want = true; }, { passive: true });
  if (window.ResizeObserver) new ResizeObserver(function () { measure(); want = true; }).observe(document.body);
  size();
  requestAnimationFrame(frame);
})();
