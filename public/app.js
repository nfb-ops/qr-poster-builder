/* QR Poster Builder: интерфейс. Пружины на rAF, без библиотек. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var RM = window.matchMedia('(prefers-reduced-motion: reduce)');
  var NS = 'http://www.w3.org/2000/svg';

  /* ---------- пружины ---------- */
  var active = new Set(), last = 0, raf = 0;
  function tick(t) {
    var dt = Math.min(0.032, (t - last) / 1000 || 0.016); last = t;
    active.forEach(function (s) { if (s.step(dt)) active.delete(s); });
    raf = active.size ? requestAnimationFrame(tick) : 0;
  }
  function Spring(v, o) { this.v = v; this.t = v; this.vel = 0; this.resp = (o && o.response) || 0.35; this.damp = o && o.damping != null ? o.damping : 1; this.cb = null; this.eps = o && o.eps != null ? o.eps : 0.02; this.epsV = o && o.epsV != null ? o.epsV : 0.05; }
  Spring.prototype.to = function (t, vel, o) {
    this.t = t; if (vel != null) this.vel = vel;
    if (o) { if (o.response) this.resp = o.response; if (o.damping != null) this.damp = o.damping; }
    if (RM.matches) { this.v = t; this.vel = 0; if (this.cb) this.cb(this.v); if (this.end) this.end(this.v); return; }
    if (!active.has(this)) { active.add(this); if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } }
  };
  Spring.prototype.set = function (v) { this.v = v; this.t = v; this.vel = 0; active.delete(this); if (this.cb) this.cb(v); };
  Spring.prototype.step = function (dt) {
    var w = 2 * Math.PI / this.resp, n = Math.ceil(dt / 0.004), h = dt / n;
    for (var i = 0; i < n; i++) {
      var a = -w * w * (this.v - this.t) - 2 * this.damp * w * this.vel;
      this.vel += a * h; this.v += this.vel * h;
    }
    var done = Math.abs(this.v - this.t) < this.eps && Math.abs(this.vel) < this.epsV;
    if (done) { this.v = this.t; this.vel = 0; }
    if (this.cb) this.cb(this.v);
    if (done && this.end) this.end(this.v);
    return done;
  };

  /* ---------- мелочи ---------- */
  function icon(path) {
    var s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'i');
    path.split('|').forEach(function (d) { var p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); s.appendChild(p); });
    return s;
  }
  var CHECK = 'M5 12.5l4.5 4.5L19 7.5', ALERT = 'M12 8v5M12 16.5v.01|M12 3 2.5 20h19z';
  function debounce(fn, ms) { var t; return function () { var a = arguments, c = this; clearTimeout(t); t = setTimeout(function () { fn.apply(c, a); }, ms); }; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function rubber(over, dim) { return (over * dim * 0.55) / (dim + 0.55 * Math.abs(over)); }

  /* нажатие: отклик на pointerdown, а не на click */
  document.addEventListener('pointerdown', function (e) {
    var el = e.target.closest && e.target.closest('.btn, [data-press], .toggle, .sw, .tb, .stpb, .seg [role=radio]');
    if (!el) return;
    el.classList.add('is-down');
    var off = function () { el.classList.remove('is-down'); window.removeEventListener('pointerup', off, true); window.removeEventListener('pointercancel', off, true); };
    window.addEventListener('pointerup', off, true); window.addEventListener('pointercancel', off, true);
  }, true);

  /* ---------- тосты ---------- */
  var toastEl = null, toastTimer = 0;
  function toast(msg, o) {
    o = o || {};
    var host = $('#toasts');
    if (toastEl) killToast(toastEl, true);
    var t = document.createElement('div'); t.className = 'toast';
    var s = document.createElement('span'); s.textContent = msg; t.appendChild(s);
    if (o.action) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm'; b.textContent = o.label || 'Вернуть';
      b.addEventListener('pointerdown', function () { o.action(); killToast(t); });
      b.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { o.action(); killToast(t); } });
      t.appendChild(b);
    }
    host.appendChild(t); toastEl = t;
    requestAnimationFrame(function () { requestAnimationFrame(function () { t.classList.add('in'); }); });
    clearTimeout(toastTimer);
    if (o.ms !== 0) toastTimer = setTimeout(function () { killToast(t); }, o.ms || (o.action ? 7000 : 3800));
    return t;
  }
  function killToast(t, fast) {
    if (!t || !t.parentNode) return;
    if (toastEl === t) toastEl = null;
    t.classList.remove('in'); t.classList.add('out');
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, fast ? 0 : 260);
  }

  /* ---------- состояние ---------- */
  var KEY = 'qr-poster-builder-v1';
  function defaults() {
    return {
      channel: 'tg', mainQr: 'wallet', offer: 'rub', rub: '', pct: '', kind: 'cashback', sub: '', spend: '30',
      name: '', logoRaw: null, logo: null, logoTone: 'auto', removeBg: false, bgAuto: false, cover: null, coverPos: { x: 0.5, y: 0.5, zoom: 1 }, icon: null,
      bg: '#D25E37', accent: '#55291B', text: '#55291B', colorsTouched: false, textTouched: false, accentWant: '', textWant: '',
      link1: '', link2: '', linkTg: '', linkWallet: '', chips: false, layout: 'uni-v', theme: 'light', demo: false, sample: '', _src: {},
      cardView: 'wallet', tgFollow: { logo: true, cover: true, bg: true, text: true }, other: null, accentManual: false, textManual: false
    };
  }
  /* пример: всё заполнено, чтобы постер сразу был живым; id из Samples.list */
  function demoState(id) {
    var sm = Samples.get(id || 'bakery'), d = defaults();
    Object.assign(d, { name: sm.name, offer: 'combo', rub: '300', pct: '10', kind: 'cashback', sub: sm.subs[0], spend: '30', linkWallet: 'https://example.com/card', channel: 'wallet', bg: sm.bg, accent: sm.accent, text: sm.text, demo: true, sample: sm.id });
    return d;
  }
  /* логотип, баннер и иконка примера рисует Samples на canvas */
  function demoImages() {
    return Samples.draw(S.sample || 'bakery').then(function (o) {
      S.logoRaw = o.logo; S.logo = o.logo; S.icon = o.icon; S.cover = o.cover;
    });
  }
  var S = demoState();
  var PT = window.PT = { go: function (n) { go(n); }, state: S, set: function (p) { set(p); }, layouts: function () { return layoutList(); } };

  function layoutList() {
    var out = [];
    Poster.available(S).forEach(function (id) { Poster.themes(id).forEach(function (th) { out.push({ id: id, theme: th }); }); });
    return out;
  }
  function ensureLayout() {
    var av = Poster.available(S), ch = false;
    if (av.indexOf(S.layout) < 0) { S.layout = 'uni-v'; ch = true; }
    /* тема «Цветной» есть только у премиума с картой; у остальных шаблонов вместо неё светлая */
    if (Poster.themes(S.layout).indexOf(S.theme) < 0) S.theme = 'light';
    return ch;
  }
  function layoutId() { return S.layout + ':' + S.theme; }

  /* ---------- сохранение ---------- */
  var saveSoon = debounce(function () {
    var o = serial(), full = JSON.stringify(Object.assign({}, o, { _src: Object.assign({}, o._src, S._src.icon ? { icon: S._src.icon } : {}) }));
    try { localStorage.setItem(KEY, full); }
    catch (e) { try { var o2 = Object.assign({}, o); delete o2._src; if (o2.tgv) { o2.tgv = Object.assign({}, o2.tgv); delete o2.tgv._sl; delete o2.tgv._sc; } localStorage.setItem(KEY, JSON.stringify(o2)); } catch (e2) { /* молча */ } }
  }, 400);
  function restore() {
    var raw = null;
    try { raw = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    if (!raw) return demoImages();
    return applyRaw(raw);
  }
  function applyRaw(raw) {
    var src = raw._src || {};
    Object.keys(raw).forEach(function (k) { if (k !== '_src' && k !== 'tgv' && k !== 'other' && k in S) S[k] = raw[k]; });
    if (raw.textManual === undefined) S.textManual = !!raw.textTouched; /* старое сохранение: свой цвет текста помечен textTouched */
    S.cardView = 'wallet'; if (!S.tgFollow) S.tgFollow = { logo: true, cover: true, bg: true, text: true };
    if (raw.linkTg === undefined && raw.linkWallet === undefined) {
      /* старый черновик: link1/link2 разложить по каналу */
      S.linkTg = ''; S.linkWallet = '';
      if (S.channel === 'tg') S.linkTg = raw.link1 || '';
      else if (S.channel === 'wallet') S.linkWallet = raw.link1 || '';
      else { S.linkWallet = raw.link1 || ''; S.linkTg = raw.link2 || ''; }
    }
    var jobs = [];
    if (raw.tgv && S.channel === 'both') {
      var tv = Object.assign({}, raw.tgv), tj = [];
      tv.logoRaw = null; tv.logo = null; tv.cover = null;
      if (tv._sl) tj.push(loadImg(tv._sl).then(function (im) { tv.logoRaw = toCanvas(im, 1600); }).catch(function () {}));
      if (tv._sc) tj.push(loadImg(tv._sc).then(function (im) { tv.cover = toCanvas(im, 1600); }).catch(function () {}));
      jobs.push(Promise.all(tj).then(function () {
        if (tv.logoRaw) { var keep = pickC(S); applyC(tv); S.logo = makeLogo(); tv.logo = S.logo; applyC(keep); }
        S.other = tv;
      }));
    }
    ['logoRaw', 'cover', 'icon'].forEach(function (k) {
      if (!src[k]) return;
      jobs.push(loadImg(src[k]).then(function (im) { S[k] = toCanvas(im, 1600); S._src[k] = src[k]; }).catch(function () {}));
    });
    if (S.demo) jobs.push(demoImages());
    return Promise.all(jobs).then(function () { if (S.logoRaw && !S.demo) S.logo = makeLogo(); });
  }

  /* ---------- картинки ---------- */
  function loadImg(src) { return new Promise(function (res, rej) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = rej; im.src = src; }); }
  function toCanvas(im, max) {
    var w = im.naturalWidth || im.width, h = im.naturalHeight || im.height, k = Math.min(1, max / Math.max(w, h));
    var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    var x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, c.width, c.height);
    return c;
  }
  function fileToCanvas(file, max) {
    var isSvg = /svg/i.test(file.type) || /\.svg$/i.test(file.name);
    if (!isSvg) {
      var url = URL.createObjectURL(file);
      return loadImg(url).then(function (im) { var c = toCanvas(im, max); URL.revokeObjectURL(url); return c; });
    }
    return file.text().then(function (txt) {
      var doc = new DOMParser().parseFromString(txt, 'image/svg+xml'), svg = doc.documentElement, w = 0, h = 0;
      var vb = (svg.getAttribute('viewBox') || '').split(/[\s,]+/).map(parseFloat);
      if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) { w = vb[2]; h = vb[3]; }
      else { w = parseFloat(svg.getAttribute('width')) || 512; h = parseFloat(svg.getAttribute('height')) || 512; }
      var k = 1024 / Math.max(w, h);
      svg.setAttribute('width', Math.round(w * k)); svg.setAttribute('height', Math.round(h * k));
      if (!svg.getAttribute('viewBox')) svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
      var u = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }));
      return loadImg(u).then(function (im) { var c = toCanvas(im, max); URL.revokeObjectURL(u); return c; });
    });
  }
  function dataOf(cv, type) { try { return cv.toDataURL(type || 'image/png', 0.86); } catch (e) { return ''; } }

  function hasAlpha(cv) {
    var d = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, cv.width, cv.height).data, n = 0, tot = 0;
    for (var i = 3; i < d.length; i += 4 * 7) { tot++; if (d[i] < 245) n++; }
    return n / tot > 0.01;
  }
  function cornerBg(cv) {
    var x = cv.getContext('2d', { willReadFrequently: true }), w = cv.width, h = cv.height, pts = [[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]];
    var cs = pts.map(function (p) { return Array.prototype.slice.call(x.getImageData(p[0], p[1], 1, 1).data); });
    var ok = cs.every(function (c) { return Math.abs(c[0] - cs[0][0]) + Math.abs(c[1] - cs[0][1]) + Math.abs(c[2] - cs[0][2]) < 60; });
    return ok ? cs[0] : null;
  }
  /* убрать однотонный фон: заливка от краёв с допуском и мягкой кромкой */
  function removeBackground(cv) {
    var bgc = cornerBg(cv); if (!bgc) return cv;
    var w = cv.width, h = cv.height, out = document.createElement('canvas'); out.width = w; out.height = h;
    var x = out.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0);
    var img = x.getImageData(0, 0, w, h), d = img.data, T = 46, mask = new Uint8Array(w * h), stack = [];
    function dist(i) { return Math.abs(d[i] - bgc[0]) + Math.abs(d[i + 1] - bgc[1]) + Math.abs(d[i + 2] - bgc[2]); }
    function push(px, py) { if (px < 0 || py < 0 || px >= w || py >= h) return; var k = py * w + px; if (mask[k]) return; if (dist(k * 4) > T) return; mask[k] = 1; stack.push(k); }
    for (var i = 0; i < w; i++) { push(i, 0); push(i, h - 1); }
    for (i = 0; i < h; i++) { push(0, i); push(w - 1, i); }
    while (stack.length) { var k = stack.pop(), px = k % w, py = (k / w) | 0; push(px + 1, py); push(px - 1, py); push(px, py + 1); push(px, py - 1); }
    for (var y = 0; y < h; y++) for (var xx = 0; xx < w; xx++) {
      var j = y * w + xx;
      if (mask[j]) { d[j * 4 + 3] = 0; continue; }
      var near = (xx > 0 && mask[j - 1]) || (xx < w - 1 && mask[j + 1]) || (y > 0 && mask[j - w]) || (y < h - 1 && mask[j + w]);
      if (near) { var dd = dist(j * 4); d[j * 4 + 3] = Math.round(255 * clamp((dd - T * 0.4) / (T * 1.6), 0, 1)); }
    }
    x.putImageData(img, 0, 0);
    return out;
  }
  function trim(cv) {
    var w = cv.width, h = cv.height, d = cv.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data, x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return cv;
    var o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1;
    o.getContext('2d', { willReadFrequently: true }).drawImage(cv, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
    return o;
  }
  function makeLogo() {
    if (!S.logoRaw) return null;
    var c = S.logoRaw;
    if (S.removeBg) c = removeBackground(c);
    return trim(c);
  }

  /* ---------- цвета из картинок ---------- */
  function hexOf(r, g, b) { return '#' + [r, g, b].map(function (v) { v = Math.round(v); return (v < 16 ? '0' : '') + v.toString(16); }).join('').toUpperCase(); }
  function extractPalette(cvs) {
    var buckets = {};
    cvs.filter(Boolean).forEach(function (cv) {
      var k = Math.min(1, 90 / Math.max(cv.width, cv.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(cv.width * k)); c.height = Math.max(1, Math.round(cv.height * k));
      var x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0, c.width, c.height);
      var d = x.getImageData(0, 0, c.width, c.height).data;
      for (var i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 200) continue;
        var key = (d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4), b = buckets[key] || (buckets[key] = { n: 0, r: 0, g: 0, b: 0 });
        b.n++; b.r += d[i]; b.g += d[i + 1]; b.b += d[i + 2];
      }
    });
    var list = Object.keys(buckets).map(function (k) {
      var b = buckets[k], r = b.r / b.n, g = b.g / b.n, bl = b.b / b.n, mx = Math.max(r, g, bl), mn = Math.min(r, g, bl), sat = mx ? (mx - mn) / mx : 0, l = Poster.lum(hexOf(r, g, bl));
      var score = b.n * (0.25 + sat) * ((l > 0.9 || l < 0.03) ? 0.35 : 1);
      return { hex: hexOf(r, g, bl), n: b.n, sat: sat, score: score, rgb: [r, g, bl] };
    }).sort(function (a, b) { return b.score - a.score; });
    var picked = [];
    list.forEach(function (c) {
      if (picked.length >= 6) return;
      if (picked.every(function (p) { return Math.abs(p.rgb[0] - c.rgb[0]) + Math.abs(p.rgb[1] - c.rgb[1]) + Math.abs(p.rgb[2] - c.rgb[2]) > 90; })) picked.push(c);
    });
    return picked;
  }
  /* цвет текста карты по умолчанию: считает постер по тому, как логотип нарисован на фоне карты */
  function inkOf(c) { return Poster.cardInk({ logo: c.logo, logoTone: c.logoTone, bg: c.bg, accent: S.accent, name: S.name }); }
  var palette = [];
  /* заголовки по умолчанию: цвет из палитры с лучшим контрастом к фону, иначе белый или чёрный */
  function accentFor(bg) {
    var best = null, bc = 0;
    palette.concat([{ hex: '#FFFFFF' }, { hex: '#0F1115' }]).forEach(function (c) { var k = Poster.contrast(c.hex, bg); if (c.hex !== bg && k > bc) { bc = k; best = c.hex; } });
    return bc >= 4 ? best : (Poster.contrast('#FFFFFF', bg) >= Poster.contrast('#0F1115', bg) ? '#FFFFFF' : '#0F1115');
  }
  function refreshPalette(auto) {
    palette = extractPalette([S.logo, S.cover]);
    renderPalette();
    if (auto && palette.length && !S.colorsTouched) {
      var bg = palette.slice().sort(function (a, b) { return b.sat * b.n - a.sat * a.n; })[0].hex, acc = accentFor(bg);
      S.bg = bg; if (!S.accentManual) { S.accent = acc; S.accentWant = acc; }
    }
  }

  /* ---------- сегмент ---------- */
  var segs = {};
  function Seg(el, onPick) {
    var btns = $$('[role=radio]', el), thumb = $('.thumb', el), sx = new Spring(0, { response: 0.35 }), sw = new Spring(0, { response: 0.35 });
    var cur = null, drag = null;
    function paint() { thumb.style.transform = 'translateX(' + sx.v + 'px)'; thumb.style.width = sw.v + 'px'; }
    sx.cb = sw.cb = paint;
    function rectOf(b) { return [b.offsetLeft, b.offsetWidth]; }
    function pick(b, fromDrag) { if (!b || b.dataset.v === cur) return; onPick(b.dataset.v); }
    function mark(v, instant) {
      cur = v;
      btns.forEach(function (b) { var on = b.dataset.v === v; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1; });
      var b = btns.filter(function (x) { return x.dataset.v === v; })[0] || btns[0], r = rectOf(b);
      if (!el.offsetWidth) return;
      if (instant || drag) { if (!drag) { sx.set(r[0]); sw.set(r[1]); } return; }
      sx.to(r[0]); sw.to(r[1]);
    }
    function btnAt(x) { var best = null, bd = 1e9; btns.forEach(function (b) { var c = b.offsetLeft + b.offsetWidth / 2, d = Math.abs(c - x); if (d < bd) { bd = d; best = b; } }); return best; }
    el.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      var b = e.target.closest('[role=radio]'); if (!b) return;
      var rect = el.getBoundingClientRect();
      drag = { id: e.pointerId, w: sw.v || b.offsetWidth, hist: [] };
      drag.dx = (e.clientX - rect.left) - (sx.v + drag.w / 2);
      if (Math.abs(drag.dx) > drag.w / 2) drag.dx = 0;
      try { el.setPointerCapture(e.pointerId); } catch (er) {}
      pick(b);
    });
    el.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var rect = el.getBoundingClientRect(), x = e.clientX - rect.left - drag.w / 2 - drag.dx;
      var lo = btns[0].offsetLeft, hi = btns[btns.length - 1].offsetLeft + btns[btns.length - 1].offsetWidth - drag.w;
      x = x < lo ? lo - rubber(lo - x, 60) : x > hi ? hi + rubber(x - hi, 60) : x;
      drag.hist.push([performance.now(), x]); if (drag.hist.length > 5) drag.hist.shift();
      if (Math.abs(e.movementX) > 0 || drag.moved) { drag.moved = true; sx.set(x); }
      pick(btnAt(x + drag.w / 2), true);
    });
    function end(e) {
      if (!drag || e.pointerId !== drag.id) return;
      var h = drag.hist, v = 0;
      if (h.length > 1) { var a = h[0], b = h[h.length - 1]; v = (b[1] - a[1]) / Math.max(16, b[0] - a[0]) * 1000; }
      var moved = drag.moved; drag = null;
      var b2 = btns.filter(function (x) { return x.dataset.v === cur; })[0], r = rectOf(b2);
      sw.to(r[1]); sx.to(r[0], moved ? v : 0, { damping: moved && Math.abs(v) > 400 ? 0.8 : 1 });
    }
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('lostpointercapture', end);
    el.addEventListener('keydown', function (e) {
      var i = btns.findIndex(function (b) { return b.dataset.v === cur; }), n = -1;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1) % btns.length; else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i - 1 + btns.length) % btns.length; else return;
      e.preventDefault(); pick(btns[n]); btns[n].focus();
    });
    el.addEventListener('click', function (e) { var b = e.target.closest('[role=radio]'); if (b && e.detail === 0) pick(b); });
    if (window.ResizeObserver) new ResizeObserver(function () { if (!drag) mark(cur, true); }).observe(el);
    return { mark: mark };
  }

  /* ---------- тумблер ---------- */
  function Toggle(el, onFlip) {
    var kx = new Spring(0, { response: 0.3 }), knob = $('.knob', el), on = false;
    kx.cb = function (v) { knob.style.transform = 'translateX(' + v + 'px)'; };
    function mark(v, instant) { on = v; el.setAttribute('aria-checked', v); if (instant) kx.set(v ? 20 : 0); else kx.to(v ? 20 : 0); }
    el.addEventListener('pointerdown', function (e) { if (e.button) return; e.preventDefault(); el.focus({ preventScroll: true }); onFlip(!on); });
    el.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); onFlip(!on); } });
    return { mark: mark };
  }

  /* ---------- сворачивание полей: пружина по высоте, прерываемая ---------- */
  function Collapse(el, shown) {
    var inner = el.firstElementChild, h = new Spring(0, { response: 0.4 }), on = null;
    function full() { return inner.scrollHeight; }
    h.cb = function (v) { el.style.height = v + 'px'; el.style.opacity = String(clamp(v / Math.max(1, full()), 0, 1)); };
    h.end = function () { if (on) { el.style.height = ''; el.style.opacity = ''; } else el.classList.add('off'); };
    return {
      show: function (b, instant) {
        b = !!b; if (on === b) return;
        var first = on === null; on = b;
        if (b) el.classList.remove('off');
        if (instant || first) {
          h.set(b ? full() : 0); if (b) { el.style.height = ''; el.style.opacity = ''; } else { el.style.opacity = '0'; el.classList.add('off'); }
          return;
        }
        var cur = el.getBoundingClientRect().height; h.set(cur);
        h.to(b ? full() : 0);
      }
    };
  }
  /* две колонки: вес каждой пружинит, одна оставшаяся на всю ширину */
  function Split(row, a, b) {
    /* поля всегда в половину ряда; одно поле стоит слева. «Процент» переезжает пружиной, остальное растворяется на месте */
    var p = new Spring(0, { response: 0.35, eps: 0.001, epsV: 0.005 }), on = null, bShown = false;
    function paint() { var w = (row.clientWidth - 8) / 2; b.style.transform = 'translateX(' + (-(w + 8) * (1 - p.v)) + 'px)'; }
    p.cb = paint;
    if (window.ResizeObserver) new ResizeObserver(paint).observe(row);
    return { show: function (sa, sb, instant) {
      var key = (sa ? 1 : 0) + ',' + (sb ? 1 : 0); if (on === key) return; var first = on === null; on = key;
      a.classList.toggle('off', !sa); b.classList.toggle('off', !sb);
      if (sb) { var t = sa ? 1 : 0; if (instant || first || !bShown) p.set(t); else p.to(t); }
      bShown = sb;
    } };
  }

  /* ---------- применение изменений ---------- */
  var fadeNext = false;

  /* ---------- две карты: Wallet и Telegram ----------
     В S лежат поля активной карты (так работают все прежние обработчики). Поля второй карты лежат в S.other.
     Telegram по умолчанию повторяет Wallet: группа полей следует за Wallet, пока её не изменили на карте Telegram. */
  var CKS = ['logoRaw', 'logo', 'logoTone', 'removeBg', 'cover', 'coverPos', 'bg', 'text', 'colorsTouched', 'textTouched', 'textWant', 'bgAuto', 'textManual'];
  var GROUPS = { logo: ['logoRaw', 'logo', 'logoTone', 'removeBg'], cover: ['cover', 'coverPos'], bg: ['bg', 'bgAuto'], text: ['text', 'textWant', 'textTouched', 'textManual'] };
  var GNAMES = { logo: 'Логотип', cover: 'Баннер', bg: 'Фон', text: 'Текст на карте' };
  function bothCh() { return S.channel === 'both'; }
  function pickC(src) { var o = {}; CKS.forEach(function (k) { o[k] = src[k]; }); o._sl = src === S ? S._src.logoRaw : src._sl; o._sc = src === S ? S._src.cover : src._sc; return o; }
  function applyC(o) { CKS.forEach(function (k) { S[k] = o[k]; }); S._src.logoRaw = o._sl; S._src.cover = o._sc; if (!S._src.logoRaw) delete S._src.logoRaw; if (!S._src.cover) delete S._src.cover; }
  function gEq(a, b, g) { if (g === 'text' && !a.textManual && !b.textManual) return true; return GROUPS[g].every(function (k) { return a[k] === b[k] || (k === 'coverPos' && a[k] && b[k] && a[k].x === b[k].x && a[k].y === b[k].y && a[k].zoom === b[k].zoom); }); }
  function markFollow() {
    if (!bothCh() || S.cardView !== 'tg' || !S.other) return;
    Object.keys(GROUPS).forEach(function (g) { if (S.tgFollow[g] && !gEq(S, S.other, g)) S.tgFollow[g] = false; });
  }
  function cardsEff() {
    var act = pickC(S), oth = S.other;
    if (!bothCh() || !oth) return { w: act, t: act };
    if (S.cardView === 'wallet') { var t = Object.assign({}, act); Object.keys(GROUPS).forEach(function (g) { if (!S.tgFollow[g]) GROUPS[g].forEach(function (k) { t[k] = oth[k]; }); t._sl = S.tgFollow.logo ? act._sl : oth._sl; t._sc = S.tgFollow.cover ? act._sc : oth._sc; }); if (!t.textManual) t.text = inkOf(t); return { w: act, t: t }; }
    return { w: oth, t: act };
  }
  function switchView(to) {
    if (to === S.cardView) return;
    if (to === 'tg' && !bothCh()) return;
    markFollow();
    var c = cardsEff();
    if (to === 'tg') { S.other = c.w; applyC(c.t); }
    else { S.other = c.t; applyC(c.w); }
    S.cardView = to;
  }
  function followed(g) { if (S.cardView === 'tg') { markFollow(); } return !!S.tgFollow[g]; }
  /* состояние для рисования: Wallet = базовые поля, Telegram = переопределения */
  function RS() {
    if (!bothCh() || !S.other) return S;
    markFollow();
    var c = cardsEff(), st = Object.assign({}, S), d = {}, any = false;
    CKS.forEach(function (k) { st[k] = c.w[k]; });
    Object.keys(GROUPS).forEach(function (g) { if (!S.tgFollow[g]) { GROUPS[g].forEach(function (k) { d[k] = c.t[k]; }); any = true; } });
    if (!d.text && c.t.text !== c.w.text) { d.text = c.t.text; any = true; }
    if (any) st.tgCard = d;
    return st;
  }
  function viewKind() { return bothCh() ? S.cardView : (S.channel === 'tg' ? 'tg' : 'wallet'); }
  function pvName() { return step <= 1 ? 'card-' + (viewKind() === 'tg' ? 'tg' : 'wallet') : S.layout; }
  function pvId() { return pvName() + ':' + (step <= 1 ? 'light' : S.theme); }
  function serial() {
    var c = cardsEff(), o = {};
    Object.keys(S).forEach(function (k) { if (['logoRaw', 'logo', 'cover', 'icon', '_src', 'other', 'cardView'].indexOf(k) < 0) o[k] = S[k]; });
    CKS.forEach(function (k) { if (['logoRaw', 'logo', 'cover'].indexOf(k) < 0) o[k] = c.w[k]; });
    var src = Object.assign({}, S._src); delete src.logoRaw; delete src.cover; if (c.w._sl) src.logoRaw = c.w._sl; if (c.w._sc) src.cover = c.w._sc;
    o._src = S.demo ? {} : src;
    if (bothCh() && S.other) {
      var tv = {}; CKS.forEach(function (k) { if (['logoRaw', 'logo', 'cover'].indexOf(k) < 0) tv[k] = c.t[k]; }); tv._sl = c.t._sl; tv._sc = c.t._sc; o.tgv = tv;
    }
    return o;
  }
  function set(patch, o) {
    o = o || {};
    if ('cardView' in patch) { switchView(patch.cardView); delete patch.cardView; }
    if (patch.channel && patch.channel !== 'both' && S.cardView === 'tg') switchView('wallet');
    Object.keys(patch).forEach(function (k) { S[k] = patch[k]; });
    fitColors(patch);
    if (patch.layout != null || patch.theme != null || 'cardView' in patch) fadeNext = true;
    var changedLayout = ensureLayout(); if (changedLayout) fadeNext = true;
    if (patch.layout != null || changedLayout) zoomReset();
    syncUI(o.skip);
    if ('name' in patch || 'bg' in patch) { renderIconBox(); renderCoverBox(); }
    schedulePreview(); scheduleThumbs(); scheduleQr(); saveSoon();
    if (typeof pkRefresh === 'function' && pkOpen && PK.k !== 'bg') pkRefresh();
  }
  PT.set = function (p) { set(p); };
  PT.view = function () { return { pv: pvId(), cardView: S.cardView, channel: S.channel, step: step }; };

  /* ---------- форма ---------- */
  var F = {}, C = {}, step = 0;
  var els = {
    name: $('#inName'), rub: $('#inRub'), pct: $('#inPct'), sub: $('#inSub'), spend: $('#inSpend'), l1: $('#inLink1'), l2: $('#inLink2'),
    hex: { bg: $('#hexBg'), accent: $('#hexAccent'), text: $('#hexText') }
  };
  function setVal(el, v, skip) { if (el !== skip && document.activeElement !== el && el.value !== v) el.value = v; }
  function amountText() {
    var n = parseInt(S.rub, 10) || 300;
    var a = S.channel === 'both' ? Math.floor(n / 3) : n;
    return String(a).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  }
  function hexShow(v) { return v.toUpperCase().slice(1); }
  /* ссылки Telegram и Wallet живут отдельно; link1/link2 для постера и полей считаются из них */
  function deriveLinks() {
    if (S.channel === 'both') { S.link1 = S.linkWallet; S.link2 = S.linkTg; }
    else if (S.channel === 'tg') { S.link1 = S.linkTg; S.link2 = ''; }
    else { S.link1 = S.linkWallet; S.link2 = ''; }
  }
  function firstKey() { return S.channel === 'tg' ? 'linkTg' : 'linkWallet'; }
  /* желаемый цвет хранится отдельно от итогового: итоговый всегда читаемый на фоне, возврат фона возвращает исходный */
  /* заголовки крупные: порог 3.0, обычный текст 4.5 */
  function thr(k) { return k === 'accent' ? 3 : 4.5; }
  function fitColors(patch) {
    ['accent', 'text'].forEach(function (k) {
      var w = k + 'Want';
      if (patch && patch[k] != null) S[w] = patch[k]; else if (!S[w]) S[w] = S[k];
      var man = k === 'accent' ? S.accentManual : S.textManual;
      if (k === 'text' && !man) { S.text = inkOf(S); S[w] = S.text; return; }
      S[k] = (man ? S[w] : Poster.readable(S[w], S.bg, thr(k))).toUpperCase();
    });
  }
  function syncUI(skip) {
    fitColors(null); deriveLinks();
    setVal(els.name, S.name, skip); setVal(els.rub, S.rub, skip); setVal(els.pct, S.pct, skip); setVal(els.sub, S.sub, skip); setVal(els.spend, S.spend, skip);
    setVal(els.l1, S.link1, skip); setVal(els.l2, S.link2, skip);
    ['bg', 'accent', 'text'].forEach(function (k) {
      setVal(els.hex[k], hexShow(S[k]), skip);
      $('.csw[data-k=' + k + ']').style.background = S[k];
    });
    ['channel', 'mainQr', 'offer', 'kind', 'logoTone', 'cardView'].forEach(function (k) { if (segs[k]) segs[k].mark(S[k]); });
    C.view.show(S.channel === 'both'); markFollow(); Object.keys(rvs).forEach(function (g) { rvs[g].classList.toggle('on', S.cardView === 'tg' && S.channel === 'both' && !S.tgFollow[g]); });
    if (aus.text) { aus.text.classList.toggle('on', !!S.textManual); aus.accent.classList.toggle('on', !!S.accentManual); }
    $('#lblMain').textContent = S.layout === 'premium-card' ? 'Карта на постере' : 'Крупный QR';
    F.tgBg.mark(!!S.removeBg); F.tgChips.mark(!!S.chips);
    var both = S.channel === 'both', horiz = S.layout === 'uni-h', pct = S.offer !== 'rub', rub = S.offer !== 'pct';
    C.main.show(both && (S.layout === 'uni-v' || S.layout === 'uni-h' || S.layout === 'premium-card')); C.link2.show(both); C.kind.show(pct); C.spend.show(horiz && (S.kind === 'cashback' || S.offer === 'rub')); C.chips.show(rub);
    C.amt.show(rub, pct);
    $('#lblLink1').textContent = S.channel === 'tg' ? 'Ссылка Telegram' : 'Ссылка Wallet';
    els.l1.placeholder = S.channel === 'tg' ? 'https://t.me/' : 'https://';
    $('#lblPct').textContent = S.kind === 'discount' ? 'Скидка до' : 'Кэшбек до';
    var sego = $$('.seg[data-key=offer] [role=radio]'), v1 = (S.rub || '').trim(), v2 = (S.pct || '').trim();
    sego[0].textContent = v1 ? v1 + ' ₽' : 'Рубли'; sego[1].textContent = v2 ? v2 + '%' : 'Процент'; sego[2].textContent = (v1 && v2) ? v1 + ' ₽ + ' + v2 + '%' : 'Вместе';
    ['accent', 'text'].forEach(function (k) { var e = $('.ldm[data-k=' + k + ']'); e.style.background = k === 'accent' ? mainCardBg() : S.bg; e.style.color = S[k]; e.textContent = 'Аа'; });
    $('.ldm[data-k=bg]').style.background = S.bg;
    $('#chipsTxt').textContent = both ? 'Показать +' + amountText() + ' ₽ на шагах 2, 3 и 4' : 'Показать +' + amountText() + ' ₽ у последнего шага';
    $('#nextTxt').textContent = step === 4 ? 'Скачать PDF' : 'Дальше';
    if (step === 4) $('#btnNext').setAttribute('data-tip', 'Для печати: CMYK, вылеты 3 мм'); else $('#btnNext').removeAttribute('data-tip');
    $('#demoRow').hidden = !S.demo;
    paintWarn();
    stepsPaint();
    syncMedia();
    paintPalette();
    $$('.clr').forEach(function (c) { c.classList.toggle('active', c.dataset.k === lastClr && (document.activeElement === els.hex[lastClr] || palette.length > 0)); });
  }

  /* сегменты */
  $$('.seg').forEach(function (el) {
    var key = el.dataset.key;
    segs[key] = Seg(el, function (v) {
      var patch = {}; patch[key] = v;
      if (key === 'mainQr' && S.channel !== 'both') patch.channel = 'both';
      set(patch);
    });
  });
  C.view = Collapse($('#colView')); C.main = Collapse($('#colMain')); C.link2 = Collapse($('#colLink2')); C.kind = Collapse($('#colKind')); C.spend = Collapse($('#colSpend')); C.chips = Collapse($('#colChips')); 
  C.amt = Split($('#rowAmt'), $('#fRub'), $('#fPct'));
  /* «вернуть как в Wallet»: место под иконку занято всегда, меняется только видимость */
  var rvs = {};
  function revertGroup(g) {
    if (S.cardView !== 'tg' || !S.other) return;
    GROUPS[g].forEach(function (k) { S[k] = S.other[k]; });
    if (g === 'logo') S._src.logoRaw = S.other._sl;
    if (g === 'cover') S._src.cover = S.other._sc;
    S.tgFollow[g] = true; refreshPalette(false); set({}); syncMedia(); toast(GNAMES[g] + ' снова как в Wallet');
  }
  [['logo', '#dropLogo'], ['cover', '#rowCover'], ['bg', '.clr[data-k=bg]'], ['text', '.clr[data-k=text]']].forEach(function (a) {
    var host = $(a[1]); if (!host) return; if (a[0] === 'bg' || a[0] === 'text') host = host.parentNode;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'rv'; b.setAttribute('aria-label', 'Вернуть как в Wallet'); b.setAttribute('data-tip', 'Вернуть как в Wallet');
    b.appendChild(icon('M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3'));
    b.addEventListener('pointerdown', function (e) { if (e.button) return; revertGroup(a[0]); });
    b.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); revertGroup(a[0]); } });
    host.appendChild(b); rvs[a[0]] = b;
  });
  /* «вернуть автоматический цвет»: у текста карты и заголовков, место под иконку занято всегда, меняется только видимость */
  var aus = {};
  function revertAuto(k) {
    if (k === 'text') { S.textManual = false; S.textTouched = false; S.textWant = ''; }
    else { S.accentManual = false; S.accentWant = accentFor(S.bg); }
    set({});
  }
  ['text', 'accent'].forEach(function (k) {
    var host = $('.clr[data-k=' + k + ']'); if (!host) return;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'au'; b.setAttribute('aria-label', 'Вернуть автоматический цвет'); b.setAttribute('data-tip', 'Вернуть автоматический цвет');
    b.appendChild(icon('M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3'));
    b.addEventListener('pointerdown', function (e) { if (e.button) return; e.preventDefault(); revertAuto(k); });
    b.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); revertAuto(k); } });
    host.appendChild(b); aus[k] = b;
  });
  F.tgBg = Toggle($('#tgBg'), function (v) { S.removeBg = v; S.logo = makeLogo(); refreshPalette(false); set({}); renderLogoBox(); });
  F.tgChips = Toggle($('#tgChips'), function (v) { set({ chips: v }); });

  /* текстовые поля */
  function onInput(el, key, filter) {
    el.addEventListener('input', function () {
      var v = filter ? filter(el.value) : el.value;
      if (v !== el.value) el.value = v;
      el.classList.remove('warn');
      var p = {}; p[key] = v; set(p, { skip: el });
    });
  }
  var digits = function (v) { return v.replace(/\D/g, ''); };
  onInput(els.name, 'name', function (v) { if (S.demo) dropDemo(); return v; }); onInput(els.rub, 'rub', digits); onInput(els.pct, 'pct', digits); onInput(els.sub, 'sub'); onInput(els.spend, 'spend', digits);
  el1Input(); onInput(els.l2, 'linkTg');
  function el1Input() { els.l1.addEventListener('input', function () { els.l1.classList.remove('warn'); var p = {}; p[firstKey()] = els.l1.value; set(p, { skip: els.l1 }); }); }
  [els.l1, els.l2].forEach(function (el) {
    el.addEventListener('blur', function () { var k = el === els.l1 ? firstKey() : 'linkTg', v = Poster.normLink(el.value); if (v !== el.value) { el.value = v; var p = {}; p[k] = v; set(p); } });
  });

  /* пример: как только начали свой клиент, данные примера снимаются */
  function dropDemo() {
    var snap = snapshot();
    S.demo = false; S.logoRaw = null; S.logo = null; S.cover = null; S.icon = null; S.link1 = ''; S.link2 = ''; S.linkTg = ''; S.linkWallet = ''; S._src = {}; S.coverPos = { x: 0.5, y: 0.5, zoom: 1 };
    refreshPalette(false); syncMedia(); els.l1.value = '';
    toast('Данные примера удалены', { action: function () { restoreSnap(snap); }, label: 'Вернуть' });
  }
  function snapshot() { var s = {}; Object.keys(S).forEach(function (k) { s[k] = S[k]; }); s._src = Object.assign({}, S._src); s.coverPos = Object.assign({}, S.coverPos); return s; }
  function restoreSnap(s) { Object.keys(s).forEach(function (k) { S[k] = s[k]; }); els.name.value = S.name; els.l1.value = S.link1; els.l2.value = S.link2; refreshPalette(false); syncMedia(); set({}); }

  /* цвета */
  var lastClr = 'bg';
  function setColor(k, hex) {
    hex = hex.toUpperCase();
    var p = { colorsTouched: true }; p[k] = hex;
    if (k === 'text') { p.textTouched = true; p.textManual = true; }
    if (k === 'accent') { p.accentManual = true; }
    var bgc = k === 'bg' ? hex : S.bg;
    if (k !== 'bg' && Poster.contrast(hex, bgc) < 3) toast('Плохо читается на этом фоне');
    else if (k === 'bg' && ((S.textManual && Poster.contrast(S.text, hex) < 3) || (S.accentManual && Poster.contrast(S.accent, hex) < 3))) toast('Плохо читается на этом фоне');
    set(p);
  }
  function markClr() { $$('.clr').forEach(function (c) { c.classList.toggle('active', c.dataset.k === lastClr && (document.activeElement === els.hex[lastClr] || pkOpen === lastClr || palette.length > 0)); }); }
  var pkOpen = null;
  $$('.clr').forEach(function (row) {
    var k = row.dataset.k, hex = $('.hex', row), sw = $('.csw', row);
    row.addEventListener('pointerdown', function () { lastClr = k; markClr(); paintPalette(); });
    hex.addEventListener('focus', function () { lastClr = k; markClr(); paintPalette(); });
    hex.addEventListener('input', function () {
      var v = hex.value.trim(); if (v[0] !== '#') v = '#' + v;
      if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) { var c = Poster.parseHex(v); setColor(k, '#' + c.map(function (n) { return (n < 16 ? '0' : '') + n.toString(16); }).join('')); }
    });
    function finish() {
      var v = hex.value.trim(); if (v[0] !== '#') v = '#' + v; var c = Poster.parseHex(v);
      hex.value = hexShow(S[k]);
    }
    hex.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); finish(); hex.blur(); } });
    hex.addEventListener('blur', function () { finish(); markClr(); });
    sw.addEventListener('click', function () { lastClr = k; markClr(); paintPalette(); openPicker(k, row); });
  });
  $('#palHint').addEventListener('click', function () { pickFile(takeLogo); });
  var palBtns = [];
  function renderPalette() {
    var box = $('#pal'), has = palette.length > 0;
    box.textContent = ''; box.hidden = !has; $('#palLbl').hidden = !has; $('#palHint').hidden = has; palBtns = [];
    (palette.length ? palette.concat([{ hex: '#FFFFFF', extra: true }, { hex: '#0F1115', extra: true }]) : []).forEach(function (c) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'sw';
      var pick = function () { setColor(lastClr, b.dataset.hex); };
      b.addEventListener('pointerdown', pick);
      b.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } });
      b._c = c; box.appendChild(b); palBtns.push(b);
    });
    paintPalette();
  }
  /* для заголовков и текста образцы показывают уже читаемый вариант; дубли скрыты, место остаётся */
  function paintPalette() {
    var seen = [];
    palBtns.forEach(function (b) {
      var hx = (lastClr === 'bg' ? b._c.hex : Poster.readable(b._c.hex, S.bg, thr(lastClr))).toUpperCase(), lab = Poster.oklab(hx), dup = false;
      if (b._c.extra && (lastClr === 'bg' || Poster.contrast(b._c.hex, S.bg) < thr(lastClr))) dup = true;
      seen.forEach(function (o) { if (Math.hypot(o[0] - lab[0], o[1] - lab[1], o[2] - lab[2]) < 0.06) dup = true; });
      if (!dup) seen.push(lab);
      b.dataset.hex = hx; b.style.background = hx; b.setAttribute('aria-label', 'Цвет ' + hx); b.title = hx;
      b.style.visibility = dup ? 'hidden' : ''; b.tabIndex = dup ? -1 : 0;
    });
  }

  /* ---------- своя палитра: насыщенность × яркость, оттенок, HEX ---------- */
  var PK = { W: 268, H: 160, h: 0, s: 0, v: 1, k: null, mask: null, bgL: 0, anchor: null };
  var pkEl = $('#picker'), pkSv = $('#pkSv'), pkCv = $('canvas', pkSv), pkMark = $('.pk-mark', pkSv), pkHue = $('#pkHue'), pkHMark = $('.pk-mark', pkHue), pkHex = $('#pkHex');
  var LIN = []; for (var li = 0; li < 256; li++) { var cs = li / 255; LIN.push(cs <= 0.04045 ? cs / 12.92 : Math.pow((cs + 0.055) / 1.055, 2.4)); }
  function hsv2rgb(h, s, v) {
    var f = function (n) { var k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
    return [Math.round(f(5) * 255), Math.round(f(3) * 255), Math.round(f(1) * 255)];
  }
  function rgb2hsv(r, g, b) {
    r /= 255; g /= 255; b /= 255; var mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, h = 0;
    if (d) { if (mx === r) h = ((g - b) / d + 6) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; h *= 60; }
    return { h: h, s: mx ? d / mx : 0, v: mx };
  }
  function rgbHex(c) { return '#' + c.map(function (n) { return (n < 16 ? '0' : '') + n.toString(16); }).join('').toUpperCase(); }
  function lumRGB(c) { return 0.2126 * LIN[c[0]] + 0.7152 * LIN[c[1]] + 0.0722 * LIN[c[2]]; }
  function okRGB(c) { var l = lumRGB(c), a = Math.max(l, PK.bgL), b = Math.min(l, PK.bgL); return (a + 0.05) / (b + 0.05) >= thr(PK.k) + 0.05; }
  function pkRestricted() { return false; }
  function pkDraw() {
    var W = PK.W, H = PK.H, ctx = pkCv.getContext('2d'), img = ctx.createImageData(W, H), d = img.data, mask = new Uint8Array(W * H), rs = pkRestricted();
    var sf = getComputedStyle(pkEl).backgroundColor.match(/\d+/g) || [255, 255, 255];
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      var c = hsv2rgb(PK.h, x / (W - 1), 1 - y / (H - 1)), ok = !rs || okRGB(c), i = y * W + x; mask[i] = ok ? 1 : 0;
      var o = i * 4;
      if (ok) { d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; }
      else { d[o] = c[0] * 0.2 + sf[0] * 0.8; d[o + 1] = c[1] * 0.2 + sf[1] * 0.8; d[o + 2] = c[2] * 0.2 + sf[2] * 0.8; }
      d[o + 3] = 255;
    }
    if (rs) for (var y2 = 0; y2 < H - 1; y2++) for (var x2 = 0; x2 < W - 1; x2++) {
      var j = y2 * W + x2; if (mask[j] !== mask[j + 1] || mask[j] !== mask[j + W]) { var p = j * 4; d[p] = d[p] * 0.55 + 127 * 0.45; d[p + 1] = d[p + 1] * 0.55 + 127 * 0.45; d[p + 2] = d[p + 2] * 0.55 + 127 * 0.45; }
    }
    ctx.putImageData(img, 0, 0); PK.mask = mask;
  }
  /* ближайшая разрешённая точка поля */
  function pkNearest(px, py) {
    var W = PK.W, H = PK.H, m = PK.mask;
    px = Math.max(0, Math.min(W - 1, Math.round(px))); py = Math.max(0, Math.min(H - 1, Math.round(py)));
    if (!pkRestricted() || m[py * W + px]) return [px, py];
    var best = null, bd = 1e9;
    for (var y = 0; y < H; y += 2) for (var x = 0; x < W; x += 2) if (m[y * W + x]) { var dd = (x - px) * (x - px) + (y - py) * (y - py); if (dd < bd) { bd = dd; best = [x, y]; } }
    return best || [px, py];
  }
  function pkPlace(px, py, commit) {
    var pt = pkNearest(px, py); PK.s = pt[0] / (PK.W - 1); PK.v = 1 - pt[1] / (PK.H - 1);
    pkMark.style.left = pt[0] + 'px'; pkMark.style.top = pt[1] + 'px';
    var hx = rgbHex(hsv2rgb(PK.h, PK.s, PK.v)); pkMark.style.background = hx;
    pkSv.setAttribute('aria-valuetext', 'насыщенность ' + Math.round(PK.s * 100) + '%, яркость ' + Math.round(PK.v * 100) + '%');
    if (document.activeElement !== pkHex) pkHex.value = hx.slice(1);
    if (commit) setColor(PK.k, hx);
  }
  function pkHueUI() { pkHMark.style.left = (PK.h / 360 * 268) + 'px'; pkHMark.style.background = rgbHex(hsv2rgb(PK.h, 1, 1)); pkHue.setAttribute('aria-valuenow', Math.round(PK.h)); }
  function pkSetFromHex(hx, commit) {
    var c = Poster.parseHex(hx); if (!c) return false;
    var t = rgb2hsv(c[0], c[1], c[2]); if (t.s > 0.001 && t.v > 0.001) PK.h = t.h;
    pkDraw(); pkHueUI(); pkPlace(t.s * (PK.W - 1), (1 - t.v) * (PK.H - 1), commit); return true;
  }
  function pkDrag(el, fn) {
    var on = false;
    el.addEventListener('pointerdown', function (e) { if (e.button) return; on = true; try { el.setPointerCapture(e.pointerId); } catch (er) {} fn(e); e.preventDefault(); el.focus({ preventScroll: true }); });
    el.addEventListener('pointermove', function (e) { if (on) fn(e); });
    var end = function () { on = false; }; el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }
  pkDrag(pkSv, function (e) { var r = pkSv.getBoundingClientRect(); pkPlace(e.clientX - r.left, e.clientY - r.top, true); });
  pkDrag(pkHue, function (e) {
    var r = pkHue.getBoundingClientRect(); PK.h = Math.max(0, Math.min(359.99, (e.clientX - r.left) / r.width * 360));
    pkDraw(); pkHueUI(); pkPlace(PK.s * (PK.W - 1), (1 - PK.v) * (PK.H - 1), true);
  });
  pkSv.addEventListener('keydown', function (e) {
    var st = e.shiftKey ? 0.1 : 0.01, dx = 0, dy = 0;
    if (e.key === 'ArrowLeft') dx = -st; else if (e.key === 'ArrowRight') dx = st; else if (e.key === 'ArrowUp') dy = -st; else if (e.key === 'ArrowDown') dy = st; else return;
    e.preventDefault(); pkPlace((PK.s + dx) * (PK.W - 1), (1 - PK.v + dy) * (PK.H - 1), true);
  });
  pkHue.addEventListener('keydown', function (e) {
    var st = e.shiftKey ? 10 : 1, d = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -st : e.key === 'ArrowRight' || e.key === 'ArrowUp' ? st : 0; if (!d) return;
    e.preventDefault(); PK.h = (PK.h + d + 360) % 360; pkDraw(); pkHueUI(); pkPlace(PK.s * (PK.W - 1), (1 - PK.v) * (PK.H - 1), true);
  });
  function pkCommitHex() {
    var v = pkHex.value.trim(); if (v[0] !== '#') v = '#' + v;
    if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) { pkHex.value = S[PK.k].slice(1); return; }
    setColor(PK.k, v);
    if (PK.k !== 'bg' && Poster.contrast(v, S.bg) < 1.15) toast('Этот цвет сливается с фоном. Взят ближайший читаемый');
    pkSetFromHex(S[PK.k], false); pkHex.value = S[PK.k].slice(1);
  }
  pkHex.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); pkCommitHex(); } });
  pkHex.addEventListener('blur', pkCommitHex);
  function openPicker(k, row) {
    PK.k = k; PK.anchor = row; pkOpen = k;
    var bg = Poster.parseHex(S.bg) || [255, 255, 255]; PK.bgL = lumRGB(bg);
    pkEl.hidden = false; pkEl.classList.remove('in');
    var r = row.getBoundingClientRect(), w = 300, h = pkEl.offsetHeight, x = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)), y = r.bottom + 8;
    if (y + h > window.innerHeight - 8) y = Math.max(8, r.top - 8 - h);
    pkEl.style.left = x + 'px'; pkEl.style.top = y + 'px'; pkEl.style.transformOrigin = (r.left + 20 - x) + 'px ' + (y > r.top ? 0 : h) + 'px';
    pkSetFromHex(S[k], false); void pkEl.offsetWidth; pkEl.classList.add('in'); markClr();
    setTimeout(function () { pkSv.focus({ preventScroll: true }); }, 0);
  }
  function closePicker(refocus) {
    if (!pkOpen) return; var row = PK.anchor; pkOpen = null; pkEl.classList.remove('in');
    setTimeout(function () { if (!pkOpen) pkEl.hidden = true; }, 140); markClr();
    if (refocus && row) $('.csw', row).focus({ preventScroll: true });
  }
  document.addEventListener('pointerdown', function (e) { if (pkOpen && !e.target.closest('#picker') && !e.target.closest('.csw')) closePicker(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && pkOpen) { e.preventDefault(); closePicker(true); } }, true);
  window.addEventListener('resize', function () { closePicker(false); });
  /* фон поменяли под открытой палитрой: границы допустимого пересчитать */
  function pkRefresh() { if (!pkOpen) return; var bg = Poster.parseHex(S.bg) || [255, 255, 255]; PK.bgL = lumRGB(bg); if (document.activeElement !== pkHex) pkSetFromHex(S[PK.k], false); }

  /* ---------- загрузка файлов ---------- */
  var fileIn = $('#fileIn');
  function pickFile(cb) {
    fileIn.value = ''; fileIn.onchange = function () { if (fileIn.files && fileIn.files[0]) cb(fileIn.files[0]); };
    fileIn.click();
  }
  function Drop(el, cb, opts) {
    opts = opts || {};
    var open = function () { if (opts.canOpen && !opts.canOpen()) return; pickFile(cb); };
    el.addEventListener('click', function (e) { if (e.target.closest('.acts, .info')) return; if (el.dataset.moved) { delete el.dataset.moved; return; } open(); });
    el.addEventListener('keydown', function (e) { if (e.target.closest('.acts, .info')) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    ['dragenter', 'dragover'].forEach(function (t) { el.addEventListener(t, function (e) { e.preventDefault(); el.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (t) { el.addEventListener(t, function (e) { e.preventDefault(); el.classList.remove('over'); }); });
    el.addEventListener('drop', function (e) { var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; if (f) cb(f); });
  }
  function meanHex(cv) {
    var k = Math.min(1, 32 / Math.max(cv.width, cv.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(cv.width * k)); c.height = Math.max(1, Math.round(cv.height * k));
    var x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0, c.width, c.height); var d = x.getImageData(0, 0, c.width, c.height).data, r = 0, g = 0, b = 0, n = 0;
    for (var i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
    return n ? hexOf(r / n, g / n, b / n) : '#000000';
  }
  function previewBox(box, cv, isLogo) {
    var c = $('canvas', box), empty = $('.empty', box);
    if (!cv) { c.hidden = true; empty.style.display = ''; box.style.background = ''; return; }
    if (isLogo) { box.style.background = ''; var fc = getComputedStyle(box).backgroundColor.match(/\d+/g); if (fc) { var fh = hexOf(+fc[0], +fc[1], +fc[2]); box.style.background = Poster.contrast(meanHex(cv), fh) < 2 ? S.bg : ''; } }
    var dpr = Math.min(2, window.devicePixelRatio || 1), w = box.clientWidth, h = box.clientHeight;
    c.hidden = false; empty.style.display = 'none'; c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
    var x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height);
    var rp = 0, k = Math.min((c.width - rp - 8 * dpr) / cv.width, (c.height - 8 * dpr) / cv.height);
    x.imageSmoothingQuality = 'high'; x.drawImage(cv, (c.width - rp - cv.width * k) / 2, (c.height - cv.height * k) / 2, cv.width * k, cv.height * k);
  }
  function setActs(act, has) {
    $$('button', act).forEach(function (b) {
      if (b.dataset.act === 'remove') b.tabIndex = has ? 0 : -1;
      else { b.textContent = has ? 'Заменить' : 'Загрузить'; b.classList.toggle('up', !has); }
    });
    act.classList.toggle('none', !has);
  }
  function renderLogoBox() {
    previewBox($('.mth', $('#dropLogo')), S.logo, true); setActs($('#actLogo'), !!S.logo);
    $('#fTone').hidden = !(S.logo && Poster.logoMono(S.logo));
  }
  function renderIconBox() {
    var c = $('canvas', $('#dropIcon')), dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = 44 * dpr; c.height = 44 * dpr; var x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height);
    Poster.drawIcon(x, S, 0, 0, c.width, 10 / 44 * c.width);
    setActs($('#actIcon'), !!S.icon);
  }

  function undoSnap(label, snap) {
    toast(label, { action: function () { Object.keys(snap).forEach(function (k) { S[k] = snap[k]; }); syncMedia(); refreshPalette(false); set({}); }, label: 'Вернуть' });
  }
  function takeLogo(file) {
    return fileToCanvas(file, 1600).then(function (raw) {
      S.logoRaw = raw; S._src.logoRaw = dataOf(raw, 'image/png');
      var opaque = !hasAlpha(raw); S.removeBg = opaque && !!cornerBg(raw); S.logo = makeLogo();
      refreshPalette(true); set({}); syncMedia();
    }).catch(function () { toast('Не удалось открыть картинку. Попробуйте PNG, SVG или JPG'); });
  }
  function takeCover(file) {
    return fileToCanvas(file, 1600).then(function (cv) {
      S.cover = cv; S._src.cover = dataOf(cv, hasAlpha(cv) ? 'image/png' : 'image/jpeg'); S.coverPos = { x: 0.5, y: 0.5, zoom: 1 };
      refreshPalette(true); set({}); syncMedia(); coverView.reset();
    }).catch(function () { toast('Не удалось открыть баннер. Попробуйте PNG, SVG или JPG'); });
  }
  function squareIcon(cv) {
    var s = Math.min(cv.width, cv.height), o = document.createElement('canvas'); o.width = o.height = Math.min(512, s);
    var x = o.getContext('2d', { willReadFrequently: true }); x.fillStyle = S.bg; x.fillRect(0, 0, o.width, o.height);
    x.drawImage(cv, (cv.width - s) / 2, (cv.height - s) / 2, s, s, 0, 0, o.width, o.height); return o;
  }
  function takeIcon(file) {
    return fileToCanvas(file, 1024).then(function (cv) { cv = squareIcon(cv); S.icon = cv; S._src.icon = dataOf(cv, 'image/png'); set({}); syncMedia(); })
      .catch(function () { toast('Не удалось открыть картинку'); });
  }
  function onAct(b, fn) { b.addEventListener('pointerdown', function (e) { if (e.button) return; fn(); }); b.addEventListener('click', function (e) { if (e.detail === 0) fn(); }); }
  Drop($('#dropLogo'), takeLogo); Drop($('#dropIcon'), takeIcon); Drop($('#rowCover'), takeCover);
  $$('#actLogo [data-act]').forEach(function (b) {
    onAct(b, function () {
      if (b.dataset.act === 'replace') return pickFile(takeLogo);
      var snap = { logoRaw: S.logoRaw, logo: S.logo, removeBg: S.removeBg, _src: Object.assign({}, S._src) };
      S.logoRaw = null; S.logo = null; S.removeBg = false; delete S._src.logoRaw; refreshPalette(false); set({}); syncMedia(); undoSnap('Логотип убран', snap);
    });
  });
  $$('#actIcon [data-act]').forEach(function (b) {
    onAct(b, function () {
      if (b.dataset.act === 'replace') return pickFile(takeIcon);
      var snap = { icon: S.icon, _src: Object.assign({}, S._src) }; S.icon = null; delete S._src.icon; set({}); syncMedia(); undoSnap('Иконка убрана', snap);
    });
  });
  $$('#actCover [data-act]').forEach(function (b) {
    onAct(b, function () {
      if (b.dataset.act === 'replace') return pickFile(takeCover);
      var snap = { cover: S.cover, coverPos: S.coverPos, _src: Object.assign({}, S._src) };
      S.cover = null; delete S._src.cover; S.coverPos = { x: 0.5, y: 0.5, zoom: 1 }; refreshPalette(false); set({}); syncMedia(); undoSnap('Баннер убран', snap);
    });
  });

  /* ---------- баннер: сдвиг 1:1, резина по краям, пружина назад ---------- */
  var coverBox = $('#dropCover'), coverCanvas = $('canvas', coverBox), zoomIn = $('#inZoom');
  var coverView = (function () {
    var ox = new Spring(0, { response: 0.35 }), oy = new Spring(0, { response: 0.35 }), drag = null;
    function dims() {
      var w = coverBox.clientWidth, h = coverBox.clientHeight, sz = S.cover, k = Math.max(w / sz.width, h / sz.height) * Math.max(1, S.coverPos.zoom || 1);
      return { w: w, h: h, dw: sz.width * k, dh: sz.height * k, sx: w - sz.width * k, sy: h - sz.height * k };
    }
    function movable() { var d = dims(); return Math.abs(d.sx) >= 0.5 || Math.abs(d.sy) >= 0.5; }
    function paint() {
      if (!S.cover) return;
      coverBox.classList.toggle('movable', movable()); coverBox.style.background = S.bg;
      var d = dims(), dpr = Math.min(2, window.devicePixelRatio || 1);
      if (coverCanvas.width !== Math.round(d.w * dpr)) { coverCanvas.width = Math.round(d.w * dpr); coverCanvas.height = Math.round(d.h * dpr); }
      var x = coverCanvas.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, d.w, d.h); x.imageSmoothingQuality = 'high';
      x.drawImage(S.cover, ox.v, oy.v, d.dw, d.dh);
    }
    ox.cb = oy.cb = paint;
    function commit() {
      if (!S.cover) return;
      var d = dims();
      S.coverPos.x = Math.abs(d.sx) < 0.5 ? 0.5 : clamp(ox.v / d.sx, 0, 1);
      S.coverPos.y = Math.abs(d.sy) < 0.5 ? 0.5 : clamp(oy.v / d.sy, 0, 1);
      schedulePreview(); scheduleThumbs(); saveSoon();
    }
    function fromPos() { var d = dims(); ox.set(Math.abs(d.sx) < 0.5 ? 0 : d.sx * S.coverPos.x); oy.set(Math.abs(d.sy) < 0.5 ? 0 : d.sy * S.coverPos.y); }
    function bound(v, lo, hi, dim) { return v > hi ? hi + rubber(v - hi, dim) : v < lo ? lo - rubber(lo - v, dim) : v; }
    coverBox.addEventListener('pointerdown', function (e) {
      if (!S.cover || e.button || e.target.closest('.acts') || !movable()) return;
      try { coverBox.setPointerCapture(e.pointerId); } catch (er) {}
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, ox: ox.v, oy: oy.v, hist: [], moved: false };
      ox.set(ox.v); oy.set(oy.v); coverBox.classList.add('dragging');
    });
    coverBox.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y, d = dims();
      if (!drag.moved && Math.hypot(dx, dy) < 3) return;
      drag.moved = true;
      ox.set(bound(drag.ox + dx, Math.min(d.sx, 0), 0, d.w)); oy.set(bound(drag.oy + dy, Math.min(d.sy, 0), 0, d.h));
      drag.hist.push([performance.now(), ox.v, oy.v]); if (drag.hist.length > 6) drag.hist.shift();
      commit();
    });
    function end(e) {
      if (!drag || e.pointerId !== drag.id) return;
      var d = dims(), h = drag.hist, vx = 0, vy = 0;
      if (h.length > 1) { var a = h[0], b = h[h.length - 1], dt = Math.max(16, b[0] - a[0]); vx = (b[1] - a[1]) / dt * 1000; vy = (b[2] - a[2]) / dt * 1000; }
      if (drag.moved) coverBox.dataset.moved = '1';
      var fast = Math.hypot(vx, vy) > 500, o = { damping: fast ? 0.8 : 1 };
      ox.to(clamp(ox.v + vx * 0.08, Math.min(d.sx, 0), 0), vx, o); oy.to(clamp(oy.v + vy * 0.08, Math.min(d.sy, 0), 0), vy, o);
      var watch = function () { commit(); if (active.has(ox) || active.has(oy)) requestAnimationFrame(watch); };
      watch(); drag = null; coverBox.classList.remove('dragging');
    }
    coverBox.addEventListener('pointerup', end); coverBox.addEventListener('pointercancel', end);
    zoomIn.addEventListener('input', function () {
      if (!S.cover) return; S.coverPos.zoom = parseFloat(zoomIn.value);
      var d = dims(); ox.to(clamp(ox.v, Math.min(d.sx, 0), 0)); oy.to(clamp(oy.v, Math.min(d.sy, 0), 0));
      commit(); paint();
      var watch = function () { commit(); if (active.has(ox) || active.has(oy)) requestAnimationFrame(watch); }; watch();
    });
    return { reset: function () { zoomIn.value = S.coverPos.zoom || 1; fromPos(); paint(); }, paint: paint, fromPos: fromPos };
  })();
  function renderCoverBox() {
    previewBox($('.mth', $('#rowCover')), S.cover, true); setActs($('#actCover'), !!S.cover);
    var adj = $('#fCoverAdj'), can = !!S.cover && Math.abs((S.cover.width / S.cover.height) / (1125 / 432) - 1) > 0.01;
    adj.hidden = !can;
    if (can) coverView.reset(); else { coverBox.classList.remove('movable'); coverBox.style.background = ''; }
  }
  $('#moreClient').addEventListener('toggle', function () { if (S.cover && !$('#fCoverAdj').hidden) coverView.reset(); });
  function syncMedia() { renderLogoBox(); renderIconBox(); renderCoverBox(); }

  /* ---------- превью ---------- */
  var stage = $('#stage'), sheet = $('#sheet'), cv = $('#cv'), cvOld = $('#cvOld'), prevCss = null, rafP = 0;
  stage.appendChild(cvOld);
  cvOld.style.cssText = 'position:absolute;z-index:2;pointer-events:none;width:0;height:0';
  function schedulePreview() { if (!rafP) rafP = requestAnimationFrame(renderPreview); }
  function renderPreview() {
    rafP = 0;
    var sz = Poster.size(pvName()), W = sz[0], H = sz[1], pad = window.innerWidth >= 1100 ? 48 : 12;
    var SW = stage.clientWidth, SH = stage.clientHeight, aw = SW - pad * 2, ah = SH - pad - 80, isCard = step <= 1;
    var narrow = window.innerWidth < 1100;
    if (isCard) ah = narrow ? SH - 56 : SH; /* в узком виде снизу панель масштаба: телефон её не закрывает */
    if (aw < 10 || ah < 10) return;
    var dpr0 = window.devicePixelRatio || 1, k = Math.min(aw / W, ah / H), pw0 = Math.max(1, Math.floor(W * k * dpr0)), ph0 = Math.max(1, Math.round(pw0 * H / W)), cw = pw0 / dpr0, ch = ph0 / dpr0;
    var old = base, z0 = zNow(), pos0 = old ? dispPos() : null;
    var before = sheet.getBoundingClientRect(), sr = stage.getBoundingClientRect();
    if (fadeNext && cv.width > 0 && before.width > 0) {
      cvOld.width = cv.width; cvOld.height = cv.height; cvOld.getContext('2d').drawImage(cv, 0, 0);
      cvOld.style.left = (before.left - sr.left) + 'px'; cvOld.style.top = (before.top - sr.top) + 'px'; cvOld.style.width = before.width + 'px'; cvOld.style.height = before.height + 'px';
      cvOld.classList.add('show'); void cvOld.offsetWidth; cvOld.classList.remove('show');
    }
    fadeNext = false;
    base = { bx: Math.round((SW - cw) / 2), by: Math.round(isCard ? (ah - ch) / 2 : pad + (ah - ch) / 2), cw: cw, ch: ch, SW: SW, SH: SH };
    sheet.style.width = cw + 'px'; sheet.style.height = ch + 'px';
    var sshd = $('#sshadow'); sshd.style.width = cw + 'px'; sshd.style.height = ch + 'px';
    if (resetPend || !old || (zL.v <= 1e-4 && zL.t <= 1e-4)) { resetPend = false; zL.set(0); pu = 0; pv = 0; xS.set(base.bx); yS.set(base.by); }
    else if (old.cw !== cw || old.ch !== ch || old.SW !== SW || old.SH !== SH) {
      /* размер окна или вид поменялись: центр области остаётся на том же месте постера */
      var f = cw / old.cw;
      pu = ((old.SW / 2 - pos0.x) / z0) * f; pv = ((old.SH / 2 - pos0.y) / z0) * f; xS.set(SW / 2); yS.set(SH / 2); relaxSoon();
    }
    var dpr = dpr0, pw = pw0, ph = ph0;
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    var ctx = cv.getContext('2d'); ctx.clearRect(0, 0, pw, ph);
    var rec = [], inf = Poster.draw(ctx, pvId(), RS(), pw, { rec: rec, vis: true }); inkRec = rec; hlRects = inf && inf.rects; hlParts = inf && inf.parts; hlUpdate();
    paintStage();
    hiInvalidate();
    zview();
  }
  /* подложка: приглушённый тон клиента; край листа берём с маленького канваса и только когда поменялись цвета, вид или фото */
  var edgeKey = '', edgeHex = null, edgeCv = null;
  function paintStage(force) {
    try {
      var key = [stageBg(), S.accent, S.text, pvId(), step <= 1, S.cardView, S.mainQr, S.channel, S.offer, S.cover ? S.cover.width : 0, S.logo ? 1 : 0, S.name].join('|');
      if (force || key !== edgeKey || !edgeHex) {
        edgeKey = key; var sz = Poster.size(pvName()), w = 96, h = Math.round(w * sz[1] / sz[0]);
        if (!edgeCv) { edgeCv = document.createElement('canvas'); }
        edgeCv.width = w; edgeCv.height = h; var c2 = edgeCv.getContext('2d', { willReadFrequently: true });
        Poster.draw(c2, pvId(), RS(), w);
        var pts = [[w / 2, 1], [w / 2, h - 2], [1, h / 2], [w - 2, h / 2]], r = 0, g = 0, b = 0;
        pts.forEach(function (q) { var d = c2.getImageData(Math.round(q[0]), Math.round(q[1]), 1, 1).data; r += d[0]; g += d[1]; b += d[2]; });
        edgeHex = hexOf(r / 4, g / 4, b / 4);
      }
      var bgc = getComputedStyle(stage).getPropertyValue('--bg').trim();
      stage.style.backgroundColor = Poster.stageTone(stageBg(), Poster.lum(bgc) < 0.3, step <= 1 ? null : edgeHex);
    } catch (e) {}
  }
  if (window.matchMedia) { var mq = window.matchMedia('(prefers-color-scheme: dark)'); if (mq.addEventListener) mq.addEventListener('change', function () { paintStage(true); }); }
  if (window.ResizeObserver) new ResizeObserver(function () { schedulePreview(); }).observe(stage);

  /* ---------- зум и перетаскивание постера ----------
     Анимируется только масштаб (в логарифме) и якорь; положение листа каждый кадр считается из них,
     у краёв упор мягкий (rubber), потом пружина возвращает. Чёткий слой дорисовывается после паузы. */
  var zL = new Spring(0, { response: 0.3, eps: 0.0002, epsV: 0.001 }), xS = new Spring(0, { response: 0.35, eps: 0.05, epsV: 0.2 }), yS = new Spring(0, { response: 0.35, eps: 0.05, epsV: 0.2 });
  var base = null, pu = 0, pv = 0, resetPend = false, zTimer = 0, relaxT = 0, dragging = false, inkRec = null, LMAX = Math.log(4);
  var ZSTEPS = [1, 1.5, 2, 3, 4], zPct = $('#zPct'), sshadow = $('#sshadow'), hiL = [$('#hiA'), $('#hiB')], hiFront = 0, hiSn = [null, null], hiOk = false, hiGen = 0, hiFade = 0;
  function zNow() { return Math.exp(zL.v); }
  function bnds(z) {
    var b = base, sw = b.cw * z, sh = b.ch * z, o = {};
    function axis(s, c0, dim, vp, c) {
      var t = Math.max(0, Math.min(1, (s - c) / Math.max(1, vp - c)));
      if (s > vp) return [vp - s, 0];
      var cc = (1 - t) * (c0 + (c - s) / 2) + t * ((vp - s) / 2); return [cc, cc];
    }
    var ax = axis(sw, b.bx, 0, b.SW, b.cw), ay = axis(sh, b.by, 0, b.SH, b.ch);
    o.xl = ax[0]; o.xh = ax[1]; o.yl = ay[0]; o.yh = ay[1]; return o;
  }
  function soft(v, lo, hi, dim) { return v > hi ? hi + rubber(v - hi, dim) : v < lo ? lo - rubber(lo - v, dim) : v; }
  function dispPos() {
    if (!base) return { x: 0, y: 0, z: 1 };
    var z = zNow(), b = bnds(z);
    return { x: soft(xS.v - pu * z, b.xl, b.xh, base.SW), y: soft(yS.v - pv * z, b.yl, b.yh, base.SH), z: z };
  }
  function zview() {
    if (!base) return;
    var d = dispPos(), z = d.z;
    sheet.style.transform = 'translate3d(' + d.x + 'px,' + d.y + 'px,0) scale(' + z + ')';
    var sw = base.cw * z, sh = base.ch * z;
    sshadow.style.transform = 'translate3d(' + d.x + 'px,' + d.y + 'px,0)'; sshadow.style.width = sw + 'px'; sshadow.style.height = sh + 'px';
    sshadow.style.visibility = (step <= 1 || (d.x <= 0 && d.y <= 0 && d.x + sw >= base.SW && d.y + sh >= base.SH)) ? 'hidden' : '';
    zPct.textContent = Math.round(z * 100) + '%';
    stage.classList.toggle('zoomed', z > 1.002);
    hlPaint();
    if (z <= 1.002) { if (hiSn[0] || hiSn[1] || hiOk) hiKill(); }
    else hiL.forEach(function (c, i) { var sn = hiSn[i]; if (!sn) return; var s = z / sn.z; c.style.transform = 'translate3d(' + (d.x - sn.x * s) + 'px,' + (d.y - sn.y * s) + 'px,0) scale(' + s + ')'; });
    zkick();
  }
  /* метка места на постере: прямоугольники отдаёт рендер, слой живёт в сцене и в экспорт не попадает */
  var hlEl = $('#hl'), hlRects = null, hlParts = null, hlOn = false, hlHover = null, hlFocus = null, hlRaf = 0;
  var hlSp = [0, 1, 2, 3].map(function () { var sp = new Spring(0, { response: 0.3, eps: 0.02, epsV: 0.1 }); sp.cb = hlPaint; return sp; });
  function hlPaint() {
    if (!base || !hlEl || !hlSp) return;
    var d = dispPos(), sz = Poster.size(pvName()), k = d.z * base.cw / sz[0], g = 6;
    hlEl.style.width = (hlSp[2].v * k + 2 * g) + 'px'; hlEl.style.height = (hlSp[3].v * k + 2 * g) + 'px';
    hlEl.style.transform = 'translate3d(' + (d.x + hlSp[0].v * k - g) + 'px,' + (d.y + hlSp[1].v * k - g) + 'px,0)';
  }
  function hlRectFor(key) {
    if (!key || !hlRects) return null;
    return hlRects[key] || (key === 'plate' && S.offer === 'pct' ? hlRects.headline : null) || null;
  }
  function hlUpdate() {
    var r = hlRectFor(hlHover || hlFocus);
    if (!r) { hlEl.classList.remove('on'); hlOn = false; return; }
    if (!hlOn) { hlSp.forEach(function (sp, i) { sp.set(r[i]); }); hlOn = true; hlEl.classList.add('on'); }
    else hlSp.forEach(function (sp, i) { sp.to(r[i]); });
  }
  function hlLater() { if (!hlRaf) hlRaf = requestAnimationFrame(function () { hlRaf = 0; hlUpdate(); }); }
  [
    [els.name.closest('.field'), 'logo'], [$('#dropLogo'), 'logo'], [$('#dropIcon'), 'icon'], [$('#rowCover'), 'cover'],
    [$('#fRub'), 'headline'], [$('#fPct'), 'plate'], [els.sub.closest('.field'), 'sub'], [$('#colSpend'), 'spend'],
    [$('#fLink1'), 'qr1'], [$('#fLink2'), 'qr2'], [$('.clr[data-k=accent]'), 'headline'], [$('.clr[data-k=text]'), 'text']
  ].forEach(function (p) {
    var el = p[0], key = p[1];
    el.addEventListener('pointerenter', function (e) { if (e.pointerType === 'touch') return; hlHover = key; hlLater(); });
    el.addEventListener('pointerleave', function () { if (hlHover === key) hlHover = null; hlLater(); });
    el.addEventListener('focusin', function () { hlFocus = key; hlLater(); });
    el.addEventListener('focusout', function () { if (hlFocus === key) hlFocus = null; hlLater(); });
  });
  /* части постера для локального модуля комментариев: window.prParts, всё в экранных координатах с учётом зума и сдвига */
  var PR_LAB = { logo: 'Логотип', headline: 'Заголовок', plate: 'Плашка с процентом', sub: 'На что действует', qr1: 'QR-код', qr2: 'Второй QR-код', text: 'Шаги', cover: 'Баннер', icon: 'Иконка в QR', spend: 'Приписка про баллы', hint: 'Подсказка про сканирование', card: 'Карта лояльности' };
  var PR_VIEW = { 'uni-v': 'Универсальный вертикальный', 'uni-h': 'Универсальный горизонтальный', retail: 'Ритейл', horeca: 'HoReCa', service: 'Сфера услуг', premium: 'Премиум', 'premium-card': 'Премиум с картой' };
  function prCands() {
    var out = [];
    if (hlRects) Object.keys(PR_LAB).forEach(function (k) { if (hlRects[k]) out.push({ key: k, label: PR_LAB[k], rect: hlRects[k] }); });
    (hlParts || []).forEach(function (p) { out.push(p); });
    return out;
  }
  function prGeom() { var r = cv.getBoundingClientRect(), sz = Poster.size(pvName()); return { r: r, w: sz[0], h: sz[1], kx: r.width / sz[0], ky: r.height / sz[1] }; }
  function prBox(g, q) { var l = g.r.left + q[0] * g.kx, t = g.r.top + q[1] * g.ky, w = q[2] * g.kx, h = q[3] * g.ky; return { left: l, top: t, width: w, height: h, right: l + w, bottom: t + h }; }
  window.prParts = {
    '#cv': {
      at: function (cx, cy) {
        var g = prGeom(); if (!g.r.width || !g.r.height) return null;
        var u = (cx - g.r.left) / g.kx, v = (cy - g.r.top) / g.ky; if (u < 0 || v < 0 || u > g.w || v > g.h) return null;
        var best = null, ba = 1e18;
        prCands().forEach(function (c) { var q = c.rect, a = q[2] * q[3]; if (u >= q[0] && u <= q[0] + q[2] && v >= q[1] && v <= q[1] + q[3] && a < ba) { best = c; ba = a; } });
        if (!best) best = { key: 'bg', label: 'Фон постера', rect: [0, 0, g.w, g.h] };
        return { key: best.key, label: best.label, box: prBox(g, best.rect) };
      },
      box: function (key) {
        var g = prGeom(); if (!g.r.width) return null;
        if (key === 'bg') return prBox(g, [0, 0, g.w, g.h]);
        var f = null; prCands().forEach(function (c) { if (!f && c.key === key) f = c; });
        return f ? prBox(g, f.rect) : null;
      },
      tag: function () { var th = Poster.themes(S.layout).indexOf(S.theme) >= 0 ? S.theme : 'light'; return { id: (step <= 1 ? pvName() : S.layout) + ':' + th, label: (PR_VIEW[S.layout] || S.layout) + ', ' + (th === 'dark' ? 'тёмная' : th === 'color' ? 'цветная' : 'светлая') + (S.name ? ', клиент ' + S.name : '') + ', ' + (S.channel === 'both' ? 'обе ссылки' : S.channel === 'tg' ? 'Telegram' : 'Wallet') }; },
      frac: function (r) {
        var g = prGeom(), x0 = Math.max(r.left, g.r.left), y0 = Math.max(r.top, g.r.top), x1 = Math.min(r.right, g.r.right), y1 = Math.min(r.bottom, g.r.bottom);
        if (!(x1 - x0 >= 1 && y1 - y0 >= 1)) return null;
        function f(v) { return Math.round(v * 10000) / 10000; }
        return [f((x0 - g.r.left) / g.r.width), f((y0 - g.r.top) / g.r.height), f((x1 - x0) / g.r.width), f((y1 - y0) / g.r.height)];
      },
      unfrac: function (fr) { var g = prGeom(); return prBox(g, [fr[0] * g.w, fr[1] * g.h, fr[2] * g.w, fr[3] * g.h]); }
    }
  };
  zL.cb = xS.cb = yS.cb = zview;
  function zkick() { clearTimeout(zTimer); zTimer = setTimeout(zsettle, 120); }
  function zsettle() {
    if (dragging || active.has(zL) || active.has(xS) || active.has(yS)) return zkick();
    hiRender();
  }
  /* чёткий слой: только видимая часть области, рисуется в закадровый канвас и проявляется за 120 мс */
  var hiOff = null;
  /* оба слоя гаснут сразу, снимки и отложенное гашение сбрасываются */
  function hiKill() {
    hiOk = false; hiGen++; clearTimeout(hiFade);
    hiL.forEach(function (c, i) { c.classList.add('snap'); c.style.opacity = '0'; hiSn[i] = null; });
  }
  function hiInvalidate() {
    hiKill();
    if (zNow() > 1.002) zkick();
  }
  function hiRender() {
    if (!base || !inkRec) return;
    var z = zNow();
    if (z <= 1.002) { hiKill(); return; }
    var t0 = performance.now(), d = dispPos(), b = bnds(z);
    if (Math.abs(d.x - (xS.v - pu * z)) > 0.5 || Math.abs(d.y - (yS.v - pv * z)) > 0.5) { relaxSoon(); return; }
    var cur = hiSn[hiFront];
    if (hiOk && cur && Math.abs(cur.x - d.x) < 0.5 && Math.abs(cur.y - d.y) < 0.5 && Math.abs(cur.z - z) < 1e-3) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1), W = Math.round(base.SW * dpr), H = Math.round(base.SH * dpr);
    if (!hiOff) hiOff = document.createElement('canvas');
    if (hiOff.width !== W || hiOff.height !== H) { hiOff.width = W; hiOff.height = H; } else hiOff.getContext('2d').clearRect(0, 0, W, H);
    var px = Math.min(base.cw * z * dpr, 8000);
    Poster.draw(hiOff.getContext('2d'), pvId(), RS(), px, { dx: d.x * dpr, dy: d.y * dpr, play: { a: inkRec, i: 0 } });
    var nb = 1 - hiFront, back = hiL[nb], front = hiL[hiFront];
    if (back.width !== W || back.height !== H) { back.width = W; back.height = H; }
    back.style.width = base.SW + 'px'; back.style.height = base.SH + 'px';
    var bc = back.getContext('2d'); bc.clearRect(0, 0, W, H); bc.drawImage(hiOff, 0, 0);
    hiSn[nb] = { x: d.x, y: d.y, z: z }; hiOk = true;
    back.classList.add('snap'); back.style.transform = ''; back.style.opacity = '0'; void back.offsetWidth; back.classList.remove('snap');
    back.style.zIndex = '2'; front.style.zIndex = '1'; front.classList.remove('snap'); back.style.opacity = '1';
    /* старый слой гаснет, когда новый уже проявился; новый рендер раньше отменяет это гашение */
    clearTimeout(hiFade); var gen = ++hiGen, fi = 1 - nb;
    hiFade = setTimeout(function () {
      if (gen !== hiGen) return;
      front.style.opacity = '0';
      hiFade = setTimeout(function () { if (gen === hiGen) { front.classList.add('snap'); hiSn[fi] = null; } }, 140);
    }, 150);
    hiFront = nb; window.__hiMs = Math.round(performance.now() - t0); zview();
  }
  function zoomReset() { if (!zL) return; resetPend = true; anchorT = 0; if (base) { zL.set(0); pu = 0; pv = 0; xS.set(base.bx); yS.set(base.by); hiInvalidate(); } }
  /* якорь: точка листа (pu, pv) стоит в точке области (cx, cy), положение не меняется */
  var anchorT = 0, anchorX = 0, anchorY = 0;
  function reanchor(cx, cy) {
    var now = performance.now();
    if (anchorT && now - anchorT < 300 && Math.abs(cx - anchorX) < 3 && Math.abs(cy - anchorY) < 3) { anchorT = now; xS.set(cx); yS.set(cy); return; }
    anchorT = now; anchorX = cx; anchorY = cy;
    var d = dispPos(); pu = (cx - d.x) / d.z; pv = (cy - d.y) / d.z; xS.set(cx); yS.set(cy);
  }
  function relax() {
    if (!base) return; var z = zNow(), zt = Math.max(1, Math.min(4, z)), b = bnds(zt), rx = xS.v - pu * zt, ry = yS.v - pv * zt, tx = clamp(rx, b.xl, b.xh), ty = clamp(ry, b.yl, b.yh), o = { response: 0.3 };
    if (Math.abs(zt - z) > 1e-4) zL.to(Math.log(zt), 0, o);
    if (Math.abs(tx - rx) > 0.05 || Math.abs(z - zt) > 1e-4) xS.to(tx + pu * zt, 0, o);
    if (Math.abs(ty - ry) > 0.05 || Math.abs(z - zt) > 1e-4) yS.to(ty + pv * zt, 0, o);
  }
  function relaxSoon() { clearTimeout(relaxT); relaxT = setTimeout(relax, 80); }
  zL.end = function () { relax(); };
  /* к масштабу zt вокруг точки (cx, cy); animate: пружиной */
  function zoomTo(zt, cx, cy, animate) {
    if (!base) return;
    zt = clamp(zt, 1, 4); if (zt < 1.002) zt = 1;
    reanchor(cx, cy);
    var b = bnds(zt), nx = clamp(cx - pu * zt, b.xl, b.xh), ny = clamp(cy - pv * zt, b.yl, b.yh);
    if (animate) { var o = { response: 0.32 }; zL.to(Math.log(zt), 0, o); xS.to(nx + pu * zt, 0, o); yS.to(ny + pv * zt, 0, o); }
    else { zL.set(Math.log(zt)); xS.set(nx + pu * zt); yS.set(ny + pv * zt); }
  }
  function zFit() { if (base) zoomTo(1, base.SW / 2, base.SH / 2 - 16, true); }
  function zStep(dir) {
    if (!base) return; var t = Math.exp(zL.t), n;
    if (dir > 0) { n = 4; for (var i = 0; i < ZSTEPS.length; i++) if (ZSTEPS[i] > t + 0.01) { n = ZSTEPS[i]; break; } }
    else { n = 1; for (var j = ZSTEPS.length - 1; j >= 0; j--) if (ZSTEPS[j] < t - 0.01) { n = ZSTEPS[j]; break; } }
    if ((dir > 0 && t >= 3.99) || (dir < 0 && t <= 1.01)) { /* упор: мягкий отклик и возврат */
      var L0 = dir > 0 ? LMAX : 0; reanchor(base.SW / 2, base.SH / 2 - 16); zL.to(L0 + (dir > 0 ? 0.04 : -0.04), 0, { response: 0.16 }); relaxSoon(); return;
    }
    zoomTo(n, base.SW / 2, base.SH / 2 - 16, true);
  }
  function btnZ(id, fn) { var b = $(id); b.addEventListener('pointerdown', function (e) { if (e.button) return; fn(); }); b.addEventListener('click', function (e) { if (e.detail === 0) fn(); }); }
  btnZ('#zIn', function () { zStep(1); }); btnZ('#zOut', function () { zStep(-1); }); btnZ('#zPct', zFit);
  $('#zPdf').addEventListener('click', function () { doExport('pdf', this); });
  $('#zPng').addEventListener('click', function () { doExport('png', this); });
  function stagePt(e) { var r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  /* колесо: мышь (шаг ×1.2 пружиной от целевого) или трекпад (1:1, коэффициент 0.01) */
  stage.addEventListener('wheel', function (e) {
    if (!base || e.target.closest('.zbar')) return;
    var p = stagePt(e);
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      var mouse = e.deltaMode === 1 || Math.abs(e.deltaY) >= 50;
      if (mouse) {
        var dir = e.deltaY < 0 ? 1 : -1, Lt = clamp(zL.t + dir * Math.log(1.2), -0.05, LMAX + 0.05);
        reanchor(p.x, p.y); zL.to(Lt, 0, { response: 0.22 }); relaxSoon();
      } else {
        var dy = clamp(e.deltaY, -50, 50), Ln = zL.v - dy * 0.01;
        if (Ln > LMAX) Ln = LMAX + rubber(Ln - LMAX, 0.6) ; else if (Ln < 0) Ln = -rubber(-Ln, 0.6);
        reanchor(p.x, p.y); zL.set(Ln); relaxSoon();
      }
    } else if (zNow() > 1.002) {
      e.preventDefault();
      var m = e.deltaMode === 1 ? 16 : 1, z = zNow(), b = bnds(z), rx = xS.v - pu * z, ry = yS.v - pv * z;
      var fx = ((rx > b.xh && e.deltaX < 0) || (rx < b.xl && e.deltaX > 0)) ? 0.3 : 1, fy = ((ry > b.yh && e.deltaY < 0) || (ry < b.yl && e.deltaY > 0)) ? 0.3 : 1;
      xS.set(xS.v - e.deltaX * m * fx); yS.set(yS.v - e.deltaY * m * fy); relaxSoon();
    }
  }, { passive: false });
  var ptrs = new Map(), gest = null, press = null;
  function zbound(v, lo, hi, dim) { return v > hi ? hi + rubber(v - hi, dim) : v < lo ? lo - rubber(lo - v, dim) : v; }
  function startPan(id, x, y) { anchorT = 0; gest = { mode: 'pan', id: id, sx: x, sy: y, ox: xS.v, oy: yS.v, hist: [] }; xS.set(xS.v); yS.set(yS.v); dragging = true; stage.classList.add('dragging'); }
  function startPinch() {
    var q = Array.from(ptrs.values()), mx = (q[0].x + q[1].x) / 2, my = (q[0].y + q[1].y) / 2; press = null;
    anchorT = 0; reanchor(mx, my); dragging = true; stage.classList.remove('dragging');
    gest = { mode: 'pinch', d0: Math.max(1, Math.hypot(q[0].x - q[1].x, q[0].y - q[1].y)), L0: zL.v, mx0: mx, my0: my, ax0: xS.v, ay0: yS.v };
  }
  stage.addEventListener('pointerdown', function (e) {
    if (!base || e.target.closest('.zbar') || (e.pointerType === 'mouse' && e.button)) return;
    var p = stagePt(e); ptrs.set(e.pointerId, p);
    try { stage.setPointerCapture(e.pointerId); } catch (er) {}
    if (ptrs.size === 2) { startPinch(); return; }
    if (ptrs.size === 1) { press = { x: p.x, y: p.y, t: performance.now(), moved: false }; if (zNow() > 1.002) startPan(e.pointerId, p.x, p.y); }
  });
  stage.addEventListener('pointermove', function (e) {
    var q = ptrs.get(e.pointerId); if (!q) return;
    var p = stagePt(e); q.x = p.x; q.y = p.y;
    if (press && !press.moved && Math.hypot(p.x - press.x, p.y - press.y) > 4) press.moved = true;
    if (!gest) return;
    if (gest.mode === 'pan' && e.pointerId === gest.id) {
      xS.set(gest.ox + p.x - gest.sx); yS.set(gest.oy + p.y - gest.sy);
      gest.hist.push([performance.now(), xS.v, yS.v]); if (gest.hist.length > 6) gest.hist.shift();
    } else if (gest.mode === 'pinch' && ptrs.size >= 2) {
      var a = Array.from(ptrs.values()), mx = (a[0].x + a[1].x) / 2, my = (a[0].y + a[1].y) / 2;
      var L = gest.L0 + Math.log(Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) / gest.d0);
      if (L > LMAX) L = LMAX + rubber(L - LMAX, 0.6); else if (L < 0) L = -rubber(-L, 0.6);
      zL.set(L); xS.set(gest.ax0 + (mx - gest.mx0)); yS.set(gest.ay0 + (my - gest.my0));
    }
  });
  function ptrEnd(e) {
    if (!ptrs.has(e.pointerId)) return;
    var wasPress = press; ptrs.delete(e.pointerId);
    if (gest && gest.mode === 'pan' && e.pointerId === gest.id) {
      var h = gest.hist, vx = 0, vy = 0, z = zNow(), b = bnds(z);
      if (h.length > 1) { var s0 = h[0], s1 = h[h.length - 1], dt = Math.max(16, s1[0] - s0[0]); vx = (s1[1] - s0[1]) / dt * 1000; vy = (s1[2] - s0[2]) / dt * 1000; }
      gest = null; dragging = false; stage.classList.remove('dragging');
      if (wasPress && !wasPress.moved && e.type === 'pointerup') { press = null; zFit(); return; }
      var rx = clamp(xS.v - pu * z + vx * 0.08, b.xl, b.xh), ry = clamp(yS.v - pv * z + vy * 0.08, b.yl, b.yh), o = { damping: Math.hypot(vx, vy) > 500 ? 0.8 : 1 };
      xS.to(rx + pu * z, vx, o); yS.to(ry + pv * z, vy, o);
    } else if (gest && gest.mode === 'pinch') {
      gest = null; dragging = false; relax();
      var rest = Array.from(ptrs.entries());
      if (rest.length === 1 && zNow() > 1.002) startPan(rest[0][0], rest[0][1].x, rest[0][1].y);
    } else if (wasPress && !wasPress.moved && ptrs.size === 0 && e.type === 'pointerup' && !gest) {
      var p = stagePt(e), d = dispPos(), inside = p.x >= d.x && p.x <= d.x + base.cw * d.z && p.y >= d.y && p.y <= d.y + base.ch * d.z;
      if (inside && zNow() <= 1.002) zoomTo(2, p.x, p.y, true);
    }
    if (ptrs.size === 0) press = null;
  }
  stage.addEventListener('pointerup', ptrEnd); stage.addEventListener('pointercancel', ptrEnd);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { if (!document.querySelector('.scrim') && zL.t > 0.0005) zFit(); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var t = e.target; if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return;
    if (e.key === '+' || e.key === '=') { e.preventDefault(); zStep(1); }
    else if (e.key === '-' || e.key === '_') { e.preventDefault(); zStep(-1); }
    else if (e.key === '0') { e.preventDefault(); zFit(); }
  });

  /* ---------- подсказки «i» у картинок ---------- */
  var tipEl = $('#tip'), tipFor = null;
  function tipShow(btn) {
    tipFor = btn; tipEl.textContent = btn.dataset.tip; btn.setAttribute('aria-describedby', 'tip'); btn.setAttribute('aria-expanded', 'true');
    tipEl.style.left = '0px'; tipEl.style.top = '0px';
    var r = btn.getBoundingClientRect(), w = tipEl.offsetWidth, h = tipEl.offsetHeight, cx = r.left + r.width / 2;
    var x = clamp(cx - w / 2, 8, window.innerWidth - w - 8), above = r.top - h >= 8, y = above ? r.top - h : r.bottom;
    tipEl.style.left = x + 'px'; tipEl.style.top = y + 'px'; tipEl.style.transformOrigin = (cx - x) + 'px ' + (above ? h : 0) + 'px';
    tipEl.classList.add('in');
  }
  function tipHide() { if (!tipFor) return; tipEl.classList.remove('in'); tipFor.removeAttribute('aria-describedby'); tipFor.setAttribute('aria-expanded', 'false'); tipFor = null; }
  $$('.info').forEach(function (b) {
    var type = 'mouse';
    b.setAttribute('aria-expanded', 'false');
    b.addEventListener('pointerdown', function (e) { type = e.pointerType || 'mouse'; });
    b.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') tipShow(b); });
    b.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse' && tipFor === b) tipHide(); });
    b.addEventListener('focus', function () { if (b.matches(':focus-visible')) tipShow(b); });
    b.addEventListener('blur', function () { if (tipFor === b) tipHide(); });
    b.addEventListener('click', function (e) { e.stopPropagation(); if (type === 'mouse' && e.detail !== 0) tipShow(b); else if (tipFor === b) tipHide(); else tipShow(b); });
  });
  /* подсказки у кнопок скачивания и возврата цвета: по наведению мыши и фокусу с клавиатуры, клик работает как обычно */
  ['#zPdf', '#zPng', '#btnPng', '#btnNext', '.au'].forEach(function (sel) {
    $$(sel).forEach(function (b) {
      var can = function () { return !!b.dataset.tip; };
      b.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse' && can()) tipShow(b); });
      b.addEventListener('pointerleave', function () { if (tipFor === b) tipHide(); });
      b.addEventListener('focus', function () { if (b.matches(':focus-visible') && can()) tipShow(b); });
      b.addEventListener('blur', function () { if (tipFor === b) tipHide(); });
    });
  });
  document.addEventListener('pointerdown', function (e) { if (tipFor && !e.target.closest('.info')) tipHide(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') tipHide(); });
  window.addEventListener('scroll', tipHide, true); window.addEventListener('resize', tipHide);
  if (window.ResizeObserver) new ResizeObserver(function () { schedulePreview(); }).observe(stage);

  /* ---------- миниатюры ---------- */
  var rail = $('#rail'), thumbKey = '', thumbTok = 0;
  /* порядок тем премиума с картой: первым подходящая карте (светлой «Цветной», тёмной «Тёмный»); фиксируется при входе на шаг «Постер» */
  var premOrder = ['color', 'light', 'dark'];
  function mainCardBg() {
    var st = RS(), bg = st.bg;
    if (st.layout === 'premium') return bg; /* премиум всегда рисует карту Wallet */
    if (st.channel === 'both' && st.mainQr === 'tg' && st.tgCard && st.tgCard.bg) bg = st.tgCard.bg;
    if (st.channel === 'tg' && st.tgCard && st.tgCard.bg) bg = st.tgCard.bg;
    return bg;
  }
  /* фон карты, от которой считается подложка: на шагах 1–2 карта в превью, дальше карта, которая реально на постере */
  function stageBg() { return step <= 1 ? S.bg : mainCardBg(); }
  function fixPremOrder() {
    var L = Poster.oklab(mainCardBg())[0], first = L > 0.8 ? 'color' : L < 0.3 ? 'dark' : 'light';
    premOrder = [first].concat(['color', 'light', 'dark'].filter(function (t) { return t !== first; }));
  }
  function buildRail() {
    var av = Poster.available(S), key = av.join(',') + '|' + premOrder.join(',');
    if (key === thumbKey) return false;
    thumbKey = key; rail.textContent = '';
    av.forEach(function (id) {
      var row = document.createElement('div'); row.className = 'row-v';
      var cap = document.createElement('span'); cap.className = 'cap'; cap.textContent = Poster.names[id]; row.appendChild(cap);
      var ths = id === 'premium-card' ? premOrder : Poster.themes(id), pair = document.createElement('div'); pair.className = 'pair' + (ths.length > 2 ? ' three' : '');
      ths.forEach(function (th) {
        var b = document.createElement('button'); b.type = 'button'; b.className = 'tb'; b.dataset.id = id; b.dataset.theme = th;
        b.setAttribute('aria-label', Poster.names[id] + ', ' + (id === 'premium-card' ? Poster.themeNames[th].toLowerCase() : (th === 'light' ? 'светлая' : 'тёмная')));
        var c = document.createElement('canvas'); var sz = Poster.size(id); c.width = 112; c.height = Math.round(112 * sz[1] / sz[0]); b.appendChild(c);
        b.addEventListener('pointerdown', function (e) { if (e.button) return; choose(id, th); });
        b.addEventListener('click', function (e) { if (e.detail === 0) choose(id, th); });
        pair.appendChild(b);
      });
      row.appendChild(pair); rail.appendChild(row);
    });
    return true;
  }
  function choose(id, th) { if (S.layout === id && S.theme === th) return; set({ layout: id, theme: th }); }
  /* рамка выбранной миниатюры: состояние самой кнопки (aria-pressed), без общей летающей рамки */
  function placeFrame() {
    var tb = $('.tb[data-id="' + S.layout + '"][data-theme="' + S.theme + '"]', rail); if (!tb) return;
    $$('.tb', rail).forEach(function (b) { b.setAttribute('aria-pressed', b === tb); });
  }
  var thumbTimer = 0, thumbsDirty = true;
  function scheduleThumbs() { if (step !== 4) { thumbsDirty = true; return; } thumbsDirty = false; clearTimeout(thumbTimer); thumbTimer = setTimeout(renderThumbs, 120); var rebuilt = buildRail(); placeFrame(rebuilt); if (rebuilt) { clearTimeout(thumbTimer); renderThumbs(); } }
  function renderThumbs() {
    var tok = ++thumbTok, list = $$('.tb', rail), dpr = Math.min(2, window.devicePixelRatio || 1), i = 0;
    (function next() {
      if (tok !== thumbTok || i >= list.length) return;
      var b = list[i++], c = $('canvas', b), w = Math.round((b.clientWidth || 112) * dpr), sz = Poster.size(b.dataset.id), h = Math.round(w * sz[1] / sz[0]);
      if (c.width !== w) { c.width = w; c.height = h; }
      var x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height);
      try { Poster.draw(x, b.dataset.id + ':' + b.dataset.theme, RS(), w); } catch (e) { /* тихо */ }
      setTimeout(next, 0);
    })();
  }
  
  /* ---------- проверка QR ---------- */
  var qrState = { ok: false, reason: '' };
  function validLink(s) { return /^https?:\/\/[^\s\/]+\.[^\s]{2,}/i.test(s); }
  var scheduleQr = debounce(function () { runQrCheck(); }, 400);
  function runQrCheck() {
    var box = $('#qrStatus'), need = [S.link1].concat(S.channel === 'both' ? [S.link2] : []).filter(function (l) { return l && l.trim(); });
    box.textContent = '';
    var show = function (cls, msg, ic) {
      box.className = 'status ' + cls; box.style.marginTop = '12px';
      if (ic) box.appendChild(icon(ic)); var s = document.createElement('span'); s.textContent = msg; box.appendChild(s);
    };
    if (!need.length) { qrState = { ok: false, reason: 'Нет ссылки для QR' }; show('', ''); box.firstChild.className = 'hint'; return; }
    var bad = need.filter(function (l) { return !validLink(Poster.normLink(l)); });
    if (bad.length) { qrState = { ok: false, reason: 'Ссылка выглядит неполной' }; show('warn', 'Ссылка выглядит неполной, проверьте адрес', ALERT); return; }
    var r;
    try { r = Poster.checkQr(layoutId(), RS()); } catch (e) { r = { ok: false, reason: 'Не удалось проверить QR' }; }
    qrState = r;
    if (r.ok) show('good', 'QR читается', CHECK); else show('warn', r.reason || 'QR не читается', ALERT);
  }
  function qrFromImage(file, which) {
    fileToCanvas(file, 1600).then(function (c) {
      var d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height), code = window.jsQR && window.jsQR(d.data, c.width, c.height, { inversionAttempts: 'attemptBoth' });
      if (!code || !code.data) {
        var s = document.createElement('canvas'); s.width = Math.round(c.width / 2); s.height = Math.round(c.height / 2); s.getContext('2d', { willReadFrequently: true }).drawImage(c, 0, 0, s.width, s.height);
        var d2 = s.getContext('2d').getImageData(0, 0, s.width, s.height); code = window.jsQR && window.jsQR(d2.data, s.width, s.height, { inversionAttempts: 'attemptBoth' });
      }
      if (!code || !code.data) return toast('На картинке нет QR. Попробуйте скриншот крупнее');
      var p = {}; p[which === '2' ? 'linkTg' : firstKey()] = Poster.normLink(code.data); set(p); toast('Ссылка из QR подставлена');
    }).catch(function () { toast('На картинке нет QR. Попробуйте скриншот крупнее'); });
  }
  $$('[data-qr]').forEach(function (b) { b.addEventListener('pointerdown', function (e) { e.preventDefault(); pickFile(function (f) { qrFromImage(f, b.dataset.qr); }); }); b.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickFile(function (f) { qrFromImage(f, b.dataset.qr); }); } }); });

  /* ---------- экспорт ---------- */
  function exportName(ext) {
    var nm = (S.name.trim() || 'Пекарня').replace(/[\\/:*?"<>|]/g, '');
    return 'Постер ' + nm + ' ' + Poster.names[S.layout] + '.' + ext;
  }
  /* что не заполнено: только поля, видимые при текущем выборе; названия как в интерфейсе */
  function numState(v, max) { v = String(v || '').trim(); var n = parseInt(v, 10); if (!v || !(n > 0)) return 'empty'; return (max && n > max) ? 'bad' : ''; }
  function linkState(v) {
    v = String(v || '').trim(); if (!v) return 'empty';
    try {
      var u = new URL(Poster.normLink(v)), h = u.hostname;
      if (!/^https?:$/.test(u.protocol) || h.indexOf('.') < 1 || h.split('.').some(function (p) { return !p; })) return 'bad';
    } catch (e) { return 'bad'; }
    return '';
  }
  function lowFirst(t) { return t.indexOf('PUSH') === 0 ? t : t.charAt(0).toLowerCase() + t.slice(1); }
  function missing() {
    var items = [], steps = [];
    function add(id, st, label, state, focus, mark) {
      if (!state) return;
      items.push({ id: id, step: st, label: label, bad: state === 'bad', focus: focus, mark: mark || focus });
      if (steps.indexOf(st) < 0) steps.push(st);
    }
    function btn(id) { return $('[data-act=replace]', $(id)); }
    add('name', 0, 'Название', S.name.trim() ? '' : 'empty', els.name);
    add('icon', 1, 'PUSH-иконка', S.icon ? '' : 'empty', btn('#dropIcon'), $('#dropIcon'));
    add('logo', 1, 'Логотип', S.logo ? '' : 'empty', btn('#dropLogo'), $('#dropLogo'));
    add('cover', 1, 'Баннер', S.cover ? '' : 'empty', btn('#rowCover'), $('#rowCover'));
    [['bg', 'Фон карты', 1], ['accent', 'Заголовки', 1], ['text', 'Текст на карте', 1]].forEach(function (c) {
      add(c[0], c[2], c[1], Poster.parseHex(S[c[0]]) ? '' : 'empty', els.hex[c[0]], $('.clr[data-k=' + c[0] + ']'));
    });
    if (S.offer === 'rub' || S.offer === 'combo') add('rub', 2, 'Подарок', numState(S.rub), els.rub);
    if (S.offer === 'pct' || S.offer === 'combo') add('pct', 2, S.kind === 'discount' ? 'Скидка до' : 'Кэшбек до', numState(S.pct, 100), els.pct);
    add('sub', 2, 'На что действует', S.sub.trim() ? '' : 'empty', els.sub);
    if (S.layout === 'uni-h' && (S.kind === 'cashback' || S.offer === 'rub')) add('spend', 2, 'Оплата бонусами до', numState(S.spend, 100), els.spend);
    add('l1', 3, S.channel === 'tg' ? 'Ссылка Telegram' : 'Ссылка Wallet', linkState(S.link1), els.l1);
    if (S.channel === 'both') add('l2', 3, 'Ссылка Telegram', linkState(S.link2), els.l2);
    steps.sort();
    return { items: items, steps: steps };
  }
  var warnOn = false, warnScope = null, missEl = null, missSig = ''; /* warnScope: шаги, где показывать пропуски; null = все */
  function inScope(st) { return !warnScope || warnScope.indexOf(st) >= 0; }
  var WARN_EL = [els.name, els.rub, els.pct, els.sub, els.spend, els.l1, els.l2, $('#dropIcon'), $('#dropLogo'), $('#rowCover')].concat($$('.clr'));
  function missRows(m) {
    return m.steps.map(function (st) {
      var its = m.items.filter(function (i) { return i.step === st; });
      return { step: st, txt: its.map(function (i) { return lowFirst(i.label) + (i.bad ? ' с ошибкой' : ''); }).join(', ') };
    });
  }
  function focusStep(st) {
    var it = missing().items.filter(function (i) { return i.step === st; })[0]; if (!it) return;
    var same = st === step; go(st);
    setTimeout(function () { it.focus.focus(); }, same || RM.matches ? 0 : 420);
  }
  function closeMiss() { if (missEl) { killToast(missEl); missEl = null; missSig = ''; } }
  function fillMiss(m) {
    var rows = missRows(m), sig = rows.map(function (r) { return r.step + r.txt; }).join('|');
    if (sig === missSig && missEl) return; missSig = sig;
    var list = $('.ml', missEl); list.textContent = '';
    rows.forEach(function (r) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'mi';
      var n = document.createElement('b'); n.textContent = STEP_NAMES[r.step] + ': '; b.appendChild(n); b.appendChild(document.createTextNode(r.txt));
      b.addEventListener('click', function () { focusStep(r.step); });
      list.appendChild(b);
    });
  }
  function showMiss(m) {
    if (!missEl || !missEl.parentNode) {
      var t = document.createElement('div'); t.className = 'toast miss'; t.setAttribute('role', 'alert');
      var h = document.createElement('div'); h.className = 'mh';
      var tt = document.createElement('span'); tt.className = 'mt'; tt.textContent = 'Не заполнено'; h.appendChild(tt);
      var x = document.createElement('button'); x.type = 'button'; x.className = 'mx'; x.setAttribute('aria-label', 'Закрыть'); x.appendChild(icon('M6 6l12 12M18 6 6 18'));
      x.addEventListener('click', closeMiss); h.appendChild(x); t.appendChild(h);
      var l = document.createElement('div'); l.className = 'ml'; t.appendChild(l);
      $('#toasts').appendChild(t); missEl = t; missSig = '';
      requestAnimationFrame(function () { requestAnimationFrame(function () { t.classList.add('in'); }); });
    }
    fillMiss(m);
  }
  function paintWarn() {
    if (!WARN_EL) return;
    var m = missing();
    if (warnOn && !m.items.length) { warnOn = false; closeMiss(); }
    var set = m.items.filter(function (i) { return inScope(i.step); }).map(function (i) { return i.mark; });
    WARN_EL.forEach(function (e) { if (e) e.classList.toggle('warn', warnOn && set.indexOf(e) >= 0); });
    if (warnOn && missEl) fillMiss(m);
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && missEl) closeMiss(); });
  function exportSize() { return S.layout === 'uni-h' ? [3840, 2160] : [2480, 3508]; }
  function renderExport() {
    var sz = exportSize(), c = document.createElement('canvas'); c.width = sz[0]; c.height = sz[1];
    var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, sz[0], sz[1]);
    c._info = Poster.draw(x, layoutId(), RS(), sz[0]);
    return c;
  }
  function blobOf(c, type, q) { return new Promise(function (res) { c.toBlob(res, type, q); }); }
  function saveFile(name, blob, from, asImage) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    toast('Файл готов');
    return Promise.resolve();
  }
  function doExport(kind, btn) {
    var m = missing();
    if (m.items.length) {
      warnOn = true; warnScope = null; paintWarn(); stepsPaint(); showMiss(m); focusStep(m.steps[0]);
      return;
    }
    var r = Poster.checkQr(layoutId(), RS());
    if (!r.ok) { toast(r.reason || 'QR не читается'); return; }
    toast('Файл собирается…', { ms: 0 });
    setTimeout(function () {
      try {
        var c = renderExport(), horiz = S.layout === 'uni-h';
        if (kind === 'png') {
          blobOf(c, 'image/png').then(function (b) { killToast(toastEl); return saveFile(exportName('png'), b, btn, b); });
        } else {
          if (!window.PrintPdf) { killToast(toastEl); toast('Модуль печати не загрузился, обновите страницу'); return; }
          var info = c._info, kk = c.width / info.w, px = function (r) { return [r[0] * kk, r[1] * kk, r[2] * kk, r[3] * kk]; }, kOnly = [], blue = [];
          ['qr1', 'qr2'].forEach(function (q) { if (info.rects[q]) kOnly.push(px(info.rects[q])); });
          (info.kText || []).forEach(function (q) { kOnly.push(px(q)); }); /* чёрный текст только краской K */
          (info.parts || []).forEach(function (q) { if (q.key === 'footer') { kOnly.push(px(q.rect)); blue.push(px(q.rect)); } });
          window.PrintPdf.make({ canvas: c, trimMm: horiz ? [297, 167.06] : [210, 297], bleedMm: 3, kOnly: kOnly, linkBlue: blue, title: exportName('pdf').replace(/\.pdf$/, '') }).then(function (out) {
            killToast(toastEl);
            return blobOf(c, 'image/png').then(function (pb) { return saveFile(exportName('pdf'), out, btn, pb); });
          }).catch(function (e) { killToast(toastEl); toast('Не получилось собрать PDF: ' + ((e && e.message) || 'ошибка')); });
        }
      } catch (e) { killToast(toastEl); toast('Не получилось собрать файл: ' + (e && e.message || 'ошибка')); }
    }, 60);
  }
  $('#btnPng').addEventListener('click', function () { doExport('png', this); });

  /* ---------- новый клиент ---------- */
  $('#btnNew').addEventListener('pointerdown', function (e) {
    if (e.button) return;
    var snap = snapshot(), d = defaults(); Object.keys(d).forEach(function (k) { S[k] = d[k]; });
    palette = []; renderPalette(); fadeNext = true; els.l1.value = ''; els.l2.value = '';
    set({}); syncMedia();
    setTimeout(function () { els.name.focus({ preventScroll: true }); }, 80);
    toast('Поля очищены', { action: function () { restoreSnap(snap); }, label: 'Вернуть' });
  });
  $('#btnNew').addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); this.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); } });

  /* ---------- шаги ---------- */
  var STEP_NAMES = ['Клиент', 'Карта', 'Условия', 'QR-код', 'Постер'], visited = { 0: true }, flagged = {};
  var pageEls = $$('.page'), stepsEl = $('#steps'), stepBtns = [];
  var STEP_LABELS = ['Клиент', 'Карта', 'Условия', 'QR-код', 'Постер'];
  STEP_NAMES.forEach(function (nm, i) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'stpb'; b.setAttribute('aria-label', 'Шаг ' + (i + 1) + ': ' + nm); b.title = nm;
    var c = document.createElement('span'); c.className = 'stp'; b.appendChild(c);
    var lb = document.createElement('span'); lb.className = 'lab'; lb.textContent = STEP_LABELS[i];
    var dot = document.createElement('i'); dot.className = 'dot'; dot.hidden = true; lb.appendChild(dot); b.appendChild(lb);
    b.addEventListener('pointerdown', function (e) { if (e.button) return; go(i); });
    b.addEventListener('click', function (e) { if (e.detail === 0) go(i); });
    stepsEl.appendChild(b); stepBtns.push(b);
  });
  function stepsPaint() {
    var mm = missing().steps;
    stepBtns.forEach(function (b, i) {
      var cur = i === step, miss = mm.indexOf(i) >= 0, done = i < step && !miss;
      if (cur) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      b.classList.toggle('done', !!done);
      $('.dot', b).hidden = !(warnOn && miss && inScope(i));
    });
    $('#btnBack').classList.toggle('off', step === 0);
    $('#btnBack').tabIndex = step === 0 ? -1 : 0;
    $('#icoDl').hidden = step !== 4;
  }
  var tr = new Spring(1, { response: 0.4, eps: 0.001, epsV: 0.005 }), leaving = null, entering = null, dirn = 1, pngW = new Spring(0, { response: 0.4, eps: 0.002, epsV: 0.01 }), outT = 0, safeT = 0;
  tr.cb = function (v) { if (entering) { entering.style.transform = 'translateX(' + (dirn * 24 * (1 - v)) + 'px)'; entering.style.opacity = String(v); } };
  function finishTr() {
    clearTimeout(outT); clearTimeout(safeT); active.delete(tr); tr.v = tr.t = 1; tr.vel = 0;
    if (leaving) { leaving.classList.remove('on'); leaving.style.transition = ''; leaving.style.transform = ''; leaving.style.opacity = ''; }
    if (entering) { entering.style.transform = ''; entering.style.opacity = ''; }
    leaving = null; entering = null;
  }
  tr.end = finishTr;
  pngW.cb = function (v) { var b = $('#btnPng'); b.style.width = (56 * v) + 'px'; b.style.opacity = String(v); b.style.marginLeft = (-8 * (1 - v)) + 'px'; b.style.pointerEvents = v > 0.5 ? 'auto' : 'none'; b.tabIndex = v > 0.5 ? 0 : -1; };
  /* перед шагами 3-5 карта должна быть готова: название, PUSH-иконка, логотип и баннер каждой выбранной карты */
  function cardGate() {
    var c = cardsEff(), both = bothCh(), list = [];
    if (!S.name.trim()) list.push({ msg: 'Добавь название', step: 0, el: els.name, mark: els.name });
    if (!S.icon) list.push({ msg: 'Добавь PUSH-иконку', step: 1, el: $('[data-act=replace]', $('#dropIcon')), mark: $('#dropIcon') });
    [['wallet', c.w], ['tg', c.t]].forEach(function (a) {
      if (!both && a[0] === 'tg') return;
      var nm = both ? (a[0] === 'tg' ? ' для Telegram' : ' для Wallet') : '';
      if (!a[1].logo) list.push({ msg: 'Добавь логотип' + nm, step: 1, view: a[0], el: $('[data-act=replace]', $('#dropLogo')), mark: $('#dropLogo') });
      if (!a[1].cover) list.push({ msg: 'Добавь баннер' + nm, step: 1, view: a[0], el: $('[data-act=replace]', $('#rowCover')), mark: $('#rowCover') });
    });
    return list;
  }
  function gateOk(n) {
    if (n < 2) return true;
    var list = cardGate(); if (!list.length) return true;
    var it = list[0];
    toast(it.msg);
    if (it.view && bothCh() && S.cardView !== it.view) set({ cardView: it.view });
    $$('.warn', $('#pages')).forEach(function (e) { e.classList.remove('warn'); });
    warnOn = true; warnScope = [0, 1];
    var moved = it.step !== step;
    if (moved) { go(it.step, true); }
    setTimeout(function () { if (it.mark) it.mark.classList.add('warn'); }, 40);
    setTimeout(function () { if (it.mark && it.mark.scrollIntoView) it.mark.scrollIntoView({ block: 'center', behavior: RM.matches ? 'auto' : 'smooth' }); if (it.el && it.el.focus) it.el.focus({ preventScroll: true }); }, moved ? 260 : 60); /* при смене шага ждём, пока страница въедет: у скрытой фокус не встаёт */
    return false;
  }
  function go(n, force) {
    n = clamp(n, 0, 4); if (n === step) return;
    if (!force && step <= 1 && n > 1 && !gateOk(n)) return;
    var pv0 = pvName();
    if (leaving || entering) finishTr();
    dirn = n > step ? 1 : -1; leaving = pageEls[step]; entering = pageEls[n]; step = n; visited[n] = true;
    entering.scrollTop = 0;
    if (document.hidden || RM.matches) { entering.classList.add('on'); finishTr(); }
    else {
      /* уходящий гаснет за 90 мс, потом въезжает новый */
      leaving.style.transition = 'opacity 90ms linear'; leaving.style.opacity = '0';
      entering.style.opacity = '0'; entering.style.transform = 'translateX(' + (dirn * 24) + 'px)';
      outT = setTimeout(function () {
        if (leaving) { leaving.classList.remove('on'); leaving.style.transition = ''; leaving.style.opacity = ''; }
        entering.classList.add('on'); tr.set(0); tr.to(1);
        safeT = setTimeout(finishTr, 900);
      }, 90);
    }
    if (pvName() !== pv0) { fadeNext = true; zoomReset(); schedulePreview(); }
    pngW.to(n === 4 ? 1 : 0);
    if (n === 4) { fixPremOrder(); var rebuilt = buildRail(); placeFrame(true); if (rebuilt || thumbsDirty) { thumbsDirty = false; renderThumbs(); } }
    syncUI();
  }
  $('#btnBack').addEventListener('pointerdown', function (e) { if (e.button) return; go(step - 1); });
  $('#btnBack').addEventListener('click', function (e) { if (e.detail === 0) go(step - 1); });
  $('#btnNext').addEventListener('pointerdown', function (e) { if (e.button) return; if (step < 4) go(step + 1); });
  $('#btnNext').addEventListener('click', function (e) { if (step === 4) doExport('pdf', this); else if (e.detail === 0) go(step + 1); });
  pageEls[0].classList.add('on');
  document.addEventListener('visibilitychange', function () { if (document.hidden && (leaving || entering)) { if (entering) entering.classList.add('on'); finishTr(); } });

  /* убрать подсветку незаполненного при вводе */
  document.addEventListener('input', function (e) { if (e.target.classList) e.target.classList.remove('warn'); }, true);

  /* ---------- старт ---------- */
  function start() {
    restore().then(function () {
      ensureLayout(); refreshPalette(false); syncUI(); syncMedia(); schedulePreview(); runQrCheck();
      var hm = /[#&]s=(\d)/.exec(location.hash); if (hm) go(+hm[1]);
      Poster.ready().then(function () { schedulePreview(); scheduleThumbs(); });
    });
  }
  /* вход для панели примеров (sample-bar.js) */
  PT.takeLogo = takeLogo; PT.takeCover = takeCover; PT.takeIcon = takeIcon; PT.toast = toast;
  function keepView(d) { var lay = S.layout, th = S.theme; Object.keys(d).forEach(function (k) { S[k] = d[k]; }); S.layout = lay; S.theme = th; }
  PT.blank = function () { keepView(defaults()); refreshPalette(false); };
  PT.demo = function (id) { keepView(demoState(id)); return demoImages().then(function () { refreshPalette(false); set({}); syncMedia(); }); };
  PT.raw = function () {
    var o = {}; Object.keys(S).forEach(function (k) { if (['logoRaw', 'logo', 'cover', 'icon', '_src'].indexOf(k) < 0) o[k] = S[k]; });
    o._src = Object.assign({}, S._src); return o;
  };
  PT.load = function (raw) {
    var r = Object.assign({}, raw); delete r.layout; delete r.theme; keepView(defaults());
    return applyRaw(r).then(function () { ensureLayout(); refreshPalette(false); set({}); syncMedia(); });
  };
  start();
})();
