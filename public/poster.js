/* QR Poster Builder: рендер на canvas. Один путь для превью, миниатюр, экспорта и проверки QR.
   Poster.draw(ctx, layoutId, state, pxWidth) рисует весь постер в координатах макета. */
(function (g) {
  'use strict';

  /* Подпись в нижней полосе постера: текст, имя сервиса и адрес. Меняется здесь, дальше берётся отовсюду. */
  var BRAND = { note: 'Создано через сервис для создания программы лояльности', name: 'Тейка', url: 'teyca.ru' };

  var DEF_BG = '#D25E37', DEF_ACC = '#55291B', INK = '#0f1115', SERIF = '-apple-system, "SF Pro Text", "Helvetica Neue", Arial, sans-serif';
  var FAM = "'Manrope', system-ui, sans-serif";
  var LS_NATIVE = (function () { try { return 'letterSpacing' in document.createElement('canvas').getContext('2d'); } catch (e) { return false; } })();

  var SIZES = { 'uni-v': [1526, 2160], 'uni-h': [1920, 1080], retail: [1526, 2160], horeca: [1526, 2160], service: [1526, 2160], premium: [1526, 2160], 'premium-card': [1526, 2160], 'card-wallet': [760, 1480], 'card-tg': [760, 1480] };
  var NAMES = { 'uni-v': 'Универсальный', 'uni-h': 'Горизонтальный', retail: 'Ритейл', horeca: 'HoReCa', service: 'Сфера услуг', premium: 'Премиум', 'premium-card': 'Премиум с картой' };
  var ORDER = ['uni-v', 'uni-h', 'retail', 'horeca', 'service', 'premium', 'premium-card'];

  /* ---------- цвет ---------- */
  function parseHex(h) {
    if (typeof h !== 'string') return null;
    h = h.trim().replace(/^#/, '');
    if (/^[0-9a-f]{3}$/i.test(h)) h = h.replace(/./g, function (c) { return c + c; });
    if (!/^[0-9a-f]{6}$/i.test(h)) return null;
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  function toHex(r) { return '#' + r.map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }).join(''); }
  function lumRgb(c) {
    var a = c.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2];
  }
  function lum(h) { return lumRgb(parseHex(h) || [0, 0, 0]); }
  function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  /* OKLCH: тон сохраняем, двигаем светлоту до нужного контраста */
  function s2l(v) { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
  function l2s(v) { return 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055); }
  function toOk(h) {
    var c = parseHex(h) || [0, 0, 0], r = s2l(c[0]), g = s2l(c[1]), b = s2l(c[2]);
    var l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    var L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
    return { L: L, C: Math.sqrt(A * A + B * B), H: Math.atan2(B, A) };
  }
  function fromOk(L, C, H) {
    for (var i = 0; i < 24; i++) {
      var A = C * Math.cos(H), B = C * Math.sin(H);
      var l = Math.pow(L + 0.3963377774 * A + 0.2158037573 * B, 3), m = Math.pow(L - 0.1055613458 * A - 0.0638541728 * B, 3), s = Math.pow(L - 0.0894841775 * A - 1.291485548 * B, 3);
      var r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, b = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
      var e = 0.0005;
      if (r >= -e && r <= 1 + e && g >= -e && g <= 1 + e && b >= -e && b <= 1 + e) return toHex([l2s(Math.min(1, Math.max(0, r))), l2s(Math.min(1, Math.max(0, g))), l2s(Math.min(1, Math.max(0, b)))]);
      C *= 0.9;
    }
    return toHex([l2s(L), l2s(L), l2s(L)]);
  }
  function cardTxt(R, S) { return contrast(R.txt, S) >= 1.15 ? R.txt : readable(R.txt, S); }
  var RD_CACHE = {}, MAN = [];
  /* цвет, выбранный человеком, рисуется как есть; подменяется только когда почти не отличается от подложки (контраст < 1.15) */
  function readable(want, bg, min) {
    min = min || 4.5;
    if (!parseHex(want) || !parseHex(bg)) return want;
    if (contrast(want, bg) >= min) return want;
    if (MAN.length && MAN.indexOf(want) >= 0 && contrast(want, bg) >= 1.15) return want;
    var key = want + bg + min; if (RD_CACHE[key]) return RD_CACHE[key];
    var o = toOk(want), res = null;
    /* нейтральный (белый, серый, чёрный) не доводится до серого: белый, если проходит порог, иначе чёрный; не проходит ни один: лучший из двух */
    if (o.C < 0.03) {
      var cw = contrast('#ffffff', bg), cb = contrast(INK, bg);
      res = cw >= min ? '#ffffff' : cb >= min ? INK : cw >= cb ? '#ffffff' : INK;
      RD_CACHE[key] = res; return res;
    }
    var dirs = contrast('#ffffff', bg) >= contrast(INK, bg) ? [1, 0] : [0, 1];
    var lb = lum(bg);
    if (lb > 0.35) dirs = [0, 1]; else if (lb < 0.12) dirs = [1, 0];
    for (var d = 0; d < 2 && !res; d++) {
      var lo = dirs[d] ? o.L : 0, hi = dirs[d] ? 1 : o.L;
      var end = fromOk(dirs[d] ? 1 : 0, o.C, o.H);
      if (contrast(end, bg) < min) continue;
      for (var i = 0; i < 14; i++) {
        var mid = (lo + hi) / 2, cand = fromOk(mid, o.C, o.H);
        if (contrast(cand, bg) >= min) { if (dirs[d]) hi = mid; else lo = mid; } else { if (dirs[d]) lo = mid; else hi = mid; }
      }
      res = fromOk(dirs[d] ? hi : lo, o.C, o.H);
      if (contrast(res, bg) < min) res = null;
    }
    if (!res) res = contrast('#ffffff', bg) >= contrast(INK, bg) ? '#ffffff' : INK;
    RD_CACHE[key] = res;
    return res;
  }
  /* финальный шаг в светлой теме: фирменный цвет (фон панели), если он не сливается с листом; иначе акцент; иначе INK */
  /* цвет финального шага на тёмном: самый насыщенный фирменный цвет (bg, accent, text; хрома >= 0.05), доведённый до контраста >= 3 к фону под шагами.
     Если фон сам этого цвета, берётся следующий; если нет ни одного, плашка белая с фирменным текстом, промежуточные полупрозрачные белые.
     Нет насыщенных цветов вообще: осветлённый тон бренда, промежуточные полупрозрачные. Возвращает {fill, ink, mid} */
  function finalFill(R, under) {
    var cs = [R.bg, R.acc, R.accS || R.acc, R.txt].filter(function (h, i, a) { return h && toOk(h).C >= 0.05 && a.indexOf(h) === i; }).sort(function (a, b) { return toOk(b).C - toOk(a).C; });
    var ou = toOk(under), sameAsUnder = false;
    for (var i = 0; i < cs.length; i++) {
      var o = toOk(cs[i]), d = Math.sqrt(Math.pow(o.L - ou.L, 2) + Math.pow(o.C * Math.cos(o.H) - ou.C * Math.cos(ou.H), 2) + Math.pow(o.C * Math.sin(o.H) - ou.C * Math.sin(ou.H), 2));
      if (d < 0.12) { sameAsUnder = true; continue; }
      var f = readable(cs[i], under, 3);
      return { fill: f, ink: contrast('#ffffff', f) >= 3 ? '#ffffff' : INK, mid: false };
    }
    if (sameAsUnder) return { fill: '#ffffff', ink: INK, mid: true };
    var base = readable(R.acc || R.bg, under, 3);
    return { fill: base, ink: contrast('#ffffff', base) >= 3 ? '#ffffff' : INK, mid: true };
  }
  function lastStepColor(R, under) {
    var S = R.bg, A = R.accS || R.acc;
    if (toOk(S).C < 0.02 && toOk(A).C < 0.02) return INK;
    if (contrast(S, under) >= 1.6) return S;
    if (contrast(A, under) >= 1.6) return A;
    return INK;
  }
  /* «чёрный бренд»: очень тёмный фон клиента с низкой хромой; в тёмной теме без больших заливок акцентом */
  function blackBrand(bg) { var o = toOk(bg); return o.L < 0.25 && o.C < 0.04; }
  function tone2(bg) { var o = toOk(bg); return fromOk(Math.min(1, o.L + 0.05), o.C, o.H); }
  function mix(a, b, t) {
    var x = parseHex(a), y = parseHex(b);
    return toHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]);
  }
  function rgba(h, a) { var c = parseHex(h) || [0, 0, 0]; return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  /* тот же тон, ниже светлота: вместо чёрного затемнения */
  function deepen(h, a) { var o = toOk(h); return fromOk(Math.max(0, o.L * Math.pow(1 - a, 1 / 3)), o.C, o.H); } /* тот же оттенок и насыщенность, светлота как при чёрной вуали a */
  function pageAt(fill, shade, y) { return shade ? mix(fill, deepen(fill, shade), y / 2160) : fill; }
  /* приглушённый цвет второстепенного текста, но не ниже 4.5 к фону */
  /* второстепенный текст: тот же белый или чёрный с прозрачностью 0.65; если контраст мелкого текста < 4.5, без прозрачности */
  function noteC(txt, bg, k) {
    if (!parseHex(txt) || !parseHex(bg)) return txt;
    return contrast(mix(txt, bg, 0.35), bg) >= 4.5 ? rgba(txt, 0.65) : txt;
  }
  /* основной текст не в заголовке: только белый или чёрный (INK). Белый, если контраст >= порога (3 для крупного, 4.5 для мелкого < 32), иначе чёрный; не проходит ни один: лучший */
  function txOn(bg, size) {
    var thr = (size != null && size < 32) ? 4.5 : 3, w = contrast('#ffffff', bg), b = contrast(INK, bg);
    if (w >= thr) return '#ffffff';
    if (b >= thr) return INK;
    return w >= b ? '#ffffff' : INK;
  }
  /* смещение видимого края первой буквы от точки вставки */
  function inkLeft(ctx, s, size, weight) { ctx.font = fnt(size, weight); ctx.textAlign = 'left'; return -ctx.measureText(s.charAt(0)).actualBoundingBoxLeft || 0; }
  /* только белый или чёрный: белый, если контраст >= 3 (жирный или крупный текст), иначе лучший из двух */
  function pickInk(bg) { var w = contrast('#ffffff', bg); return w >= 3 || w >= contrast(INK, bg) ? '#ffffff' : INK; }
  /* текст шагов и подсказок на подложке: жирный и на листе крупный, порог 3. Если заголовок на ней белый или чёрный, берём тот же цвет, пока он читается (контраст >= 3); иначе белый от 3, иначе чёрный */
  function bodyInk(bg, head, size) {
    var pref = !head || !parseHex(head) ? null : contrast(head, '#ffffff') < 1.2 ? '#ffffff' : contrast(head, INK) < 1.3 ? INK : null;
    if (pref && contrast(pref, bg) >= 3) return pref;
    return txOn(bg, size || 40);
  }
  /* жирный текст на заливке (номер шага, плашка +₽, буква иконки): белый от 3, иначе затемнённый до читаемого */
  function onFill(f) { return contrast('#ffffff', f) >= 3 ? '#ffffff' : readable('#ffffff', f); }

  var TXLOG = null, NOTEXT = false, RAW = false, NOLOG = false, PAIR3 = false;
  function bbox(ctx, x0, y0, x1, y1) {
    var tm = ctx.getTransform(), xs = [], ys = [];
    [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].forEach(function (c) { xs.push(tm.a * c[0] + tm.c * c[1] + tm.e); ys.push(tm.b * c[0] + tm.d * c[1] + tm.f); });
    return [Math.min.apply(null, xs), Math.min.apply(null, ys), Math.max.apply(null, xs), Math.max.apply(null, ys)];
  }
  /* страховка контраста: смотрим реальные пиксели под текстом и при необходимости дотягиваем цвет */
  var MMPX = 210 / 1526;
  function isLarge(ctx, size, weight) {
    var tm = ctx.getTransform(), sc = Math.sqrt(Math.abs(tm.a * tm.d - tm.b * tm.c)), u = size * sc * MMPX / (210 / 1526);
    return (weight >= 600 && u >= 36) || u >= 46;
  }
  /* rects: [[x0,y0,x1,y1],...] в текущих координатах; возвращает исправленный цвет или null */
  /* решения подгонки цвета можно записать с полного рендера и воспроизвести при отрисовке фрагмента */
  var INKREC = null, INKPLAY = null, LOCKINK = false;
  function fixInk(ctx, color, alpha, rects, size, weight) {
    if (NOTEXT || RAW || !ctx.canvas || !ctx.getImageData) return null;
    if (LOCKINK) return null;
    if (INKPLAY) return INKPLAY.a[INKPLAY.i++];
    var r = fixInkReal(ctx, color, alpha, rects, size, weight); if (INKREC) INKREC.push(r); return r;
  }
  function fixInkReal(ctx, color, alpha, rects, size, weight) {
    if (NOTEXT || RAW || !ctx.canvas || !ctx.getImageData) return null;
    if (rects.length && typeof rects[0] === 'number') rects = [rects];
    var m = /rgba?\(([^)]+)\)/.exec(color), fg, a = alpha == null ? 1 : alpha;
    if (m) { var q = m[1].split(',').map(Number); fg = q.slice(0, 3); if (q.length > 3) a *= q[3]; } else fg = parseHex(color);
    if (!fg) return null;
    var cw = ctx.canvas.width, ch = ctx.canvas.height, px = [];
    rects.forEach(function (r) {
      var bb = bbox(ctx, r[0], r[1], r[2], r[3]);
      var ix = Math.max(0, Math.floor(bb[0])), iy = Math.max(0, Math.floor(bb[1])), iw = Math.min(cw, Math.ceil(bb[2])) - ix, ih = Math.min(ch, Math.ceil(bb[3])) - iy;
      if (iw < 1 || ih < 1) return;
      var d; try { d = ctx.getImageData(ix, iy, iw, ih).data; } catch (e) { return; }
      var step = Math.max(1, Math.floor(Math.sqrt(iw * ih / 900)));
      for (var yy = 0; yy < ih; yy += step) for (var xx = 0; xx < iw; xx += step) { var i = (yy * iw + xx) * 4; if (d[i + 3] > 200) px.push([d[i], d[i + 1], d[i + 2]]); }
    });
    if (!px.length) return null;
    var large = isLarge(ctx, size, weight), need = large ? 3.0 : 4.5 + 0.25;
    function lr(c) { return 0.2126 * s2l(c[0]) + 0.7152 * s2l(c[1]) + 0.0722 * s2l(c[2]); }
    function cr(f, b) { var l1 = lr(f), l2 = lr(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); }
    function worst(f, al) { var rs = px.map(function (b) { var e = [0, 1, 2].map(function (j) { return f[j] * al + b[j] * (1 - al); }); return cr(e, b); }).sort(function (u, v) { return u - v; }); return rs[Math.floor(rs.length * 0.04)]; }
    if (worst(fg, a) >= (typeof color === 'string' && MAN.indexOf(color) >= 0 ? 1.15 : need)) return null; /* выбранный человеком цвет трогаем, только если он почти сливается */
    px.sort(function (u, v) { return lr(u) - lr(v); });
    var wb = lr(fg) > 0.4 ? px[Math.floor(px.length * 0.96)] : px[Math.floor(px.length * 0.04)];
    var cand = readable(toHex(fg), toHex(wb), need), c = parseHex(cand);
    if (worst(c, 1) < need) {
      var best = ['#ffffff', INK].map(function (h) { return [worst(parseHex(h), 1), h]; }).sort(function (u, v) { return v[0] - u[0]; })[0];
      cand = best[1];
    }
    /* тусклых нейтральных на тёмном не бывает: только белый */
    var ok = toOk(cand), meanL = 0; px.forEach(function (b) { meanL += lr(b); }); meanL /= px.length;
    if (meanL < 0.18 && ok.C < 0.045 && ok.L < 0.97 && ok.L > 0.3 && worst([255, 255, 255], 1) >= need) cand = '#ffffff';
    return cand;
  }
  /* один цвет на весь блок: подгонка по худшей точке под всем блоком, дальше построчная подгонка выключена */
  var BOLD = 99; /* размер-метка: жирный текст шагов считается крупным (порог контраста 3) */
  function lockFix(ctx, color, rect, size, weight) { if (!color) return color; var f = fixInk(ctx, color, ctx.globalAlpha, [rect], size, weight); return f || color; }
  /* один цвет на весь блок строк: items [{s,x,base,size,weight,ls}] */
  function inkFor(ctx, color, items, ref) {
    var rects = ref || items.map(function (it) { var w = measure(ctx, it.s, it.size, it.weight, it.ls || 0); return [it.x, it.base - it.size * 0.74, it.x + w, it.base + it.size * 0.02]; });
    var sm = items.slice().sort(function (u, v) { return u.size - v.size; })[0];
    var f = fixInk(ctx, color, ctx.globalAlpha, rects, sm.size, sm.weight);
    return f || color;
  }
  /* места на листе для подсветки в форме: единицы постера, наружу отдаёт draw() */
  var CUR = null;
  function rect(k, x, y, w, h, mode) {
    var C = CUR; if (!C || !C.rects || !(w > 0 && h > 0)) return;
    if (C.base) { /* в координаты листа через текущую матрицу канваса: телефон, конверт, зум */
      var inv = C.base.inverse(), m = C.ctx.getTransform(), p0 = inv.transformPoint(m.transformPoint({ x: x, y: y })), p1 = inv.transformPoint(m.transformPoint({ x: x + w, y: y + h }));
      x = Math.min(p0.x, p1.x); y = Math.min(p0.y, p1.y); w = Math.abs(p1.x - p0.x); h = Math.abs(p1.y - p0.y);
    }
    var T = C.weak ? C.wk : C.rects, o = T[k];
    if (!o) T[k] = [x, y, w, h];
    else if (mode === 'union') { var x0 = Math.min(o[0], x), y0 = Math.min(o[1], y), x1 = Math.max(o[0] + o[2], x + w), y1 = Math.max(o[1] + o[3], y + h); T[k] = [x0, y0, x1 - x0, y1 - y0]; }
    else if (mode === 'big' && w * h > o[2] * o[3]) T[k] = [x, y, w, h];
  }
  /* части постера для комментариев и выбора мышью: отдельный список info.parts, в рисунок не входит. Координаты листа, обрезаны по краю */
  function part(key, label, x, y, w, h) {
    var C = CUR; if (!C || !C.parts || !C.base || !(w > 0 && h > 0)) return;
    var inv = C.base.inverse(), m = C.ctx.getTransform(), p0 = inv.transformPoint(m.transformPoint({ x: x, y: y })), p1 = inv.transformPoint(m.transformPoint({ x: x + w, y: y + h }));
    var x0 = Math.max(0, Math.min(p0.x, p1.x)), y0 = Math.max(0, Math.min(p0.y, p1.y)), x1 = Math.min(C.W, Math.max(p0.x, p1.x)), y1 = Math.min(C.H, Math.max(p0.y, p1.y));
    if (x1 - x0 < 1 || y1 - y0 < 1) return;
    C.parts.push({ key: key, label: label, rect: [x0, y0, x1 - x0, y1 - y0] });
  }
  /* видимая часть картинок: рисуем дважды с разной заливкой, по разнице пикселей режем рамку */
  function visTrim(id, st, R, rects, sz) {
    var px = 420, k = sz[0] / px, ph = Math.round(px * sz[1] / sz[0]);
    function fake(cv, col) { var z = sizeOf(cv), c = document.createElement('canvas'); c.width = z[0]; c.height = z[1]; var x = c.getContext('2d'); x.drawImage(cv, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = col; x.fillRect(0, 0, z[0], z[1]); return c; }
    function shot(o) {
      var s2 = {}; for (var q in st) s2[q] = st[q]; for (q in o) s2[q] = o[q];
      var c = document.createElement('canvas'); c.width = px; c.height = ph; var x = c.getContext('2d', { willReadFrequently: true });
      Poster.draw(x, id, s2, px); return x.getImageData(0, 0, px, ph).data;
    }
    var keys = [];
    if (R.cover && rects.cover) keys.push('cover'); if (R.logo && rects.logo) keys.push('logo'); if (R.icon && rects.icon) keys.push('icon');
    if (!keys.length) return;
    function variant(key, v) {
      if (key === 'logo') { if (!v) return {}; var z = sizeOf(R.logo), e = document.createElement('canvas'); e.width = z[0]; e.height = z[1]; e._bb = logoBBox(R.logo); e._pt = logoStats(R.logo); return { logo: e }; } /* без самого логотипа: слой = разница */
      var o = {}; o[key] = fake(R[key], v ? '#00c0ff' : '#ff3000'); return o;
    }
    keys.forEach(function (key) {
      var a = shot(variant(key, 0)), b = shot(variant(key, 1)), x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, n = 0;
      for (var i = 0, L = a.length; i < L; i += 4) {
        if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 30) {
          var p = i >> 2, xx = p % px, yy = (p / px) | 0; n++; if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (yy < y0) y0 = yy; if (yy > y1) y1 = yy;
        }
      }
      var r = rects[key], area = r[2] * r[3] / (k * k);
      if (n < 0.15 * area || x1 < 0) { delete rects[key]; return; }
      var nx0 = Math.max(r[0], x0 * k), ny0 = Math.max(r[1], y0 * k), nx1 = Math.min(r[0] + r[2], (x1 + 1) * k), ny1 = Math.min(r[1] + r[3], (y1 + 1) * k);
      if (nx1 - nx0 < 1 || ny1 - ny0 < 1) delete rects[key]; else rects[key] = [nx0, ny0, nx1 - nx0, ny1 - ny0];
    });
  }
  function putBlock(ctx, items, color, ref) {
    var col = inkFor(ctx, color, items, ref), al = ctx.globalAlpha;
    if (CUR && items.length) {
      var bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
      items.forEach(function (it) { var w = measure(ctx, it.s, it.size, it.weight, it.ls || 0); bx0 = Math.min(bx0, it.x); bx1 = Math.max(bx1, it.x + w); by0 = Math.min(by0, it.base - 0.74 * it.size); by1 = Math.max(by1, it.base + 0.14 * it.size); });
      rect('headline', bx0, by0, bx1 - bx0, by1 - by0, 'union');
    }
    if (col !== color) ctx.globalAlpha = 1;
    RAW = true; items.forEach(function (it) { put(ctx, it.s, it.x, it.base, it.size, it.weight, col, it.ls || 0); }); RAW = false;
    ctx.globalAlpha = al; return col;
  }
  /* ---------- примитивы ---------- */
  function rr(ctx, x, y, w, h, r) {
    var t = typeof r === 'number' ? [r, r, r, r] : r.slice();
    var k = Math.min(1, w / Math.max(1, t[0] + t[1]), w / Math.max(1, t[3] + t[2]), h / Math.max(1, t[0] + t[3]), h / Math.max(1, t[1] + t[2]));
    t = t.map(function (v) { return v * k; });
    ctx.beginPath();
    ctx.moveTo(x + t[0], y);
    ctx.lineTo(x + w - t[1], y); ctx.arcTo(x + w, y, x + w, y + t[1], t[1]);
    ctx.lineTo(x + w, y + h - t[2]); ctx.arcTo(x + w, y + h, x + w - t[2], y + h, t[2]);
    ctx.lineTo(x + t[3], y + h); ctx.arcTo(x, y + h, x, y + h - t[3], t[3]);
    ctx.lineTo(x, y + t[0]); ctx.arcTo(x, y, x + t[0], y, t[0]);
    ctx.closePath();
  }
  function fillRR(ctx, x, y, w, h, r, fill) { rr(ctx, x, y, w, h, r); ctx.fillStyle = fill; ctx.fill(); }
  function lgrad(ctx, x0, y0, x1, y1, stops) {
    var gr = ctx.createLinearGradient(x0, y0, x1, y1);
    stops.forEach(function (s) { gr.addColorStop(s[0], s[1]); });
    return gr;
  }

  /* ---------- текст ---------- */
  function fnt(size, weight, fam) { return weight + ' ' + size + 'px ' + (fam || FAM); }
  function measure(ctx, s, size, weight, ls, fam) {
    var rm = /^(.*\d)₽$/.exec(s);
    if (rm) return measure(ctx, rm[1], size, weight, ls, fam) + 0.06 * size + measure(ctx, '₽', size, weight, ls, fam);
    ctx.font = fnt(size, weight, fam);
    ls = ls || 0;
    if (LS_NATIVE) { ctx.letterSpacing = ls + 'px'; var w = ctx.measureText(s).width; ctx.letterSpacing = '0px'; return w; }
    var tot = 0;
    for (var i = 0; i < s.length; i++) {
      var adv = ctx.measureText(s[i]).width;
      if (i + 1 < s.length) adv = ctx.measureText(s[i] + s[i + 1]).width - ctx.measureText(s[i + 1]).width;
      tot += adv + ls;
    }
    return tot;
  }
  function isDarkNeutral(c) {
    var m = /rgba?\(([^)]+)\)/.exec(c), f = m ? m[1].split(',').slice(0, 3).map(Number) : parseHex(c);
    if (!f) return false; var mx = Math.max(f[0], f[1], f[2]), mn = Math.min(f[0], f[1], f[2]);
    return mx - mn <= 12 && mx <= 60;
  }
  function put(ctx, s, x, base, size, weight, color, ls, fam) {
    var rm = /^(.*\d)₽$/.exec(s);
    if (rm) { put(ctx, rm[1], x, base, size, weight, color, ls, fam); put(ctx, '₽', x + measure(ctx, rm[1], size, weight, ls, fam) + 0.06 * size, base, size, weight, color, ls, fam); return; }
    ctx.font = fnt(size, weight, fam);
    ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ls = ls || 0;
    if (!NOTEXT && !RAW) {
      var fx = fixInk(ctx, color, ctx.globalAlpha, [[x, base - size * 0.74, x + measure(ctx, s, size, weight, ls, fam), base + size * 0.02]], size, weight);
      if (fx) { color = fx; ctx.fillStyle = fx; ctx.globalAlpha = 1; }
    }
    /* чёрный текст в печати идёт только краской K: запоминаем рамки нейтральных тёмных надписей */
    if (CUR && CUR.kt && !NOTEXT && isDarkNeutral(color)) { var kb = bbox(ctx, x, base - size * 0.8, x + measure(ctx, s, size, weight, ls, fam), base + size * 0.25); CUR.kt.push(kb); }
    if (TXLOG && !NOLOG) { var tw = measure(ctx, s, size, weight, ls, fam), bq = bbox(ctx, x, base - size * 0.74, x + tw, base + size * 0.02); TXLOG.push({ large: PAIR3 || isLarge(ctx, size, weight), s: s, color: color, alpha: ctx.globalAlpha, size: size, x0: bq[0], y0: bq[1], x1: bq[2], y1: bq[3] }); }
    if (NOTEXT && !NOLOG) return;
    if (LS_NATIVE) { ctx.letterSpacing = ls + 'px'; ctx.fillText(s, x, base); ctx.letterSpacing = '0px'; return; }
    var cx = x;
    for (var i = 0; i < s.length; i++) {
      ctx.fillText(s[i], cx, base);
      var adv = ctx.measureText(s[i]).width;
      if (i + 1 < s.length) adv = ctx.measureText(s[i] + s[i + 1]).width - ctx.measureText(s[i + 1]).width;
      cx += adv + ls;
    }
  }
  /* неразрывные пробелы после коротких слов, между «до» и числом, перед ₽ */
  function nb(s) {
    s = s.replace(/(^|[\s«(\n])([A-Za-zА-Яа-яЁё]{1,3}) (?=\S)/g, '$1$2 ');
    s = s.replace(/(\d) (?=₽|%)/g, '$1 ');
    return s;
  }
  /* runs: [{s, w}] → строки [{toks:[{s,w}], width}] */
  function wrap(ctx, runs, maxW, size, ls) {
    var lines = [], cur = { toks: [], width: 0 }, tokens = [];
    runs.forEach(function (r) {
      nb(r.s).split('\n').forEach(function (para, pi) {
        if (pi > 0) tokens.push({ br: true });
        para.split(' ').forEach(function (word, wi, arr) {
          if (word === '') return;
          tokens.push({ s: word, w: r.w, sp: true });
        });
      });
    });
    tokens.forEach(function (t) {
      if (t.br) { lines.push(cur); cur = { toks: [], width: 0 }; return; }
      var ww = measure(ctx, t.s, size, t.w, ls), sw = measure(ctx, ' ', size, t.w, ls);
      var add = (cur.toks.length ? sw : 0) + ww;
      if (cur.toks.length && cur.width + add > maxW) { lines.push(cur); cur = { toks: [], width: 0 }; add = ww; }
      cur.toks.push({ s: t.s, w: t.w, sw: sw }); cur.width += add;
    });
    lines.push(cur);
    return lines;
  }
  /* блок текста; trim=true: высота по капители (как в дампе) */
  function textBlock(ctx, runs, x, y, o) {
    var size = o.size, lh = o.lh || 1.35, ls = (o.ls || 0) * size;
    if (typeof runs === 'string') runs = [{ s: runs, w: o.weight || 700 }];
    var lines = wrap(ctx, runs, o.w || 9999, size, ls);
    /* висячее слово: в последней строке многострочного абзаца не меньше двух слов, сужаем ширину, пока не выйдет (число строк не растёт) */
    if (lines.length > 1 && o.w && runs.every(function (r) { return r.s.indexOf('\n') < 0; })) {
      var nWords = function (ls0) { return ls0[ls0.length - 1].toks.map(function (t) { return t.s; }).join(' ').split(/[\s\u00A0]+/).length; };
      if (nWords(lines) < 2) for (var bw = o.w - 6; bw >= 0.7 * o.w; bw -= 6) { var l2 = wrap(ctx, runs, bw, size, ls); if (l2.length <= lines.length && nWords(l2) >= 2) { lines = l2; break; } }
    }
    var trim = o.trim !== false;
    var first = trim ? y + 0.72 * size : y + lh * size / 2 + 0.383 * size;
    var maxw = 0;
    lines.forEach(function (ln, i) {
      var base = first + i * lh * size;
      var lx = x;
      if (o.align === 'center') lx = x + ((o.w || ln.width) - ln.width) / 2;
      else if (o.align === 'right') lx = x + (o.w || ln.width) - ln.width;
      if (!o.measureOnly) {
        ctx.save(); if (o.alpha != null) ctx.globalAlpha = o.alpha;
        var lcol = o.color, lal = ctx.globalAlpha, fxl = fixInk(ctx, lcol, lal, [[lx, base - size * 0.74, lx + ln.width, base + size * 0.02]], size, (runs[0] && runs[0].w) || 700);
        if (fxl) { lcol = fxl; ctx.globalAlpha = 1; }
        RAW = true;
        ln.toks.forEach(function (t, ti) {
          put(ctx, t.s, lx, base, size, t.w, lcol, ls);
          lx += measure(ctx, t.s, size, t.w, ls) + t.sw;
        });
        RAW = false;
        ctx.restore();
      }
      maxw = Math.max(maxw, ln.width);
    });
    var h = trim ? 0.72 * size + (lines.length - 1) * lh * size : lines.length * lh * size;
    return { lines: lines, height: h, width: maxw, bottom: y + h };
  }
  /* одна строка по центру вертикали cy */
  function textMid(ctx, s, x, cy, size, weight, color, ls, align, fam) {
    var w = measure(ctx, s, size, weight, ls, fam);
    var lx = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
    put(ctx, s, lx, cy + 0.36 * size, size, weight, color, ls, fam);
    return w;
  }

  /* ---------- состояние ---------- */
  function normLink(s) {
    s = (s || '').trim();
    if (!s) return '';
    if (!/^[a-z][a-z0-9+.\-]*:/i.test(s)) s = 'https://' + s;
    return s;
  }
  function fmtNum(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
  function resolve(st) {
    var R = {};
    var demo = !(st.name && st.name.trim());
    R.demo = demo;
    R.name = demo ? 'Пекарня' : st.name.trim();
    R.cover = vis(st.cover) || (demo ? Poster.demoCover : null) || null;
    R.coverPos = st.coverPos || { x: 0.5, y: 0.5, zoom: 1 };
    function vis(cv) { if (!cv) return null; if (cv._vis == null) { try { var k = Math.min(1, 48 / Math.max(sizeOf(cv)[0], sizeOf(cv)[1])), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(sizeOf(cv)[0] * k)); c.height = Math.max(1, Math.round(sizeOf(cv)[1] * k)); var x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0, c.width, c.height); var d = x.getImageData(0, 0, c.width, c.height).data; cv._vis = false; for (var i = 3; i < d.length; i += 4) if (d[i] > 16) { cv._vis = true; break; } } catch (e) { cv._vis = true; } } return cv._vis ? cv : null; } /* целиком прозрачная картинка = её нет */
    R.logo = vis(st.logo); R.logoTone = st.logoTone || 'auto'; R.icon = vis(st.icon);
    R.bg = parseHex(st.bg) ? toHex(parseHex(st.bg)) : DEF_BG;
    R.acc = parseHex(st.accent) ? toHex(parseHex(st.accent)) : DEF_ACC;
    R.channel = st.channel || 'tg'; R.mainQr = st.mainQr || 'wallet';
    R.offer = st.offer || 'rub'; R.kind = st.kind === 'discount' ? 'discount' : 'cashback';
    var digits = String(st.rub == null ? '' : st.rub).replace(/\D/g, '');
    R.rubN = digits ? parseInt(digits, 10) : 300;
    R.rub = fmtNum(R.rubN);
    var p = String(st.pct == null ? '' : st.pct).replace(/[^\d.,]/g, '');
    R.pct = p || '10';
    R.sub = String(st.sub || '').replace(/\s+/g, ' ').trim() || 'На все товары';
    var oa = toOk(R.acc); R.accS = oa.C > 0.2 && !st.accentManual ? fromOk(oa.L, 0.2, oa.H) : R.acc;
    R.txt = parseHex(st.text) ? toHex(parseHex(st.text)) : R.acc;
    R.subEmpty = !String(st.sub || '').replace(/\s+/g, ' ').trim();
    R.accMan = !!st.accentManual; R.txtMan = !!st.textManual;
    R.spend = (st.spend == null || String(st.spend).trim() === '') ? '30' : String(st.spend).replace(/\D/g, '') || '0';
    R.spendOn = parseInt(R.spend, 10) > 0;
    R.chips = !!st.chips && R.offer !== 'pct';
    R.link1 = normLink(st.link1); R.link2 = normLink(st.link2);
    R.both = R.channel === 'both';
    R.screen = R.both ? (R.mainQr === 'tg' ? 'tg' : 'wallet') : (R.channel === 'tg' ? 'tg' : 'wallet'); /* телефон и карта на постере: от канала главного QR */
    R.kindWord = R.kind === 'discount' ? 'Скидка' : 'Кэшбек';
    R.kindAnd = R.kind === 'discount' ? 'и скидку' : 'и кэшбек';
    if (R.offer === 'pct') R.cardLabel = [R.kindWord, R.pct + '%'];
    else if (R.kind === 'discount' && R.offer === 'combo') R.cardLabel = ['Скидка', R.pct + '%'];
    else R.cardLabel = ['Бонусы', R.rub];
    return R;
  }

  /* ---------- логотип, обложка ---------- */
  function sizeOf(im) { return [im.naturalWidth || im.width, im.naturalHeight || im.height]; }
  function logoStats(cv) {
    if (cv._pt) return cv._pt;
    var w = sizeOf(cv)[0], h = sizeOf(cv)[1], k = Math.min(1, 64 / Math.max(w, h));
    var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    var x = c.getContext('2d'); x.drawImage(cv, 0, 0, c.width, c.height);
    var d = x.getImageData(0, 0, c.width, c.height).data, ls = [], mr = 0, mg = 0, mb = 0, n = 0, op = 0, tot = 0;
    for (var i = 0; i < d.length; i += 4) { tot++; if (d[i + 3] > 245) op++; if (d[i + 3] > 128) { ls.push(lumRgb([d[i], d[i + 1], d[i + 2]])); mr += d[i]; mg += d[i + 1]; mb += d[i + 2]; n++; } }
    var mean = n ? [mr / n, mg / n, mb / n] : [0, 0, 0], bk = {}, solid = 0, topN = 0;
    for (i = 0; i < d.length; i += 4) if (d[i + 3] > 240) { var kk = (d[i] >> 5) + ',' + (d[i + 1] >> 5) + ',' + (d[i + 2] >> 5); bk[kk] = (bk[kk] || 0) + 1; solid++; if (bk[kk] > topN) topN = bk[kk]; }
    var sd = solid > 20 && topN / solid < 0.92 ? 100 : 0;
    cv._pt = { lums: ls, tinted: {}, mean: toHex(mean), opaque: op / Math.max(1, tot) > 0.97, multi: sd > 70, cover: n / Math.max(1, tot) };
    return cv._pt;
  }
  /* одноцветный логотип с прозрачным фоном: только для такого работает «Цвет логотипа» */
  /* видимая часть логотипа без пустых полей файла */
  function logoBBox(cv) {
    if (cv._bb) return cv._bb;
    var sz = sizeOf(cv), k = Math.min(1, 256 / Math.max(sz[0], sz[1])), w = Math.max(1, Math.round(sz[0] * k)), h = Math.max(1, Math.round(sz[1] * k));
    var c = document.createElement('canvas'); c.width = w; c.height = h; var x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0, w, h);
    var d = x.getImageData(0, 0, w, h).data, x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (var yy = 0; yy < h; yy++) for (var xx = 0; xx < w; xx++) if (d[(yy * w + xx) * 4 + 3] > 24) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (yy < y0) y0 = yy; if (yy > y1) y1 = yy; }
    if (x1 < 0) return (cv._bb = [0, 0, sz[0], sz[1]]);
    var bx0 = Math.max(0, Math.floor(x0 / k)), by0 = Math.max(0, Math.floor(y0 / k)), bx1 = Math.min(sz[0], Math.ceil((x1 + 1) / k)), by1 = Math.min(sz[1], Math.ceil((y1 + 1) / k));
    return (cv._bb = [bx0, by0, bx1 - bx0, by1 - by0]);
  }
  function logoMono(cv) { if (!cv) return false; var st = logoStats(cv); return !st.opaque && !st.multi; }
  function logoAvgContrast(cv, under) {
    var ls = logoStats(cv).lums; if (!ls.length) return 21;
    var lu = lum(under), s = 0;
    for (var i = 0; i < ls.length; i++) s += (Math.max(ls[i], lu) + 0.05) / (Math.min(ls[i], lu) + 0.05);
    return s / ls.length;
  }
  /* двухтонный логотип: доля тонов, которых не видно на фоне, и подложка, на которой видны оба */
  function logoTwoTone(cv) {
    var st = logoStats(cv); if (st.p10 == null) { var a = st.lums.slice().sort(function (u, v) { return u - v; }); st.p10 = a.length ? a[Math.floor(a.length * 0.1)] : 0; st.p90 = a.length ? a[Math.floor(a.length * 0.9)] : 0; }
    return (st.p90 + 0.05) / (st.p10 + 0.05) > 3;
  }
  function logoHidden(cv, under) {
    var ls = logoStats(cv).lums; if (!ls.length) return 0;
    var lu = lum(under), n = 0; ls.forEach(function (l) { if ((Math.max(l, lu) + 0.05) / (Math.min(l, lu) + 0.05) < 2) n++; });
    return n / ls.length;
  }
  /* доля видимой площади логотипа, которая читается на фоне с контрастом не ниже 3 */
  function logoShare(cv, under) {
    var ls = logoStats(cv).lums; if (!ls.length) return 1;
    var lu = lum(under), n = 0; ls.forEach(function (l) { if ((Math.max(l, lu) + 0.05) / (Math.min(l, lu) + 0.05) >= 3) n++; });
    return n / ls.length;
  }
  /* светлые части логотипа, которых не видно на светлом фоне (контраст < 1.5): их доля от видимой площади */
  function logoHiddenLight(cv, under) {
    var ls = logoStats(cv).lums, lu = lum(under); if (!ls.length || lu <= 0.5) return 0;
    var n = 0; ls.forEach(function (l) { if (l > 0.5 && (Math.max(l, lu) + 0.05) / (Math.min(l, lu) + 0.05) < 1.5) n++; });
    return n / ls.length;
  }
  /* перекраска тоном: невидимые светлые части цветом заголовка, остальные тем же цветом с непрозрачностью 0.35 */
  function recolorLogo(cv, under, color) {
    var st = logoStats(cv), key = 'rc' + under + color; if (st.tinted[key]) return st.tinted[key];
    var sz = sizeOf(cv), c = document.createElement('canvas'); c.width = sz[0]; c.height = sz[1];
    var x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0);
    var img = x.getImageData(0, 0, c.width, c.height), d = img.data, col = parseHex(color), lu = lum(under);
    for (var i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      var l = lumRgb([d[i], d[i + 1], d[i + 2]]), hid = l > 0.5 && (Math.max(l, lu) + 0.05) / (Math.min(l, lu) + 0.05) < 1.5;
      d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; if (!hid) d[i + 3] = Math.round(d[i + 3] * 0.35);
    }
    x.putImageData(img, 0, 0); st.tinted[key] = c; return c;
  }
  function logoPlate(cv, under) {
    var st = logoStats(cv), ou = toOk(under), cands = ['#ffffff', INK];
    for (var L = 0.3; L <= 0.86; L += 0.04) cands.push(fromOk(L, Math.min(0.04, ou.C), ou.H));
    function sc(h) { var l = lum(h); return Math.min((Math.max(st.p10, l) + 0.05) / (Math.min(st.p10, l) + 0.05), (Math.max(st.p90, l) + 0.05) / (Math.min(st.p90, l) + 0.05)); }
    var best = cands[0], bs = sc(best);
    if (bs >= 3) return best;
    cands.forEach(function (h) { var k = sc(h); if (k > bs + 0.05) { bs = k; best = h; } });
    return best;
  }
  function tint(cv, color) {
    var st = logoStats(cv); if (st.tinted[color]) return st.tinted[color];
    var sz = sizeOf(cv), c = document.createElement('canvas'); c.width = sz[0]; c.height = sz[1];
    var x = c.getContext('2d'); x.drawImage(cv, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
    st.tinted[color] = c; return c;
  }
  /* лого или слово в боксе (contain). align: l | c | r */
  function drawLogo(C, box, under, align, o) {
    var ctx = C.ctx, R = C.R; o = o || {};
    var x = box[0], y = box[1], w = box[2], h = box[3];
    if (R.logo) {
      var bb = logoBBox(R.logo), sz = sizeOf(R.logo), ratio = sz[0] / sz[1], st = logoStats(R.logo);
      /* оптический размер как в v1 (по файлу целиком), выравнивание и возврат по видимой части без прозрачных полей */
      var wl = Math.min(w, align === 'c' && w / h > 3 ? 0.8 * w : w), dwF = Math.sqrt(0.9 * w * h * ratio), dhF;
      dwF = Math.min(dwF, wl, h * ratio); dhF = dwF / ratio; var k = dwF / sz[0], dw = bb[2] * k, dh = bb[3] * k;
      var dx = align === 'l' ? x : align === 'r' ? x + w - dw : x + (w - dw) / 2, dy = y + (h - dhF) / 2 + bb[1] * k;
      var src = R.logo, tone = logoMono(R.logo) ? R.logoTone : 'auto';
      if (tone === 'white') src = tint(R.logo, '#ffffff');
      else if (tone === 'black') src = tint(R.logo, INK);
      /* без подложки: родные цвета, если достаточно частей читается на фоне (>=35% площади) или силуэт стал бы пятном; иначе силуэт в цвет заголовка.
         Непрозрачный прямоугольный логотип рисуется как есть */
      var lcol = o.color ? readable(o.color, under, 3) : readable(st.mean, under, 3.2);
      if (tone === 'auto' && !st.opaque && logoHiddenLight(R.logo, under) >= 0.10) src = recolorLogo(R.logo, under, lcol);
      else if (tone === 'auto' && !st.opaque && logoShare(R.logo, under) < 0.35 && !(st.cover > 0.45 && (st.multi || logoTwoTone(R.logo)))) src = tint(R.logo, lcol);
      /* одноцветный логотип на тёмной подложке: мелкие подписи в его составе должны читаться, поэтому цвет подтягивается до контраста 9 */
      else if (tone === 'auto' && !st.opaque && logoMono(R.logo) && lum(under) < 0.05 && contrast(st.mean, under) >= 2 && contrast(st.mean, under) < 9) src = tint(R.logo, readable(st.mean, under, 9));
      ctx.imageSmoothingQuality = 'high';
      if (st.opaque) { ctx.save(); rr(ctx, dx, dy, dw, dh, dh * 0.08); ctx.clip(); ctx.drawImage(src, bb[0], bb[1], bb[2], bb[3], dx, dy, dw, dh); ctx.restore(); }
      else ctx.drawImage(src, bb[0], bb[1], bb[2], bb[3], dx, dy, dw, dh);
      rect('logo', dx, dy, dw, dh);
      return [dx, dy, dw, dh];
    }
    var name = R.name, lim = align === 'c' && w / h > 3 ? w * 0.8 : w, wls = 0.02;
    var words = name.split(' '), best = null;
    for (var n = 1; n <= Math.min(3, words.length); n++) {
      var ls2 = [], tgt = name.length / n, cur = '';
      words.forEach(function (wd) { if (cur && (cur + ' ' + wd).length > tgt * 1.15 && ls2.length < n - 1) { ls2.push(cur); cur = wd; } else cur = cur ? cur + ' ' + wd : wd; });
      ls2.push(cur);
      var base0 = Math.min((h / (n === 1 ? 1 : n * 1.08)) * (w / h > 3 && n === 1 ? 0.5 : 0.72), 400), mw = 0;
      ls2.forEach(function (t) { mw = Math.max(mw, measure(ctx, t, base0, 800, -wls * base0)); });
      var sz2 = base0 * Math.min(1, lim / mw);
      if (!best || sz2 > best.size * 1.12) best = { lines: ls2, size: sz2 };
    }
    var size = best.size, col = o.color || readable(R.acc, under, 3.5), lh2 = size * 1.08, tot = lh2 * (best.lines.length - 1), mx = 0;
    var wl = best.lines.map(function (t) { var m = measure(ctx, t, size, 800, -wls * size); mx = Math.max(mx, m); return m; });
    best.lines.forEach(function (t, i) {
      var lx = align === 'l' ? x : align === 'r' ? x + w - wl[i] : x + (w - wl[i]) / 2;
      put(ctx, t, lx, y + h / 2 - tot / 2 + i * lh2 + 0.36 * size, size, 800, col, -wls * size);
    });
    rect('logo', align === 'l' ? x : x + (w - mx) / 2, y, mx, h);
    return [align === 'l' ? x : x + (w - mx) / 2, y, mx, h];
  }
  /* авто-цвет текста карты: основной видимый цвет логотипа, как он нарисован на фоне карты (самый большой по площади цвет с контрастом >= 3 к фону);
     нет лидера (< 45% площади): белый или чёрный, что читается лучше. Непрозрачный прямоугольный логотип: цвет текста внутри него */
  var INK_CACHE = {};
  function cardInk(st, dbg) {
    var R = resolve(st), S = R.bg, wb = contrast('#ffffff', S) >= contrast(INK, S) ? '#ffffff' : INK;
    var man0 = MAN; MAN = [];
    var key = [S, R.logoTone, R.logo ? '' : R.name + R.acc].join('|'), box = R.logo ? (R.logo._ink || (R.logo._ink = {})) : INK_CACHE;
    if (box[key] && !dbg) { MAN = man0; return box[key]; }
    var W = 596, H = 187;
    function shot(fill) {
      var c = document.createElement('canvas'); c.width = W; c.height = H; var x = c.getContext('2d', { willReadFrequently: true });
      if (fill) { x.fillStyle = fill; x.fillRect(0, 0, W, H); }
      x.scale(4, 4); var r0 = RAW; RAW = true; try { drawLogo({ ctx: x, R: R }, [0, 0, 149, 46.6], S, 'l'); } finally { RAW = r0; }
      return x.getImageData(0, 0, W, H).data;
    }
    var share = 0, A = shot(null), B = shot(S), n = W * H, opaque = R.logo && logoStats(R.logo).opaque, out = wb;
    function q(r, g2, b) { return (r >> 5) * 64 + (g2 >> 5) * 8 + (b >> 5); }
    function leader(use, hasFg) {
      var bk = {}, tot = 0;
      for (var i = 0; i < n; i++) {
        if (!use(i)) continue;
        var o = i * 4, kk = q(B[o], B[o + 1], B[o + 2]), e = bk[kk] || (bk[kk] = { n: 0, ex: {} }), hx = (B[o] << 16) | (B[o + 1] << 8) | B[o + 2];
        e.n++; e.ex[hx] = (e.ex[hx] || 0) + 1; tot++;
      }
      if (!tot) return null;
      var best = null;
      Object.keys(bk).forEach(function (kk) {
        var e = bk[kk], bx = 0, bc = 0; Object.keys(e.ex).forEach(function (h) { if (e.ex[h] > bc) { bc = e.ex[h]; bx = +h; } });
        var hex = toHex([bx >> 16, (bx >> 8) & 255, bx & 255]);
        if (contrast(hex, S) >= 3 && (!best || e.n > best.n)) best = { n: e.n, hex: hex };
      });
      share = best ? best.n / tot : 0;
      return best && share >= 0.45 ? best.hex : null;
    }
    if (opaque) {
      /* заливка прямоугольника = самый частый цвет по краю; текст внутри = всё, что от неё заметно отличается */
      var xs = n, ys = 0, xe = -1, ye = -1, i2;
      for (i2 = 0; i2 < n; i2++) if (A[i2 * 4 + 3] > 200) { var px = i2 % W, py = (i2 / W) | 0; if (px < xs) xs = px; if (px > xe) xe = px; if (py > ye) ye = py; if (!ys || py < ys) ys = py; }
      if (xe > xs) {
        var eb = {};
        for (var xx = xs + 2; xx < xe - 2; xx++) [ys + 3, ye - 3].forEach(function (yy) { var o = (yy * W + xx) * 4, kk = q(B[o], B[o + 1], B[o + 2]); eb[kk] = (eb[kk] || 0) + 1; });
        var fk = null, fc = 0; Object.keys(eb).forEach(function (kk) { if (eb[kk] > fc) { fc = eb[kk]; fk = +kk; } });
        var fr = ((fk >> 6) << 5) + 16, fg2 = (((fk >> 3) & 7) << 5) + 16, fb = ((fk & 7) << 5) + 16;
        out = leader(function (i) { var o = i * 4; return A[o + 3] > 200 && Math.abs(B[o] - fr) + Math.abs(B[o + 1] - fg2) + Math.abs(B[o + 2] - fb) > 110; }) || wb;
      }
    } else {
      out = leader(function (i) { return A[i * 4 + 3] >= 230; }) || (function () { var m = 0; for (var i = 0; i < n; i++) if (A[i * 4 + 3] >= 60) m++; return m > 40 ? leader(function (i) { return A[i * 4 + 3] >= 60; }) : null; })() || wb;
    }
    /* почти белый нейтральный (кремовый, серебристый) считается белым */
    var oo = toOk(out); if (oo.C < 0.045 && oo.L > 0.8) out = '#ffffff';
    out = out.toUpperCase(); box[key] = out;
    MAN = man0;
    return dbg ? { hex: out, share: Math.round(share * 100) / 100 } : out;
  }
  /* мелкий исходник на печати: увеличиваем ступенями ×2 с high-сглаживанием, без квадратных пикселей */
  var upCache = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  function stepUp(im, tw) {
    var sz = sizeOf(im);
    if (!(tw > sz[0] * 1.25) || !g.document) return im;
    tw = Math.min(Math.ceil(tw), 4096);
    var hit = upCache && upCache.get(im); if (hit && hit.w >= tw) return hit.c;
    var cur = im, cw = sz[0], ch = sz[1], ar = ch / cw;
    while (cw < tw) {
      var nw = Math.min(tw, cw * 2), c = document.createElement('canvas'); c.width = Math.round(nw); c.height = Math.round(nw * ar);
      var x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(cur, 0, 0, c.width, c.height);
      cur = c; cw = c.width;
    }
    if (upCache) upCache.set(im, { w: tw, c: cur });
    return cur;
  }
  function drawCoverImg(ctx, im, x, y, w, h, pos) {
    var sz = sizeOf(im), k = Math.max(w / sz[0], h / sz[1]) * Math.max(1, pos.zoom || 1);
    var dw = sz[0] * k, dh = sz[1] * k;
    ctx.imageSmoothingQuality = 'high';
    var tm = ctx.getTransform(); im = stepUp(im, dw * Math.abs(tm.a));
    ctx.drawImage(im, x + (w - dw) * (pos.x == null ? 0.5 : pos.x), y + (h - dh) * (pos.y == null ? 0.5 : pos.y), dw, dh);
  }
  /* обложка в прямоугольнике; без картинки: фон bg + лого по центру */
  /* клип по целым пикселям холста */
  function pixClip(ctx, x, y, w, h) {
    var tm = ctx.getTransform();
    var X0 = Math.round(tm.a * x + tm.e), Y0 = Math.round(tm.d * y + tm.f), X1 = Math.round(tm.a * (x + w) + tm.e), Y1 = Math.round(tm.d * (y + h) + tm.f);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.beginPath(); ctx.rect(X0, Y0, X1 - X0, Y1 - Y0); ctx.clip(); ctx.setTransform(tm);
  }
  function drawCover(C, x, y, w, h, radii, o) {
    var ctx = C.ctx, R = C.R; o = o || {};
    rect('cover', x, y, w, h, 'big');
    ctx.save();
    if (radii) { rr(ctx, x, y, w, h, radii); ctx.clip(); } else { pixClip(ctx, x, y, w, h); }
    if (R.cover) { ctx.fillStyle = o.fill || R.bg; ctx.fillRect(x, y, w, h); drawCoverImg(ctx, R.cover, x, y, w, h, R.coverPos); }
    else if (o.noLogo) { ctx.fillStyle = o.fill || R.bg; ctx.fillRect(x, y, w, h); }
    else {
      var cf = o.fill || R.bg; ctx.fillStyle = cf; ctx.fillRect(x, y, w, h);
      var ob = toOk(cf), tone = fromOk(Math.max(0, Math.min(1, ob.L + (ob.L > 0.55 ? -0.07 : 0.07))), ob.C, ob.H);
      var glow = ctx.createRadialGradient(x + w * 0.5, y - h * 0.1, 0, x + w * 0.5, y - h * 0.1, Math.max(w, h) * 0.8);
      glow.addColorStop(0, rgba(ob.L > 0.55 ? '#ffffff' : '#ffffff', ob.L > 0.55 ? 0.14 : 0.05)); glow.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = glow; ctx.fillRect(x, y, w, h);
      if (R.logo) { var ls = sizeOf(R.logo); if (ls[0] / ls[1] > 1.6) ls = null; }
      if (R.logo && ls) { var kk = h * 1.5 / Math.max(ls[0], ls[1]); ctx.save(); ctx.globalAlpha = 1; ctx.drawImage(tint(R.logo, tone), x + w - ls[0] * kk * 0.55, y + h * 0.5 - ls[1] * kk / 2, ls[0] * kk, ls[1] * kk); ctx.restore(); }
      else if (!R.logo) { var ch0 = R.name.charAt(0).toUpperCase(), fs0 = h * 1.7; RAW = true; NOLOG = true; put(ctx, ch0, x + w - measure(ctx, ch0, fs0, 800, 0) * 0.62, y + h * 0.5 + 0.36 * fs0, fs0, 800, tone, 0); RAW = false; NOLOG = false; }
      var bw = Math.min(w * 0.62, h * 2.4), bh = h * 0.42;
      if (!o.noLogo) drawLogo(C, [x + (w - bw) / 2, y + (h - bh) / 2, bw, bh], o.fill || R.bg, 'c');
    }
    ctx.restore();
  }

  /* ---------- QR ---------- */
  /* квадратная пуш-иконка: своя (cover по центру) или первая буква на цвете bg */
  function drawIconSq(ctx, R, x, y, s, r) {
    fillRR(ctx, x, y, s, s, r, R.bg);
    ctx.save(); rr(ctx, x, y, s, s, r); ctx.clip();
    if (R.icon) drawCoverImg(ctx, R.icon, x, y, s, s, { x: 0.5, y: 0.5, zoom: 1 });
    else { RAW = true; textMid(ctx, R.name.charAt(0).toUpperCase(), x + s / 2, y + s / 2, s * 0.6, 800, onFill(R.bg), 0, 'center'); RAW = false; }
    ctx.restore();
  }
  var qrCache = {};
  function qrModules(text) {
    if (qrCache[text]) return qrCache[text];
    var q = g.qrcode(0, 'H'); q.addData(text, 'Byte'); q.make();
    var n = q.getModuleCount(), m = [];
    for (var r = 0; r < n; r++) { m.push([]); for (var c = 0; c < n; c++) m[r].push(q.isDark(r, c)); }
    qrCache[text] = m; return m;
  }
  /* вид QR: форма модулей и угловых меток (square | round | dot), цвета. Дизайн ставится правкой QR_STYLE */
  var QR_STYLE = { module: 'col', finder: 'ringx', color: '#000000', finderColor: null };
  var QR_ICON = { side: 0.27, field: 0.31 };
  var QR_CROSS = 'M3,5.1l0.4,0.4C3.7,5.8,4.1,6,4.5,6h0C5.3,6,6,5.3,6,4.5v0c0-0.4-0.2-0.8-0.4-1.1L5.1,3l0.4-0.4 C5.8,2.3,6,1.9,6,1.5v0C6,0.7,5.3,0,4.5,0h0C4.1,0,3.7,0.2,3.4,0.4L3,0.9L2.6,0.4C2.3,0.2,1.9,0,1.5,0h0C0.7,0,0,0.7,0,1.5v0 c0,0.4,0.2,0.8,0.4,1.1L0.9,3L0.4,3.4C0.2,3.7,0,4.1,0,4.5v0C0,5.3,0.7,6,1.5,6h0c0.4,0,0.8-0.2,1.1-0.4L3,5.1z';
  function rrPath(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    if (r <= 0) { ctx.rect(x, y, w, h); return; }
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function drawQrModules(ctx, m, ox, oy, cell, st) {
    var n = m.length, fcol = st.finderColor || st.color;
    function isFinder(r, c) { return (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7); }
    function shape(x, y, s, kind) {
      if (kind === 'dot') { ctx.moveTo(x + s, y + s / 2); ctx.arc(x + s / 2, y + s / 2, s / 2, 0, Math.PI * 2); }
      else if (kind === 'round') rrPath(ctx, x, y, s, s, s * 0.3);
      else ctx.rect(x, y, s, s);
    }
    ctx.save(); ctx.fillStyle = st.color; ctx.beginPath();
    function live(r, c) { return m[r][c] && !isFinder(r, c) && !(st.skip && st.skip(r, c)); }
    if (st.module === 'col') {
      /* вертикальные соседи сливаются в один столбик 5/6 модуля с полукруглыми торцами; по горизонтали не сливаются */
      var wd = cell * 5 / 6, mg = cell / 12;
      for (var c0 = 0; c0 < n; c0++) for (var r0 = 0; r0 < n; r0++) {
        if (!live(r0, c0)) continue;
        var r1 = r0; while (r1 + 1 < n && live(r1 + 1, c0)) r1++;
        rrPath(ctx, ox + c0 * cell + mg, oy + r0 * cell + mg, wd, (r1 - r0 + 1) * cell - 2 * mg, wd / 2);
        r0 = r1;
      }
    } else {
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (live(r, c)) shape(ox + c * cell, oy + r * cell, cell, st.module);
    }
    ctx.fill();
    ctx.fillStyle = fcol;
    if (st.finder === 'ringx') {
      var cross = new Path2D(QR_CROSS);
      [[0, 0], [0, n - 7], [n - 7, 0]].forEach(function (f) {
        var x = ox + f[1] * cell, y = oy + f[0] * cell;
        ctx.beginPath(); ctx.arc(x + 3.5 * cell, y + 3.5 * cell, 3.5 * cell, 0, Math.PI * 2); ctx.arc(x + 3.5 * cell, y + 3.5 * cell, 2.5 * cell, 0, Math.PI * 2, true); ctx.fill('evenodd');
        ctx.save(); ctx.translate(x + 2 * cell, y + 2 * cell); ctx.scale(cell / 2, cell / 2); ctx.fill(cross); ctx.restore();
      });
    } else if (st.finder === 'square') {
      ctx.beginPath();
      for (var r2 = 0; r2 < n; r2++) for (var c2 = 0; c2 < n; c2++) if (m[r2][c2] && isFinder(r2, c2)) ctx.rect(ox + c2 * cell, oy + r2 * cell, cell, cell);
      ctx.fill();
    } else {
      [[0, 0], [0, n - 7], [n - 7, 0]].forEach(function (f) {
        var x = ox + f[1] * cell, y = oy + f[0] * cell;
        ctx.beginPath();
        if (st.finder === 'dot') { ctx.arc(x + 3.5 * cell, y + 3.5 * cell, 3.5 * cell, 0, Math.PI * 2); ctx.arc(x + 3.5 * cell, y + 3.5 * cell, 2.5 * cell, 0, Math.PI * 2, true); ctx.fill('evenodd'); ctx.beginPath(); ctx.arc(x + 3.5 * cell, y + 3.5 * cell, 1.5 * cell, 0, Math.PI * 2); ctx.fill(); }
        else {
          var k = st.finder === 'round' ? 1.6 : 0;
          rrPath(ctx, x, y, 7 * cell, 7 * cell, k * cell); rrPath(ctx, x + cell, y + cell, 5 * cell, 5 * cell, Math.max(0, k - 1) * cell); ctx.fill('evenodd');
          ctx.beginPath(); rrPath(ctx, x + 2 * cell, y + 2 * cell, 3 * cell, 3 * cell, k ? 0.8 * cell : 0); ctx.fill();
        }
      });
    }
    ctx.restore();
  }
  /* обводка белой плашки QR: нужна, если плашка почти не отличается от подложки под ней (контраст < 1.15). Цвет: бренд (R.bg), иначе цвет заголовков, иначе нейтральный серый */
  function qrEdgeCol(R, want, under) {
    if (!under) return want;
    var cs = [want, R.bg, R.accS || R.acc];
    for (var i = 0; i < cs.length; i++) if (cs[i] && contrast(cs[i], under) >= 1.3) return cs[i];
    return '#C9CCD1';
  }
  function qrNeedEdge(under) { return !!under && contrast('#ffffff', under) < 1.15; }
  function qrEdgeW(size) { return Math.max(3, size * 4 / 683); }
  /* отдельно рисуемая белая плашка: заливка, при слиянии с подложкой обводка внутрь, концентричная меткам */
  function plateRR(C, x, y, w, h, r, under) {
    var ctx = C.ctx; fillRR(ctx, x, y, w, h, r, '#ffffff'); if (C.plates) C.plates.push({ x: x, y: y, w: w, h: h, r: r, under: under });
    if (!qrNeedEdge(under)) return;
    var bw = qrEdgeW(Math.min(w, h)); rr(ctx, x + bw / 2, y + bw / 2, w - bw, h - bw, r - bw / 2); ctx.lineWidth = bw; ctx.strokeStyle = qrEdgeCol(C.R, C.R.bg, under); ctx.stroke();
  }
  /* белая карточка, модули векторно, поле 4 модуля, иконка в центре. o.under: подложка под плашкой (из макета) */
  
  function drawQr(C, link, x, y, size, o) {
    var ctx = C.ctx, R = C.R; o = o || {};
    var placeholder = !link, text = link || 'https://example.com';
    var m = qrModules(text), n = m.length, bare = !!o.bare, cell = bare ? size / n : size / (n + 8), ox = bare ? x : x + 4 * cell, oy = bare ? y : y + 4 * cell;
    ctx.save();
    if (placeholder) ctx.globalAlpha = 0.25;
    /* bare: без карточки и поля, size = видимый код; тихую зону в 4 модуля даёт белый лист вокруг */
    /* плашка концентрична угловым меткам: поле 4 модуля + радиус метки 3.5 модуля */
    var pr = 7.5 * cell;
    if (!bare) { fillRR(ctx, x, y, size, size, pr, '#ffffff'); if (C.plates) C.plates.push({ x: x, y: y, w: size, h: size, r: pr, under: o.under }); }
    var edge = null, ebw = o.bw;
    if (!bare) { if (o.border) edge = qrEdgeCol(R, o.border, o.under); else if (qrNeedEdge(o.under)) { edge = qrEdgeCol(R, R.bg, o.under); ebw = qrEdgeW(size); } }
    if (edge && !bare) { rr(ctx, x + ebw / 2, y + ebw / 2, size - ebw, size - ebw, pr - ebw / 2); ctx.lineWidth = ebw; ctx.strokeStyle = edge; ctx.stroke(); }
    /* иконка: 20% ширины кода, скругление 18% стороны; белое поле до 24% кода, модули под ним убираются целиком */
    var N = n * cell, ic = N * QR_ICON.side, icx = ox + N / 2 - ic / 2, icy = oy + N / 2 - ic / 2, fld = N * QR_ICON.field, fx0 = ox + N / 2 - fld / 2, fy0 = oy + N / 2 - fld / 2;
    drawQrModules(ctx, m, ox, oy, cell, Object.assign({}, QR_STYLE, {
      skip: function (r, c) { var px = ox + c * cell, py = oy + r * cell; return px + cell > fx0 + 0.01 && px < fx0 + fld - 0.01 && py + cell > fy0 + 0.01 && py < fy0 + fld - 0.01; }
    }));
    drawIconSq(ctx, R, icx, icy, ic, ic * 0.18);
    ctx.restore();
    var zp = bare ? 4 * cell : 0;
    C.zones.push({ x: x - zp, y: y - zp, w: size + 2 * zp, h: size + 2 * zp, link: placeholder ? '' : link });
    if (C.qrs) C.qrs.push({ r: [x, y, size, size], ic: [icx, icy, ic, ic] });
  }

  /* ---------- плашка-стрелка «+300 ₽» ---------- */
  function chipSize(ctx, amt, k) {
    var f = 32.5 * k;
    return 9.4 * k + 20 * k + measure(ctx, '+', f, 700) + measure(ctx, amt, f, 700) + measure(ctx, '₽', f, 700) + 5.4 * k;
  }
  function drawChip(C, x, cy, amt, k, fill, ink) {
    var ctx = C.ctx, f = 32.5 * k, h = 43 * k, ax = 15.4 * k, ay = 15.35 * k, gap = 2.7 * k;
    var wp = measure(ctx, '+', f, 700), wn = measure(ctx, amt, f, 700), wr = measure(ctx, '₽', f, 700);
    var cx = x + 9.4 * k, cw = 20 * k + wp + wn + wr + 2 * gap;
    ctx.save();
    ctx.fillStyle = fill; ctx.strokeStyle = fill; ctx.lineJoin = 'round'; ctx.lineWidth = 3 * k;
    ctx.beginPath(); ctx.moveTo(x + 1.5 * k, cy); ctx.lineTo(x + ax, cy - ay + 2 * k); ctx.lineTo(x + ax, cy + ay - 2 * k); ctx.closePath(); ctx.fill(); ctx.stroke();
    fillRR(ctx, cx, cy - h / 2, cw, h, 12.3 * k, fill);
    var tx = cx + 10 * k;
    put(ctx, '+', tx, cy + 0.36 * f, f, 700, ink); tx += wp + gap;
    put(ctx, amt, tx, cy + 0.36 * f, f, 700, ink); tx += wn + gap;
    put(ctx, '₽', tx, cy + 0.36 * f, f, 700, ink);
    ctx.restore();
    return 9.4 * k + cw;
  }

  /* ---------- штрихкод ---------- */
  function drawBarcode(ctx, x, y, w, h, seed) {
    var s = 7; for (var i = 0; i < seed.length; i++) s = (s * 31 + seed.charCodeAt(i)) % 9973;
    var bars = [], tot = 0;
    for (i = 0; i < 64; i++) { s = (s * 1103 + 12345) % 65536; var u = 1 + (s % 3); bars.push(u); tot += u * 2; }
    var k = w / tot, cx = x; ctx.fillStyle = '#000';
    for (i = 0; i < bars.length; i++) { ctx.fillRect(cx, y, bars[i] * k, h); cx += bars[i] * k * 2; }
  }

  /* ---------- телефон ---------- */
  function statusIcons(ctx, rx, cy, col) {
    ctx.save(); ctx.fillStyle = col; ctx.strokeStyle = col;
    /* батарея */
    var bx = rx - 30; ctx.globalAlpha = 0.4; ctx.lineWidth = 1.6; rr(ctx, bx, cy - 6.5, 30, 14, 4.5); ctx.stroke();
    ctx.globalAlpha = 1; fillRR(ctx, bx + 2.4, cy - 4.1, 25, 9.2, 2.6, col);
    ctx.globalAlpha = 0.45; ctx.fillRect(bx + 31.2, cy - 2.6, 1.8, 6); ctx.globalAlpha = 1;
    /* wifi */
    var wx = bx - 17, wy = cy + 6;
    for (var i = 0; i < 3; i++) { ctx.beginPath(); ctx.lineWidth = 2.3; ctx.lineCap = 'round'; var rad = 4 + i * 5; ctx.arc(wx, wy, rad, -Math.PI * 0.75, -Math.PI * 0.25); if (i) ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(wx, wy); ctx.arc(wx, wy, 4.2, -Math.PI * 0.75, -Math.PI * 0.25); ctx.closePath(); ctx.fill();
    /* сеть */
    var sx = wx - 32;
    for (i = 0; i < 4; i++) fillRR(ctx, sx + i * 5.7, cy + 6 - (3.5 + i * 3), 3.6, 3.5 + i * 3, 1.1, col);
    ctx.restore();
  }
  /* карта-пас как в Wallet: шапка с логотипом, подпись и значение справа, баннер, владелец, место под код. Геометрия в единицах холста.
     o: x y w h r label | logo[x,y,w,h] | banner[y,h] | rx y1 y2 (правый край и центры строк подписи) | ox oy1 oy2 (владелец) | s1 s2 (кегли) | plate() */
  function drawPass(C, o) {
    var ctx = C.ctx, R = C.R, S = R.bg, I = readable(R.acc, S), T = cardTxt(R, S);
    fillRR(ctx, o.x, o.y, o.w, o.h, o.r, S); part('pcard', o.label, o.x, o.y, o.w, o.h);
    if (o.clip) { ctx.save(); rr(ctx, o.x, o.y, o.w, o.h, o.r); ctx.clip(); }
    drawLogo(C, o.logo, S, 'l');
    if (o.clip) ctx.restore();
    drawCover(C, o.x, o.banner[0], o.w, o.banner[1], 0, { noLogo: true });
    var raw0 = RAW; RAW = true; /* текст карты рисуется ровно выбранным цветом, без подгонки по пикселям */
    textMid(ctx, R.cardLabel[0].toUpperCase(), o.rx1 == null ? o.rx : o.rx1, o.y1, o.s1, 600, T, 0.01 * o.s1, 'right');
    textMid(ctx, R.cardLabel[1], o.rx, o.y2, o.s2, 500, T, -0.02 * o.s2, 'right');
    textMid(ctx, 'ВЛАДЕЛЕЦ', o.ox1 == null ? o.ox : o.ox1, o.oy1, o.s1, 600, T, 0.01 * o.s1, 'left');
    ctx.save(); ctx.globalAlpha = 1; textMid(ctx, 'Анна Иванова', o.ox, o.oy2, o.s2, 500, T, -0.02 * o.s2, 'left'); ctx.restore();
    RAW = raw0;
    o.plate();
  }
  function screenWallet(C) {
    var ctx = C.ctx;
    ctx.fillStyle = '#F2F2F7'; ctx.fillRect(0, 0, 520, 1050);
    textMid(ctx, '9:41', 102, 52.9, 19, 600, '#000', 0, 'center', SERIF);
    statusIcons(ctx, 450, 52.9, '#000');
    textMid(ctx, 'Готово', 45, 103.4, 18.5, 600, '#000', 0, 'left', SERIF);
    ctx.save(); ctx.strokeStyle = '#2d2c29'; ctx.lineWidth = 1.9; ctx.beginPath(); ctx.arc(451, 103.4, 12, 0, 7); ctx.stroke(); ctx.fillStyle = '#2d2c29';
    [-5.2, 0, 5.2].forEach(function (d) { ctx.beginPath(); ctx.arc(451 + d, 103.4, 1.5, 0, 7); ctx.fill(); }); ctx.restore();
    /* карта */
    var cx = 42.2, cy = 143.9, cw = 425, ch = 593;
    drawPass(C, {
      x: cx, y: cy, w: cw, h: ch, r: 12, label: 'Карта в телефоне', logo: [cx + 10.4, cy + 14.5, 149, 46.6], banner: [209.1, 163],
      rx: cx + cw - 17, y1: 163.1, y2: 186.5, ox: cx + 16.4, oy1: 396.4, oy2: 423.1, s1: 13.5, s2: 19.7,
      plate: function () {
        fillRR(ctx, 149.6, 523.4, 211, 151, 18, '#ffffff');
        drawBarcode(ctx, 167, 543, 176, 76, '00400045');
        textMid(ctx, '00400045', 255, 646, 12.5, 600, '#212121', 0, 'center');
      }
    });
    fillRR(ctx, 256 - 78, 1010, 156, 6, 3, '#111');
  }
  function iconTab(ctx, k, cx, cy, col) {
    ctx.save(); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1.8; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (k === 0) { rr(ctx, cx - 10, cy - 7.5, 20, 15, 2.5); ctx.stroke(); ctx.fillRect(cx - 10, cy - 3, 20, 2.4); }
    else if (k === 1) { ctx.beginPath(); ctx.arc(cx, cy, 10, 0, 7); ctx.stroke(); ctx.fillRect(cx - 0.9, cy - 1, 1.8, 6); ctx.beginPath(); ctx.arc(cx, cy - 4.5, 1.2, 0, 7); ctx.fill(); }
    else if (k === 2) { ctx.beginPath(); for (var i = 0; i < 5; i++) { var a = -Math.PI / 2 + i * 2 * Math.PI / 5, b = a + Math.PI / 5; ctx.lineTo(cx + Math.cos(a) * 10.5, cy + Math.sin(a) * 10.5); ctx.lineTo(cx + Math.cos(b) * 4.6, cy + Math.sin(b) * 4.6); } ctx.closePath(); ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(cx, cy - 4.5, 4.6, 0, 7); ctx.stroke(); ctx.beginPath(); ctx.arc(cx, cy + 10, 8.5, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
    ctx.restore();
  }
  function walletGlyph(ctx, x, y, w) {
    var k = w / 37.3; ctx.save(); ctx.translate(x, y); ctx.scale(k, k);
    fillRR(ctx, 0, 0, 37.3, 27.4, 4, '#d3d1c8');
    [['#319dcc', 1.5], ['#fdb921', 4.6], ['#71bf49', 7.8], ['#f37163', 10.9]].forEach(function (c) { fillRR(ctx, 1.6, c[1], 34.2, 14, 3, c[0]); });
    fillRR(ctx, 0, 13.9, 37.3, 13.5, 4, '#d3d1c8'); ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.fillRect(0, 13.9, 37.3, 2);
    ctx.restore();
  }
  /* карта как в Telegram: скруглённая, баннер сверху, белая плашка со штрихкодом слева снизу, подпись и значение справа. Геометрия в единицах холста */
  function drawTgCard(C, o) {
    var ctx = C.ctx, R = C.R, S = R.bg, I = readable(R.acc, S), T = cardTxt(R, S);
    if (o.shadow) { ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.12)'; ctx.shadowBlur = 23; fillRR(ctx, o.x, o.y, o.w, o.h, o.r, S); ctx.restore(); }
    else if (o.fill) { ctx.save(); ctx.beginPath(); ctx.rect(o.x - 2, o.y + o.cover - 1, o.w + 4, o.h + 4); ctx.clip(); fillRR(ctx, o.x, o.y, o.w, o.h, o.r, S); ctx.restore(); }
    else fillRR(ctx, o.x, o.y, o.w, o.h, o.r, S);
    part('pcard', o.label, o.x, o.y, o.w, o.h);
    drawCover(C, o.x, o.y, o.w, o.cover, [o.r, o.r, 0, 0], o.fill ? { noLogo: o.noLogo, fill: o.fill } : { noLogo: o.noLogo });
    fillRR(ctx, o.plate[0], o.plate[1], o.plate[2], o.plate[3], o.plate[4], '#fff');
    drawBarcode(ctx, o.bar[0], o.bar[1], o.bar[2], o.bar[3], '00400045');
    textMid(ctx, '00400045', o.code[0], o.code[1], o.code[2], 600, '#212121', 0, 'center');
    var raw0 = RAW; RAW = true;
    textMid(ctx, R.cardLabel[0].toUpperCase(), o.lab[0], o.lab[1], o.lab[2], 600, T, o.lab[3], 'left');
    textMid(ctx, R.cardLabel[1], o.val[0], o.val[1], o.val[2], 700, T, o.val[3], 'left');
    RAW = raw0;
  }
  function screenTG(C) {
    var ctx = C.ctx, R = C.R, S = R.bg, I = readable(R.acc, S), T = cardTxt(R, S);
    ctx.save(); ctx.translate(-582, -450.2);
    ctx.fillStyle = '#000'; ctx.fillRect(590, 455, 500, 1050);
    fillRR(ctx, 617.3, 539.5, 434.7, 20, [11.7, 11.7, 0, 0], 'rgba(203,211,255,.6)');
    fillRR(ctx, 605, 549.8, 463.2, 960, [11.7, 11.7, 0, 0], '#ffffff');
    textMid(ctx, '9:41', 684, 506, 19, 600, '#fff', 0, 'center', SERIF);
    statusIcons(ctx, 1033, 506, '#fff');
    textMid(ctx, 'Готово', 628.3, 585, 17.5, 500, '#2d2c29', -0.01 * 17.5, 'left', SERIF);
    var nsz = Math.min(19.7, 19.7 * 190 / Math.max(190, measure(ctx, R.name, 19.7, 600, 0, SERIF)));
    textMid(ctx, R.name, 837, 579.4, nsz, 600, '#000', 0, 'center', SERIF);
    textMid(ctx, 'бот', 837, 597, 16, 400, '#989898', 0, 'center', SERIF);
    ctx.strokeStyle = '#2d2c29'; ctx.lineWidth = 1.9; ctx.beginPath(); ctx.arc(1033, 585, 11.6, 0, 7); ctx.stroke(); ctx.fillStyle = '#2d2c29';
    [-5, 0, 5].forEach(function (d) { ctx.beginPath(); ctx.arc(1033 + d, 585, 1.5, 0, 7); ctx.fill(); });
    ctx.fillStyle = '#e6e6e6'; ctx.fillRect(605, 689, 463.2, 1.4);
    for (var i = 0; i < 4; i++) iconTab(ctx, i, 680.4 + i * 104.2, 660, i === 0 ? '#1a1a1a' : '#8a8a8e');
    ctx.fillStyle = '#1a1a1a'; ctx.fillRect(628.3, 687.6, 104.2, 2.4);
    /* карта */
    drawTgCard(C, {
      x: 639.9, y: 724.9, w: 393.3, h: 309, r: 38.9, label: 'Карта в телефоне', shadow: true, cover: 151, noLogo: true,
      plate: [659.3, 895.3, 165.6, 119.1, 19.4], bar: [675.5, 911.5, 133.2, 64.8], code: [742, 989.7, 14.7], lab: [848.2, 968, 14, 0.14], val: [848.2, 991, 21, -0.04 * 21]
    });
    textMid(ctx, 'Информация', 639.9, 1085, 15.5, 700, '#1a1a1a', 0, 'left');
    ctx.fillStyle = '#e3e3e3'; ctx.fillRect(639.9, 1106, 393.3, 1.3);
    var bon = R.cardLabel[0] === 'Бонусы' ? 'Доступно бонусов: ' + R.rub : (R.kind === 'discount' ? 'Скидка: ' + R.pct + '%' : 'Кэшбек: ' + R.pct + '%');
    textMid(ctx, 'Номер карты: 00400045', 639.9, 1133.5, 16.3, 400, '#1a1a1a', 0, 'left');
    textMid(ctx, bon, 639.9, 1161.3, 16.3, 400, '#1a1a1a', 0, 'left');
    textMid(ctx, 'Сумма покупок: 0', 639.9, 1189.1, 16.3, 400, '#1a1a1a', 0, 'left');
    fillRR(ctx, 639.9, 1381.8, 393.3, 51.3, 11.65, '#1a1a1a'); rr(ctx, 639.9, 1381.8, 393.3, 51.3, 11.65); ctx.strokeStyle = '#b1b3b6'; ctx.lineWidth = 2; ctx.stroke();
    walletGlyph(ctx, 768, 1393.7, 37.3);
    textMid(ctx, 'Добавить в', 811.1, 1399.3, 12.8, 500, '#fff', 0, 'left');
    textMid(ctx, 'Apple Wallet', 811.1, 1413.5, 16.3, 400, '#fff', 0, 'left');
    ctx.restore();
    fillRR(ctx, 256 - 78, 1012, 156, 6, 3, '#111');
  }
  /* телефон: x,y,w. Единицы дампа: Component 2 = 510 x 1043.5 */
  function drawPhone(C, x, y, w, kind) { part('phone', 'Телефон', x + 3.6 * w / 510, y + 2.4 * w / 510, 505.2 * w / 510, 1040.1 * w / 510); C.weak = true; try { return drawPhoneReal(C, x, y, w, kind); } finally { C.weak = false; } }
  function drawPhoneReal(C, x, y, w, kind) {
    var ctx = C.ctx, s = w / 510;
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    var bx = 3.6, by = 2.4, bw = 505.2, bh = 1040.1, br = 79.5, sx = 24, sy = 15, sw = 464.4, sh = 1015, sr = 62;
    /* экран */
    ctx.save(); rr(ctx, sx, sy, sw, sh, sr); ctx.clip();
    var saveR = C.R; C.R = kind === 'tg' ? (C.RT || saveR) : (C.RW || saveR);
    try { if (kind === 'tg') screenTG(C); else screenWallet(C); } finally { C.R = saveR; }
    ctx.restore();
    /* безель */
    ctx.save(); ctx.beginPath(); ctx.fillStyle = '#000';
    rr(ctx, bx, by, bw, bh, br); var p1 = new Path2D(); // внешняя
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    pathRR(ctx, bx, by, bw, bh, br); pathRR(ctx, sx, sy, sw, sh, sr);
    ctx.fillStyle = '#000'; ctx.fill('evenodd');
    ctx.restore();
    rr(ctx, bx, by, bw, bh, br); ctx.strokeStyle = '#272727'; ctx.lineWidth = 1.2; ctx.stroke();
    /* остров */
    fillRR(ctx, 179.4, 34.4, 149.9, 42.7, 21.3, '#000');
    ctx.beginPath(); ctx.arc(303.4, 56, 10.6, 0, 7); ctx.fillStyle = '#0a0a0a'; ctx.fill();
    var rg = ctx.createRadialGradient(303.4, 56, 0, 303.4, 56, 5.8); rg.addColorStop(0, '#375f90'); rg.addColorStop(.6, '#1f3a58'); rg.addColorStop(1, '#081a32');
    ctx.beginPath(); ctx.arc(303.4, 56, 5.8, 0, 7); ctx.fillStyle = rg; ctx.globalAlpha = .75; ctx.fill(); ctx.globalAlpha = 1;
    /* титановая рамка */
    var tg = lgrad(ctx, 0, 0, 0, bh, [[0, '#b3b8b8'], [.2, '#989d9d'], [.51, '#7b7d7f'], [1, '#8d9091']]);
    rr(ctx, bx + 2.6, by + 2.6, bw - 5.2, bh - 5.2, br - 2.6); ctx.strokeStyle = tg; ctx.lineWidth = 5.2; ctx.stroke();
    rr(ctx, bx + 0.6, by + 0.6, bw - 1.2, bh - 1.2, br - 0.6); ctx.strokeStyle = lgrad(ctx, 0, 0, 0, bh * .5, [[0, 'rgba(255,255,255,.55)'], [1, 'rgba(255,255,255,0)']]); ctx.lineWidth = 1.2; ctx.stroke();
    /* антенные вставки и кнопки */
    var metal = function (x0, y0, w0, h0) {
      fillRR(ctx, x0, y0, w0, h0, 1.4, lgrad(ctx, x0, 0, x0 + w0, 0, [[0, '#8f8f8a'], [.5, '#c8c9c4'], [1, '#8f8f8a']]));
    };
    metal(0, 204, 3.6, 38); metal(0, 279.9, 3.6, 77); metal(0, 379.5, 3.6, 77); metal(508.8, 330, 3.6, 123);
    var ants = [[388.4, 0, 5.9, 7.1], [102, 1036, 5.9, 7.1], [3.6 - 3.6, 108, 7.1, 5.9], [505.5, 108, 7.1, 5.9], [3.6 - 3.6, 917, 7.1, 5.9], [505.5, 917, 7.1, 5.9]];
    if (C.prev) { /* большое превью шагов: вставки строго внутри толщины рамки (5.2) и чуть темнее неё */
      [[388.4, by + 1.1, 5.9, 3], [102, by + bh - 4.1, 5.9, 3], [bx + 1.1, 108, 3, 5.9], [bx + bw - 4.1, 108, 3, 5.9], [bx + 1.1, 917, 3, 5.9], [bx + bw - 4.1, 917, 3, 5.9]].forEach(function (a) { fillRR(ctx, a[0], a[1], a[2], a[3], 1.2, 'rgba(0,0,0,.16)'); });
    } else ants.forEach(function (a) { fillRR(ctx, a[0], a[1], a[2], a[3], 1.5, 'rgba(235,235,232,.8)'); });
    ctx.restore();
  }
  function pathRR(ctx, x, y, w, h, r) {
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r); ctx.closePath();
  }

  /* ---------- подвал ---------- */
  function drawFooter(C, x, y, w, h, fill, size, vertical, clear, inkOver) {
    var ctx = C.ctx;
    /* прозрачная полоса: цвет текста считается от реального фона под ней */
    if (clear && !vertical) {
      try {
        var bb = bbox(ctx, x, y, x + w, y + h), ix = Math.max(0, Math.floor(bb[0])), iy = Math.max(0, Math.floor(bb[1])), iw = Math.max(1, Math.min(ctx.canvas.width, Math.ceil(bb[2])) - ix), ih = Math.max(1, Math.min(ctx.canvas.height, Math.ceil(bb[3])) - iy);
        var dd = ctx.getImageData(ix, iy, iw, ih).data, sr = 0, sg = 0, sb2 = 0, sn = 0;
        for (var di = 0; di < dd.length; di += 64) { sr += dd[di]; sg += dd[di + 1]; sb2 += dd[di + 2]; sn++; }
        if (sn) fill = toHex([sr / sn, sg / sn, sb2 / sn]);
      } catch (e) { /* останется переданный цвет */ }
      C.footerNoK = lum(fill) < 0.25; /* на тёмном фоне полоса не должна уходить в чистый K при печати */
    }
    part('footer', 'Нижняя полоса', x, y, w, h);
    ctx.save();
    if (vertical) {
      ctx.fillStyle = fill; ctx.fillRect(x, y, w, h);
      ctx.translate(x + w / 2, y + h / 2); ctx.rotate(-Math.PI / 2);
      var t = w; w = h; h = t; x = -w / 2; y = -h / 2;
    } else if (!clear) { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h); }
    var ink = inkOver || (pickInk(fill) === '#ffffff' ? '#ffffff' : INK);
    var dim = noteC(ink, fill, 0.3), parts = [[BRAND.note + ' ', 600, dim], [BRAND.name, 700, ink], [' • ', 600, dim], [BRAND.url, 600, readable('#1d72ff', fill, 4.5)]];
    var tot = 0; parts.forEach(function (p) { p.push(measure(ctx, p[0], size, p[1], 0)); tot += p[3]; });
    if (vertical && tot > w - 96) { var k2 = Math.max(24 / size, (w - 96) / tot); size *= k2; tot = 0; parts.forEach(function (p) { p[3] = measure(ctx, p[0], size, p[1], 0); tot += p[3]; }); } /* поля у полосы не меньше 48 */
    var cx = x + (w - tot) / 2, cy = y + h / 2;
    parts.forEach(function (p) { put(ctx, p[0], cx, cy + 0.36 * size, size, p[1], p[2], 0); cx += p[3]; });
    ctx.restore();
  }

  /* ---------- шаги ---------- */
  function stepsList(R) {
    var T1 = 'Отсканируй QR-код\nс помощью камеры телефона', N1 = 'Если нет встроенной функции сканера, лучше скачать приложение «Сканер QR кодов»';
    var amt = [R.rubN];
    if (R.both) { var a = Math.floor(R.rubN / 3); amt = [a, a, R.rubN - 2 * a]; }
    var chip = function (i) { return R.chips ? fmtNum(amt[i]) : null; };
    if (!R.both) return [{ title: T1, note: N1 }, { title: 'Заполни форму' }, { title: 'Готово', chip: chip(0) }];
    var wal = R.mainQr === 'wallet';
    return [
      { title: T1, note: N1 },
      { title: wal ? 'Заполни форму' : 'Нажимай START', chip: chip(0) },
      { qr2: true, title: wal ? 'Добавь карту\nв Telegram' : 'Добавь карту\nв Wallet', note: wal ? 'Сканируй QR\nи нажимай START' : 'Сканируй QR\nи заполняй форму', chip: chip(1) },
      { title: 'Готово', chip: chip(2) }
    ];
  }
  /* o: x0 tx tw fs y0 y1 gap(fixed) topGap rowH circle{w,h,lw,vis} padTop noteGap noteAlpha txt noteCol strokeCol lastFill lastNum chipFill chipInk qrSize qr2Link noNote chipBox inkGaps(равные видимые зазоры между шагами, не меньше minGap) qrGapMin qrMin */
  function drawSteps(C, steps, o) {
    var ctx = C.ctx, fs = o.fs, lhp = 1.35, k = fs / 32.5, rowH = o.rowH || 43 * k;
    var NG = o.noteGap > 0 ? o.noteGap + 0.5 * fs : o.noteGap; /* между заголовком и припиской на 14 больше, чем между строками абзаца */
    var circ = o.circle, items = [];
    steps.forEach(function (s, i) {
      var it = { s: s, i: i }, tw = o.tw;
      if (s.qr2) {
        var parts = s.title.split('\n'), h1 = s.chip ? Math.max(0.72 * fs, 47.3 * k) : 0.72 * fs, tl = parts[parts.length - 1];
        var qn = o.qrBare ? qrModules(o.qr2Link || 'https://example.com').length : 0;
        /* видимая ширина кода: у голого кода без плашки это сам код, у плашки вся плашка */
        var qvisW = function (qs) { return o.qrBare ? Math.min(o.qrVis || qs, qs) : qs; };
        var qgapW = function (qs, G) { return o.qrBare ? Math.max(G, 4 * qvisW(qs) / qn) : G; };
        /* плашка +₽ стоит после последнего слова фразы; не помещается рядом: строкой ниже, но не внутри фразы */
        var tryW = function (qs, G) {
          var off = qvisW(qs) + qgapW(qs, G), tw2 = o.tw - off;
          return { qs: qs, G: G, tw2: tw2, cb: !!s.chip && (measure(ctx, tl, fs, 700) + 8 * k + chipSize(ctx, s.chip, k) > tw2), nl: textBlock(ctx, s.note, 0, 0, { size: fs, w: tw2, measureOnly: true, lh: lhp }).lines.length };
        };
        var tw0 = o.tw - (o.qrSize + o.qrGap), cb0 = !!s.chip && (measure(ctx, tl, fs, 700) + 8 * k + chipSize(ctx, s.chip, k) > tw0), nl0 = textBlock(ctx, s.note, 0, 0, { size: fs, w: tw0, measureOnly: true, lh: lhp }).lines.length;
        var pick = null, GT = 29, GMIN = o.qrGapMin || 24, QMIN = Math.min(o.qrSize, o.qrMin || 130), c, cand = [], qs0, G0;
        /* отступ от видимого края кода до текста 29; плашка рядом с фразой: сначала чуть меньший код, потом меньший отступ */
        for (qs0 = o.qrSize; qs0 >= QMIN; qs0 -= 2) cand.push([qs0, GT]);
        for (G0 = GT - 1; G0 >= GMIN; G0 -= 1) { cand.push([o.qrSize, G0]); cand.push([QMIN, G0]); }
        for (var ci = 0; ci < cand.length && !pick; ci++) { c = tryW(cand[ci][0], cand[ci][1]); if (!c.cb && c.nl <= nl0) pick = c; }
        if (!pick) { c = tryW(o.qrSize, GT); pick = c.nl <= nl0 && (!c.cb || cb0) ? c : { qs: o.qrSize, G: o.qrGap, tw2: tw0, cb: cb0, nl: nl0, old: true }; }
        it.q = pick; it.tw2 = pick.tw2; it.chipBelow = pick.cb;
        h1 = 0.72 * fs; it.blockH = h1 + (0.72 * fs + 6.8 * k * 3) + (it.chipBelow ? 51 * k : 0) + 26 * k + textBlock(ctx, s.note, 0, 0, { size: fs, w: it.tw2, measureOnly: true, lh: lhp }).height;
        it.h = Math.max(pick.qs, it.blockH);
      } else if (i === 0 && s.note && !o.noNote) {
        var t = textBlock(ctx, s.title, 0, 0, { size: fs, w: tw, measureOnly: true, lh: lhp });
        var n = textBlock(ctx, s.note, 0, 0, { size: fs, w: tw, measureOnly: true, lh: lhp });
        it.t = t; it.n = n;
        var pad = o.padTop || 0;
        it.h = Math.max(circ ? circ.h : 0, pad * 2 + t.height + NG + n.height);
      } else if (i === 0) {
        var t2 = textBlock(ctx, s.title, 0, 0, { size: fs, w: tw, measureOnly: true, lh: lhp }); it.t = t2;
        it.h = Math.max(circ ? circ.h : 0, (o.padTop || 0) * 2 + t2.height);
      } else it.h = Math.max(rowH, s.chip ? 43 * k : 0);
      /* видимые края шага относительно его коробки: кружок, код, текст */
      if (o.inkGaps) {
        var vt0, vb0, chH = circ ? circ.h : 0;
        if (s.qr2) { var qh = Math.min(it.q.qs, o.qrBare ? (o.qrVis || it.q.qs) : it.q.qs, it.h), tp = [(it.h - it.blockH) / 2, (it.h - qh) / 2]; if (circ) tp.push((it.h - chH) / 2); vt0 = Math.min.apply(null, tp); vb0 = it.h - vt0; }
        else if (i === 0) { var pd = o.padTop || 0; var nlz = it.t ? Math.round(it.t.height / (lhp * fs)) : 1; vt0 = circ ? Math.min(pd + 0.675 * fs - chH / 2, pd) : pd; vb0 = Math.max(circ ? pd + 0.675 * fs + chH / 2 : 0, pd + 0.72 * fs + (nlz - 1) * lhp * fs + 0.2 * fs); /* низ с хвостами букв */
          if (it.n) vb0 = Math.max(vb0, pd + it.t.height + NG + 0.72 * fs + (Math.round(it.n.height / (lhp * fs)) - 1) * lhp * fs + 0.2 * fs); }
        else if (circ || s.chip) { vt0 = (it.h - (circ ? circ.h : 43 * k)) / 2; vb0 = it.h - vt0; }
        else { vt0 = (it.h - 0.72 * fs) / 2; vb0 = vt0 + 0.72 * fs + 0.2 * fs; }
        it.vt = vt0; it.vb = vb0;
      }
      items.push(it);
    });
    var ys = [], y = o.y0;
    if (o.center && o.gap != null) { var tot0 = items.reduce(function (a, b) { return a + b.h; }, 0) + o.gap * (items.length - 1); y = o.center[0] + (o.center[1] - o.center[0] - tot0) / 2; }
    if (o.gaps) items.forEach(function (it, i) { ys.push(y); y += it.h + (o.gaps[i] || 0); });
    else if (o.gap != null) items.forEach(function (it) { ys.push(y); y += it.h + o.gap; });
    else if (o.inkGaps) {
      /* равные видимые зазоры между шагами; низ последнего шага на y1 (если зазор не меньше minGap) */
      var nI = items.length, acc = 0, ii, Gv;
      for (ii = 0; ii < nI - 1; ii++) acc += items[ii].vb - items[ii + 1].vt;
      if (o.dry) return { acc: acc, hlast: items[nI - 1].h, vt0: items[0].vt, n: nI };
      Gv = o.inkGap != null ? o.inkGap : (o.y1 - items[nI - 1].h - o.y0 - acc) / Math.max(1, nI - 1); if (o.minGap && Gv < o.minGap) Gv = o.minGap;
      y = o.y0;
      if (o.center && o.inkGap != null) { var span = acc + (nI - 1) * Gv + items[nI - 1].vb - items[0].vt; y = o.center[0] + (o.center[1] - o.center[0] - span) / 2 - items[0].vt; }
      items.forEach(function (it, i) { ys.push(y); if (i < nI - 1) y += it.vb - items[i + 1].vt + Gv; });
    } else {
      var sum = items.reduce(function (a, b) { return a + b.h; }, 0), n2 = items.length;
      var g = ((o.y1 - o.y0) - sum) / Math.max(1, n2 - 1); if (o.minGap && g < o.minGap) g = o.minGap;
      y = o.y0; items.forEach(function (it, i) { ys.push(y); y += it.h + g; });
    }
    ys.bottom = ys[ys.length - 1] + items[items.length - 1].h;
    var lockSt = LOCKINK;
    if (!lockSt && items.length) {
      var bx0 = circ ? Math.min(o.x0, o.tx) : o.tx, ov = {}; for (var qk in o) ov[qk] = o[qk]; o = ov;
      o.txt = lockFix(ctx, o.txt, [bx0, ys[0], o.tx + o.tw, ys.bottom], BOLD, 700);
      if (o.noteCol) o.noteCol = lockFix(ctx, o.noteCol, [o.tx, ys[0], o.tx + o.tw, ys.bottom], BOLD, 700);
      if (circ && o.strokeCol) { var sc0 = o.strokeCol; o.strokeCol = lockFix(ctx, sc0, [o.x0, ys[0], o.x0 + circ.w, ys.bottom], BOLD, 700); if (o.numCol) o.numCol = o.strokeCol; }
      LOCKINK = true;
    }
    try {
    if (items.length) { var tx0 = circ ? Math.min(o.x0, o.tx) : o.tx; rect('text', tx0, ys[0], o.tx + o.tw - tx0, ys[items.length - 1] + items[items.length - 1].h - ys[0]); }
    items.forEach(function (it, i) { var px0 = circ ? Math.min(o.x0, o.tx) : o.tx; part('step' + (i + 1), 'Шаг ' + (i + 1), px0, ys[i], o.tx + o.tw - px0, it.h); });
    items.forEach(function (it, i) {
      var s = it.s, y0 = ys[i], last = i === items.length - 1, cy = y0 + it.h / 2;
      if (circ) {
        var cyTop = (i === 0 || s.qr2) ? (i === 0 ? y0 : y0 + (it.h - circ.h) / 2) : y0 + (it.h - circ.h) / 2;
        if (i === 0) cyTop = y0 + (o.padTop || 0) + 0.675 * fs - circ.h / 2;
        var filled = last;
        if (circ.vis !== false) {
          rr(ctx, o.x0, cyTop, circ.w, circ.h, circ.h);
          if (filled) { ctx.fillStyle = o.lastFill; ctx.fill(); } else { ctx.lineWidth = circ.lw; ctx.strokeStyle = o.strokeCol; ctx.stroke(); }
          textMid(ctx, String(i + 1), o.x0 + circ.w / 2, cyTop + circ.h / 2, fs, 700, filled ? o.lastNum : o.numCol || o.strokeCol, 0, 'center');
        }
      }
      if (s.qr2) {
        var pq = it.q, bare = !!o.qrBare, qv = pq.qs, bx, gapQ = pq.G;
        if (bare) {
          /* видимый код ~qrVis: не шире, чем даёт место до текста, и с тихой зоной в 4 модуля сверху и снизу; строка шага не растёт */
          var nq = qrModules(o.qr2Link || 'https://example.com').length, ink = function (j) { var q = items[j]; return q && !q.s.qr2 && j > 0 ? Math.max(0, (q.h - 0.72 * fs) / 2) : 0; };
          var gt = i > 0 ? y0 - (ys[i - 1] + items[i - 1].h) + ink(i - 1) : 1e9, gb = i < items.length - 1 ? ys[i + 1] - (y0 + it.h) + ink(i + 1) : 1e9;
          qv = Math.min(o.qrVis || 190, it.h, pq.old ? (o.qrSize + o.qrGap) * nq / (nq + 4) : pq.qs, gt * nq / 4, (it.h + gb) * nq / (nq + 4));
          gapQ = Math.max(pq.G, 4 * qv / nq);
        }
        drawQr(C, o.qr2Link, o.tx, y0 + (it.h - qv) / 2, qv, { bare: bare, under: o.qrUnder });
        bx = pq.old ? o.tx + o.qrSize + o.qrGap : o.tx + qv + gapQ;
        var by = y0 + (it.h - it.blockH) / 2, parts = s.title.split('\n');
        put(ctx, parts[0], bx, by + 0.72 * fs, fs, 700, o.txt);
        var l2y = by + 0.72 * fs + 6.8 * k * 3;
        put(ctx, parts[1], bx, l2y + 0.72 * fs, fs, 700, o.txt);
        var chipDy = 0;
        if (s.chip) {
          /* плашка ниже: верх на 0,22 кегля + 10 под базовой линией (ниже хвоста «g»), до приписки не меньше 12 */
          if (it.chipBelow) { drawChip(C, bx, l2y + 0.72 * fs + 0.22 * fs + 10 + 21.5 * k, s.chip, k, o.chipFill, o.chipInk); chipDy = 51 * k; }
          else drawChip(C, bx + measure(ctx, parts[1], fs, 700) + 8 * k, l2y + 0.36 * fs, s.chip, k, o.chipFill, o.chipInk);
        }
        textBlock(ctx, s.note, bx, l2y + 0.72 * fs + chipDy + 26 * k, { size: fs, w: o.tx + o.tw - bx, color: o.noteCol, lh: lhp });
        return;
      }
      if (i === 0) {
        var t = textBlock(ctx, s.title, o.tx, y0 + (o.padTop || 0), { size: fs, w: o.tw, color: o.txt, lh: lhp });
        if (s.note && !o.noNote) textBlock(ctx, s.note, o.tx, y0 + (o.padTop || 0) + t.height + NG, { size: fs, w: o.tw, color: o.noteCol, lh: lhp });
        return;
      }
      var w = textMid(ctx, s.title, o.tx, cy, fs, 700, o.txt, 0, 'left');
      if (s.chip) drawChip(C, o.tx + w + 17.1 * k, cy, s.chip, k, last && o.lastChipFill ? o.lastChipFill : o.chipFill, last && o.lastChipFill ? o.lastChipInk : o.chipInk);
    });
    } finally { if (!lockSt) LOCKINK = false; }
    return ys;
  }

  /* ---------- заголовок: две строки ---------- */
  function headLines(R) {
    if (R.offer === 'pct') return [R.kindWord, 'до ' + R.pct + '%'];
    return ['Дарим', R.rub + '₽'];
  }
  function fitSize(ctx, strs, base, maxW, weight, lsk) {
    var s = base;
    strs.forEach(function (t) { var w = measure(ctx, t, base, weight, lsk * base); if (w > maxW) s = Math.min(s, base * maxW / w); });
    return s;
  }
  /* комбо: «Дарим 300₽ / и кэшбек / [до 10% | с каждой покупки]».  Возвращает {bottom, w} */
  function combo(C, x, y, base, maxW, align, col, pillFill, pillInk, opt) {
    var ctx = C.ctx, R = C.R; opt = opt || {};
    var l1a = 'Дарим', l1b = R.rub + '₽', l2 = R.kindAnd, up = 'до', num = R.pct + '%';
    function dims(s) {
      var ls = -0.05 * s, g = 0.16 * s, gl = 0.19 * s, small = Math.max(0.25 * s, opt.minSmall || 20);
      var w1 = measure(ctx, l1a, s, 800, ls) + gl + measure(ctx, l1b, s, 800, ls);
      var w2 = measure(ctx, l2, s, 800, ls);
      var sm = wrap(ctx, [{ s: 'с каждой покупки', w: 700 }], 9999, small, -0.02 * small);
      var sw = Math.max(measure(ctx, 'с каждой', small, 700, -0.02 * small), measure(ctx, 'покупки', small, 700, -0.02 * small));
      var pw = 0.109 * s * 2 + measure(ctx, up, s, 800, ls) + g + measure(ctx, num, s, 800, ls) + g + sw;
      return { ls: ls, g: g, gl: gl, small: small, w1: w1, w2: w2, sw: sw, pw: pw, w: Math.max(w1, w2, pw) };
    }
    var s = base, d = dims(s);
    if (d.w > maxW) { s = s * maxW / d.w; d = dims(s); if (d.w > maxW * 1.003) { s *= maxW / d.w; d = dims(s); } }
    var b1 = y + 0.72 * s, b2 = b1 + 0.924 * s, pillTop = b2 + 0.283 * s;
    var pt0 = pillTop;
    if (opt.tail) pillTop = Math.max(pillTop, b2 + inkOf(ctx, l2, s, 800, d.ls).desc + 0.15 * s); /* хвост буквы во второй строке не касается плашки: от нижней точки не меньше 0,14 кегля */
    var padT = 0.141 * s, padB = 0.217 * s, padX = 0.109 * s, ph = padT + 0.72 * s + padB;
    var needH = 2.4 * d.small + 0.1 * s; if (ph < needH) { padT += (needH - ph) / 2; ph = needH; }
    if (opt.dry) return { bottom: pillTop + ph, size: s, w: d.w, pillTop: pillTop, extra: pillTop - pt0 };
    function ax(w) { return align === 'center' ? x + (maxW - w) / 2 : x; }
    var xl = ax(d.w1), o1 = opt.ink ? inkLeft(ctx, l1a, s, 800) : 0, o2 = opt.ink ? inkLeft(ctx, l2, s, 800) : 0; xl -= o1;
    var hcol = putBlock(ctx, [{ s: l1a, x: xl, base: b1, size: s, weight: 800, ls: d.ls }, { s: l1b, x: xl + measure(ctx, l1a, s, 800, d.ls) + d.gl, base: b1, size: s, weight: 800, ls: d.ls }, { s: l2, x: ax(d.w2) - o2, base: b2, size: s, weight: 800, ls: d.ls }], col, opt.ref);
    var px = ax(d.pw);
    rect('plate', px, pillTop, d.pw, ph);
    fillRR(ctx, px, pillTop, d.pw, ph, 0.109 * s, opt.sheet ? hcol : pillFill);
    var tx = px + padX, tb = pillTop + padT + 0.72 * s;
    var xu = tx, xn = tx + measure(ctx, up, s, 800, d.ls) + d.g, xs = xn + measure(ctx, num, s, 800, d.ls) + d.g;
    var lh = 1.2 * d.small, cy = pillTop + ph / 2 - (opt.smallShift || 0);
    var pk = opt.sheet || (opt.pin ? pillInk : 0) || inkFor(ctx, pillInk, [{ s: up, x: xu, base: tb, size: s, weight: 800, ls: d.ls }, { s: num, x: xn, base: tb, size: s, weight: 800, ls: d.ls }, { s: 'с каждой', x: xs, base: cy - lh / 2 + 0.36 * d.small, size: d.small, weight: 700, ls: -0.02 * d.small }, { s: 'покупки', x: xs, base: cy + lh / 2 + 0.36 * d.small, size: d.small, weight: 700, ls: -0.02 * d.small }]);
    RAW = true; PAIR3 = !!opt.sheet;
    put(ctx, up, xu, tb, s, 800, pk, d.ls); put(ctx, num, xn, tb, s, 800, pk, d.ls);
    var skc = txOn(opt.sheet ? hcol : pillFill, d.small); /* «с каждой покупки» только чёрный или белый */
    put(ctx, 'с каждой', xs, cy - lh / 2 + 0.36 * d.small, d.small, 700, skc, -0.02 * d.small);
    put(ctx, 'покупки', xs, cy + lh / 2 + 0.36 * d.small, d.small, 700, skc, -0.02 * d.small);
    RAW = false; PAIR3 = false;
    return { bottom: pillTop + ph, size: s, w: d.w, pillTop: pillTop };
  }

  /* ---------- макеты ---------- */
  var L = {};

  /* uni-v: заголовок из двух строк и третья строка «на все товары» тем же начертанием.
     Низ блока прижат к прежней границе (низ третьей строки = 1071), верх не ближе 100 к логотипу; не помещается: уменьшаем весь блок.
     Возвращает items заголовка, sub-items третьей строки и рамку sub */
  function subHead(ctx, R, lines, size0, x0, xr) {
    var W = xr - x0, BOT = 1027 + 0.72 * 48 + 0.2 * 48, TOP = 114.5 + 140 + 100, LS = -0.05, MIN3 = 48 * 1.4;
    var txt = R.subEmpty ? '' : R.sub.charAt(0).toLowerCase() + R.sub.slice(1);
    function ink(str, sz) { return inkOf(ctx, str, sz, 800, LS * sz); }
    function plan(Sh) {
      var o = { size: Sh, n: 0, lines: [], s3: 0, step: 0 };
      if (!txt) return o;
      var ow = function (sz) { var m = ink(txt, 100); return (m.r - m.l) * sz / 100; };
      function split(sz) { var tb = textBlock(ctx, [{ s: txt, w: 800 }], 0, 0, { size: sz, w: W, lh: 1.1, ls: LS, trim: true, measureOnly: true }); return tb.lines.map(function (l) { return l.toks.map(function (t) { return t.s; }).join(' '); }); }
      var one = Math.min(Sh, 100 * W / (ink(txt, 100).r - ink(txt, 100).l)), res = null;
      if (one >= MIN3) res = { s3: one, ls: [txt] };
      else {
        for (var z = Math.min(Sh, 200); z >= MIN3 && !res; z -= 0.5) { var l2 = split(z); if (l2.length <= 2 && l2.every(function (q) { var m = ink(q, z); return m.r - m.l <= W; })) res = { s3: z, ls: l2 }; }
        for (z = MIN3; z >= 48 && !res; z -= 0.5) { var l3 = split(z); if (l3.length <= 2 && l3.every(function (q) { var m = ink(q, z); return m.r - m.l <= W; })) res = { s3: z, ls: l3 }; }
        if (!res) { /* не влезает и на 48: сохраняем 48, лишние строки; одно слово шире колонки сжимаем до ширины */
          var l4 = split(48), mx = Math.max.apply(null, l4.map(function (q) { var m = ink(q, 100); return (m.r - m.l); })), z4 = Math.min(48, 100 * W / mx);
          res = { s3: z4, ls: z4 < 48 ? split(z4) : l4 };
        }
      }
      o.s3 = res.s3; o.lines = res.ls; o.n = res.ls.length; o.step = 1.1 * res.s3; return o;
    }
    var Sh = size0, pl, items, out;
    for (var it = 0; it < 60; it++, Sh *= 0.97) {
      pl = plan(Sh);
      var a1 = ink(lines[0], Sh), a2 = ink(lines[1], Sh), b1 = 0, b2 = 218 / 192 * Sh, b3 = 0, bl = b2;
      if (pl.n) {
        /* зазор меряем от базовой линии второй строки до верха строчных третьей (0,42 кегля заголовка), а не по хвостам; верх самой высокой буквы (ё, й, прописные) от низа второй не ближе 0,16 */
        b3 = b2 + 0.42 * Sh + ink('х', pl.s3).asc;
        b3 = Math.max(b3, b2 + a2.desc + 0.16 * Sh + ink(pl.lines[0], pl.s3).asc);
        bl = b3 + (pl.n - 1) * pl.step;
      }
      var base1 = pl.n ? BOT - 0.2 * pl.s3 - bl : 631 + 0.72 * Sh;
      if (!pl.n || base1 - a1.asc >= TOP) { out = { pl: pl, base1: base1, b2: b2, b3: b3, Sh: Sh }; break; }
    }
    var ls1 = LS * out.Sh;
    var items = [{ s: lines[0], x: x0 - inkLeft(ctx, lines[0], out.Sh, 800), base: out.base1, size: out.Sh, weight: 800, ls: ls1 }, { s: lines[1], x: x0 - inkLeft(ctx, lines[1], out.Sh, 800), base: out.base1 + out.b2, size: out.Sh, weight: 800, ls: ls1 }];
    var sub = [], r = { items: items, sub: sub, sx: x0, sy: 0, sw: 0, sh: 0 };
    if (out.pl.n) {
      var p3 = out.pl, top3 = 1e9, bot3 = -1e9, w3 = 0;
      p3.lines.forEach(function (q, i) {
        var bs = out.base1 + out.b3 + i * p3.step, m = ink(q, p3.s3) , lsz = LS * p3.s3;
        sub.push({ s: q, x: x0 - inkLeft(ctx, q, p3.s3, 800), base: bs, size: p3.s3, weight: 800, ls: lsz });
        top3 = Math.min(top3, bs - m.asc); bot3 = Math.max(bot3, bs + m.desc); w3 = Math.max(w3, m.r - m.l);
      });
      r.sy = top3; r.sh = bot3 - top3; r.sw = w3;
    }
    return r;
  }

  /* универсальный вертикальный: рубли / проценты */
  L['uni-v'] = function (C) {
    var ctx = C.ctx, R = C.R, dark = C.theme === 'dark', S = R.bg, I = R.accS;
    if (R.offer === 'combo') return comboUniV(C);
    var nb = dark && blackBrand(S);
    var top = nb ? S : dark ? I : S, head = nb ? readable(I, S, 4.5) : dark ? readable(S, top, 3) : readable(I, top, 3);
    var bot = nb ? S : dark ? INK : '#ffffff', txt = dark ? '#ffffff' : INK;
    ctx.fillStyle = bot; ctx.fillRect(0, 0, 1526, 2160);
    ctx.fillStyle = top; ctx.fillRect(0, 0, 1526, 1182);
    drawPhone(C, 65.5, 70, 643, R.screen);
    ctx.fillStyle = bot; ctx.fillRect(0, 1182, 1526, 866);
    drawLogo(C, [783, 140, 427.3, 114.5], top, 'l', { color: head });
    var lines = headLines(R), size = fitSize(ctx, lines, 192, 600, 800, -0.05), hx = 783;
    var hb = subHead(ctx, R, lines, size, 783, 1434.4);
    var hcol = putBlock(ctx, hb.items, head);
    if (hb.sub.length) {
      /* «на все товары»: третья строка заголовка, тот же цвет; в подсветку заголовка не входит */
      var c0 = CUR; CUR = null; putBlock(ctx, hb.sub, hcol); CUR = c0;
      rect('sub', hb.sx, hb.sy, hb.sw, hb.sh);
    }
    stepsUniV(C, { dark: dark, txt: txt, bot: bot });
    qrRight(C, dark);
    drawFooter(C, 0, 2048, 1526, 112, nb ? S : dark ? '#232529' : '#efeff2', 30);
  };
  function qrRight(C, dark) {
    var R = C.R, S = R.bg;
    var link = R.both ? (R.mainQr === 'wallet' ? R.link1 : R.link2) : R.link1;
    if (R.both && R.mainQr === 'tg') link = R.link2; else if (R.both) link = R.link1;
    drawQr(C, link, 751.4, 1273.6, 683, { border: S, bw: 4, under: (dark && blackBrand(S)) ? S : dark ? INK : '#ffffff' });
  }
  function stepsUniV(C, p) {
    var R = C.R, dark = p.dark, steps = stepsList(R);
    var FF = dark ? finalFill(R, INK) : null, lastFill = dark ? FF.fill : lastStepColor(R, '#ffffff'), both = R.both;
    drawSteps(C, steps, {
      x0: 91.6, tx: both ? 166.7 : 168.5, tw: both ? 532.9 : 531.1, fs: 32.5, y0: 1273.6, inkGaps: true, y1: 2012, center: both ? null : [1273.6, 1956.6], inkGap: both ? null : 52, minGap: 36, topGap: 23, padTop: 28, noteGap: 14,
      rowH: 70.7, circle: { w: 53.1, h: 70.7, lw: 3.4 }, strokeCol: both ? (dark ? '#ffffff' : INK) : noteC(p.txt, p.bot), lastFill: lastFill, lastNum: dark ? FF.ink : onFill(lastFill),
      txt: p.txt, noteCol: noteC(p.txt, p.bot), chipFill: dark ? (FF.mid ? 'rgba(255,255,255,.22)' : '#ffffff') : INK, chipInk: dark ? (FF.mid ? '#ffffff' : INK) : '#ffffff', lastChipFill: lastFill, lastChipInk: dark ? FF.ink : onFill(lastFill),
      qrSize: 210, qrGap: 22, qrBare: !dark, qrVis: 190, qr2Link: R.both ? (R.mainQr === 'wallet' ? R.link2 : R.link1) : ''
    });
  }

  /* универсальный вертикальный: рубли и процент */
  function comboUniV(C) {
    var ctx = C.ctx, R = C.R, dark = C.theme === 'dark', S = R.bg, I = R.accS, both = R.both;
    var nb = dark && blackBrand(S);
    var page = nb ? S : dark ? INK : '#ffffff', panel = nb ? tone2(S) : dark ? I : S;
    var head = nb ? readable(I, panel, 4.5) : dark ? readable(S, panel, 3) : readable(I, panel, 3), pillFill = dark ? S : I, pillInk = readable(dark ? I : S, pillFill);
    ctx.fillStyle = page; ctx.fillRect(0, 0, 1526, 2160);
    drawFooter(C, 0, 0, 1526, 112, page, 30);
    /* уровни отступов: внутри группы < между группами < до края панели. Панель считается от низа текста, шаги кончаются на уровне низа телефона */
    var tailO = { sheet: panel, ink: true, tail: true };
    var r0 = combo(C, 132, 200, 184, 1180, 'left', head, pillFill, pillInk, Object.assign({ dry: true }, tailO));
    var py = r0.bottom + Math.max(72, 84 - r0.extra); /* добавка под хвост буквы берётся из зазора плашка → телефон */
    if (both) py = Math.max(py, 844); /* при длинной сумме заголовок ниже, а телефон и шаги остаются на месте; низ телефона не ниже 2071 */
    var phoneBot = py + 1226.4;
    var qs = both ? 372 : 420, qy = py, qx = 793;
    /* приписка читается: цвет бренда с контрастом к панели не ниже 7 (иначе чистый белый или чёрный), начертание 700, «Бесплатная» 800; не больше 4 строк; переносы балансируем: в последней строке не меньше двух слов */
    var tcol = txOn(panel, 50), tx0 = [{ s: 'Бесплатная ', w: 800 }, { s: 'электронная дисконтная карта в твоём телефоне в один клик', w: 700 }];
    var fsz = both ? 50 : 56, fw = 650, fy = qy + qs + 38, fok = false;
    for (; fsz >= 50 && !fok; fsz--) {
      for (var tw = 650; tw >= 480 && !fok; tw -= 10) {
        var fm = textBlock(ctx, tx0, 0, 0, { size: fsz, w: tw, lh: 1.25, ls: -0.02, measureOnly: true }), lw = fm.lines[fm.lines.length - 1].toks.map(function (t) { return t.s; }).join(' ').split(/[\s\u00A0]+/).length;
        if (fm.lines.length <= 4 && lw >= 2) { fok = true; fw = tw; fsz++; }
      }
    }
    fsz = Math.max(50, fsz + (fok ? 0 : 1));
    var fm2 = textBlock(ctx, tx0, 0, 0, { size: fsz, w: fw, lh: 1.25, ls: -0.02, trim: true, measureOnly: true });
    var lastTxt = fm2.lines[fm2.lines.length - 1].toks.map(function (t) { return t.s; }).join(' ');
    var P = fy + fm2.height + inkOf(ctx, lastTxt, fsz, 700, -0.02 * fsz).desc; /* самая нижняя точка текста с хвостами букв */
    var steps = stepsList(R), txt = dark ? '#ffffff' : INK, FF = dark ? finalFill(R, INK) : null, lastFill = dark ? FF.fill : lastStepColor(R, page), nc = noteC(txt, page, 0.3), lci = dark ? FF.ink : onFill(lastFill), cF = dark ? (FF.mid ? 'rgba(255,255,255,.22)' : '#ffffff') : INK, cI = dark ? (FF.mid ? '#ffffff' : INK) : '#fff';
    var so = both ? { x0: 0, tx: 793, tw: 608, fs: 32.5, y1: phoneBot, inkGaps: true, minGap: 46, padTop: 0, noteGap: 0, noNote: true, rowH: 43, circle: null, txt: txt, noteCol: nc, chipFill: cF, chipInk: cI, lastChipFill: lastFill, lastChipInk: lci, qrSize: 176, qrGap: 22, qrBare: !dark, qrVis: 176, qrMin: 130, qrGapMin: 24, qr2Link: R.mainQr === 'wallet' ? R.link2 : R.link1 }
      : { x0: 0, tx: 793, tw: 570, fs: 32.5, y1: phoneBot, inkGaps: true, minGap: 46, padTop: 0, noteGap: 14, rowH: 70.7, circle: null, txt: txt, noteCol: nc, chipFill: cF, chipInk: cI, lastChipFill: lastFill, lastChipInk: lci };
    var dr = drawSteps(C, steps, Object.assign({}, so, { y0: 0, dry: true }));
    /* низ текста → низ панели и низ панели → первый шаг равны (76–84), между шагами 47 */
    var e = Math.max(76, Math.min(84, (phoneBot - dr.hlast - dr.acc + dr.vt0 - (dr.n - 1) * 47 - P) / 2));
    var panelBot = P + e, panelH = panelBot - 112;
    fillRR(ctx, 23, 112, 1480, panelH, [20, 20, 100, 100], panel);
    combo(C, 132, 200, 184, 1180, 'left', head, pillFill, pillInk, tailO);
    drawPhone(C, 132 - 3.6 * 600 / 510, py, 600, R.screen);
    drawQr(C, R.both ? (R.mainQr === 'wallet' ? R.link1 : R.link2) : R.link1, qx, qy, qs, { under: panel });
    var fb = textBlock(ctx, tx0, qx - inkLeft(ctx, 'Бесплатная', fsz, 800), fy, { size: fsz, w: fw, color: tcol, lh: 1.25, ls: -0.02, trim: true });
    part('free', 'Приписка про бесплатную карту', qx, fy, fb.width, fb.height);
    drawSteps(C, steps, Object.assign({}, so, { y0: panelBot + e - dr.vt0 }));
  }

  /* универсальный горизонтальный 1920x1080 */
  L['uni-h'] = function (C) {
    var ctx = C.ctx, R = C.R, dark = C.theme === 'dark', S = R.bg, I = R.accS, both = R.both;
    var nb = dark && blackBrand(S), pw = both ? 1165 : 1170, rx = both ? 1234 : 1239, bot = nb ? S : dark ? INK : '#ffffff', txt = dark ? '#ffffff' : INK;
    ctx.fillStyle = bot; ctx.fillRect(0, 0, 1920, 1080);
    var hs = both ? 135 : 162, hcol = nb ? readable(I, bot, 4.5) : dark ? '#ffffff' : INK, maxW = 1030;
    var head, ls;
    if (R.offer === 'pct') {
      var t = R.kindWord + ' до ' + R.pct + '%'; hs = Math.min(hs, hs * maxW / measure(ctx, t, hs, 800, -0.05 * hs));
      put(ctx, t, 90, 93 + 0.72 * hs, hs, 800, hcol, -0.05 * hs); rect('headline', 90, 93, measure(ctx, t, hs, 800, -0.05 * hs), 0.86 * hs);
    } else {
      var w1 = measure(ctx, 'Дарим', hs, 800, -0.05 * hs), w2 = measure(ctx, R.rub + '₽', hs, 800, -0.05 * hs);
      if (w1 + 40 + w2 > maxW) hs *= maxW / (w1 + 40 + w2);
      ls = -0.05 * hs; w1 = measure(ctx, 'Дарим', hs, 800, ls);
      putBlock(ctx, [{ s: 'Дарим', x: 90, base: 93 + 0.72 * hs, size: hs, weight: 800, ls: ls }, { s: R.rub + '₽', x: 90 + w1 + 40, base: 93 + 0.72 * hs, size: hs, weight: 800, ls: ls }], hcol);
    }
    var subL = R.sub.charAt(0).toLowerCase() + R.sub.slice(1), psz = 93, pfill = nb ? tone2(S) : dark ? I : S, pa = contrast('#ffffff', mix(bot, pfill, 0.9)) < 3 && contrast('#ffffff', pfill) >= 3 ? 1 : 0.9, pink = pickInk(mix(bot, pfill, pa)); /* только белый или чёрный: плашка 0,9 поверх фона */
    if (contrast(mix(bot, pfill, pa), bot) < 1.15) { pfill = dark ? '#ffffff' : INK; pa = 1; pink = dark ? INK : '#ffffff'; } /* плашка сливается с листом (белый или почти белый фон клиента): контрастная плашка */
    var pyy = 93 + 0.72 * hs + 62, sw = measure(ctx, subL, 93, 800, -0.05 * 93);
    if (sw > 959) { psz = 93 * 959 / sw; sw = 959; }
    rect('sub', 90, pyy, sw + 70.6, 128.6);
    ctx.save(); ctx.globalAlpha = pa; fillRR(ctx, 90, pyy, sw + 70.6, 128.6, 48.7, pfill); ctx.restore();
    put(ctx, subL, 125.3, pyy + 55 + 0.39 * psz, psz, 800, pink, -0.05 * psz);
    var steps = stepsList(R), y0 = pyy + 128.6 + 60;
    var FF = dark ? finalFill(R, INK) : null, lastFill = dark ? FF.fill : lastStepColor(R, '#ffffff'), lci = dark ? FF.ink : onFill(lastFill), cF = dark ? (FF.mid ? 'rgba(255,255,255,.22)' : '#ffffff') : INK, cI = dark ? (FF.mid ? '#ffffff' : INK) : '#fff';
    if (both) drawSteps(C, steps, { x0: 90, tx: 150, tw: 431, fs: 28, y0: y0, y1: y0 + 560, inkGaps: true, minGap: 47, qrGapMin: 24, qrMin: 130, noNote: true, topGap: 18.4, padTop: 22.4, noteGap: 14, rowH: 57.2, circle: { w: 42.4, h: 57.2, lw: 2.7 }, strokeCol: dark ? '#ffffff' : INK, lastFill: lastFill, lastNum: dark ? lci : onFill(lastFill), txt: txt, noteCol: noteC(txt, bot, 0.3), chipFill: cF, chipInk: cI, lastChipFill: lastFill, lastChipInk: lci, qrSize: 160, qrGap: 17.6, qrBare: !dark, qrVis: 160, qr2Link: R.mainQr === 'wallet' ? R.link2 : R.link1 });
    else drawSteps(C, steps, { x0: 90, tx: 165.9, tw: 424, fs: 32.5, y0: y0, inkGaps: true, inkGap: 52, padTop: 20, noteGap: 14, rowH: 53, circle: { w: 52.9, h: 63, lw: 2.6 }, strokeCol: dark ? rgba('#ffffff', .6) : rgba(INK, .6), numCol: dark ? rgba('#ffffff', .6) : rgba(INK, .6), lastFill: lastFill, lastNum: dark ? lci : onFill(lastFill), txt: txt, noteCol: noteC(txt, nb ? S : dark ? INK : '#ffffff'), chipFill: cF, chipInk: cI, lastChipFill: lastFill, lastChipInk: lci });
    drawFooter(C, pw, 0, 69, 1080, nb ? S : dark ? '#232529' : '#efeff2', 28, true);
    ctx.fillStyle = nb ? tone2(S) : S; ctx.fillRect(rx, 0, 1920 - rx, 1080);
    var cx = rx + (1920 - rx - 550) / 2;
    var qlink = R.both ? (R.mainQr === 'wallet' ? R.link1 : R.link2) : R.link1, panelC = nb ? tone2(S) : S;
    /* радиус карточки = радиус рамки QR (7,5 модуля) + отступ 35 до неё, углы концентричны */
    var cardR = 7.5 * 480 / (qrModules(qlink || 'https://example.com').length + 8) + 35, cardMerge = contrast('#ffffff', panelC) < 1.3;
    fillRR(ctx, cx, 128.5, 550, 823, cardR, '#ffffff'); C.plates.push({ x: cx, y: 128.5, w: 550, h: 823, r: cardR, under: panelC });
    if (cardMerge) { var cbw = qrEdgeW(550); rr(ctx, cx + cbw / 2, 128.5 + cbw / 2, 550 - cbw, 823 - cbw, cardR - cbw / 2); ctx.lineWidth = cbw; ctx.strokeStyle = qrEdgeCol(R, S, panelC); ctx.stroke(); }
    drawQr(C, qlink, cx + 35, 163.5, 480, cardMerge ? { under: null } : { border: S, bw: 2.9, under: '#ffffff' });
    var disc = (R.kind === 'discount' && R.offer !== 'rub') || !R.spendOn;
    var t1 = disc ? 'Покажи карту перед оплатой' : 'Копи баллы и оплачивай ими до ' + R.spend + '% от чека';
    var t2 = disc ? ((R.kind === 'discount' && R.offer !== 'rub') ? 'Скидка применится сразу' : 'Карта всегда в телефоне') : 'Просканируй карту перед оплатой для начисления и списания бонусов';
    var b = textBlock(ctx, t1, cx + 65, 683.5, { size: 32.5, w: 420, color: INK, lh: 1.35 });
    if (!disc) rect('spend', cx + 65, 683.5, b.width, b.height);
    textBlock(ctx, t2, cx + 65, b.bottom + 27, { size: 32.5, w: 420, color: noteC(INK, '#ffffff'), lh: 1.35 });
    drawPhone(C, both ? 625.5 : 634.5, 450.2, both ? 500 : 492, R.screen); /* до шагов ≥48, до нижней полосы ≥40 */
  };

  /* общий фон с затемнением (ритейл и HoReCa) */
  function pageBg(C, fill, shade) {
    var ctx = C.ctx; ctx.fillStyle = fill; ctx.fillRect(0, 0, 1526, 2160);
    if (shade) { ctx.fillStyle = lgrad(ctx, 0, 0, 0, 2160, [[0, fill], [1, deepen(fill, shade)]]); ctx.fillRect(0, 0, 1526, 2160); }
  }

  /* ритейл */
  L.retail = function (C) {
    var ctx = C.ctx, R = C.R, dark = C.theme === 'dark', S = R.bg, I = R.accS;
    var nb = dark && blackBrand(S), pillB = nb ? tone2(S) : dark ? I : S;
    var page = dark ? S : I, ink = nb ? readable(I, S, 4.5) : dark ? readable(I, S, 3) : readable(S, I, 3);
    pageBg(C, page, dark && !nb ? 0.3 : 0);
    var pageBot = nb ? S : dark ? pageAt(S, 0.3, 1590) : page;
    var lg = drawLogo(C, [91.6, 88.6, 548.5, 147], page, 'l', { color: ink }), lb = lg[1] + lg[3], hb;
    if (R.offer === 'combo') {
      var cr = combo(C, 154, Math.max(263, lb + 80), 176, 1218, 'center', ink, pillB, nb ? readable(I, pillB, 4.5) : dark ? readable(S, I, 3) : readable(I, S, 3), { sheet: page, ref: [[154, 250, 1372, 360]] });
      hb = cr.bottom;
    } else {
      var lines = headLines(R), size = fitSize(ctx, lines, 300, 1386, 800, -0.05), ls = -0.05 * size, pitch = 0.972 * size;
      var h = 0.72 * size + pitch, top = Math.max(528 - h / 2 - 10, lb + 80);
      var b1 = top + 0.72 * size;
      putBlock(ctx, [lines[0], lines[1]].map(function (t, i) { return { s: t, x: 763 - measure(ctx, t, size, 800, ls) / 2, base: b1 + i * pitch, size: size, weight: 800, ls: ls }; }), ink, [[154, top, 1372, top + h]]);
      hb = b1 + pitch;
    }
    drawPhone(C, 501.7, Math.max(846, hb + 64), 520, R.screen);
    ctx.fillStyle = lgrad(ctx, 0, 1470, 0, 1590, [[0, rgba(pageBot, 0)], [1, pageBot]]); ctx.fillRect(0, 1470, 1526, 120); ctx.fillStyle = lgrad(ctx, 0, 1590, 0, 2160, [[0, pageBot], [1, dark ? deepen(S, 0.3) : page]]); ctx.fillRect(0, 1590, 1526, 570);
    var steps = stepsList(R).filter(function (s) { return !s.qr2; });
    var FFr = dark ? finalFill(R, deepen(S, 0.3)) : null, sink = bodyInk(pageBot, ink), chipFill = dark && FFr.mid && !nb ? 'rgba(255,255,255,.22)' : sink, chipInk = dark && FFr.mid && !nb ? '#ffffff' : readable(page, sink);
    drawSteps(C, steps, { x0: 0, tx: 91.6, tw: 799.4, fs: 32.5, y0: 1634, gap: 47.8, padTop: 0, noteGap: 14, rowH: 23, circle: null, txt: sink, noteCol: noteC(sink, pageBot, 0.3), chipFill: chipFill, chipInk: chipInk, lastChipFill: nb ? ink : dark ? FFr.fill : lastStepColor(R, pageBot), lastChipInk: nb ? readable(S, ink) : dark ? FFr.ink : onFill(lastStepColor(R, pageBot)) });
    drawQr(C, R.link1, 1084.4, 1618, 350, { under: nb ? S : dark ? pageAt(S, 0.3, 1793) : page });
    drawFooter(C, 0, 2048, 1526, 112, nb ? S : dark ? '#efeff2' : INK, 30);
  };

  /* HoReCa */
  L.horeca = function (C) {
    var ctx = C.ctx, R = C.R, dark = C.theme === 'dark', S = R.bg, I = R.accS, cb = R.offer === 'combo';
    var nb = dark && blackBrand(S), pillB = nb ? tone2(S) : dark ? I : S;
    var page = dark ? S : I, ink = nb ? readable(I, S, 4.5) : dark ? readable(I, S, 3) : readable(S, I, 3);
    pageBg(C, page, dark && !nb ? 0.3 : 0);
    drawPhone(C, cb ? 723 : 680, 272.9, cb ? 710 : 750, R.screen);
    /* фото снизу, верх плавно уходит в фон */
    ctx.save();
    var ph = 590, py = 1461;
    if (R.cover) {
      drawCover(C, 0, py, 1526, ph, 0);
      /* фото чистое; переход в фон выше кромки: первые ряды фото растянуты вверх, размыты по горизонтали и растворены */
      var ha = ctx.getTransform().a, hw = Math.ceil(1526 * ha), hh = Math.ceil(56 * ha), hc = document.createElement('canvas');
      hc.width = hw; hc.height = hh; var hx = hc.getContext('2d');
      hx.filter = 'blur(' + Math.round(60 * ha) + 'px)';
      hx.drawImage(ctx.canvas, -120 * ha, Math.ceil((py + 1) * ha), ctx.canvas.width, Math.max(1, Math.floor(19 * ha)), -120 * ha, 0, hw + 240 * ha, hh);
      hx.filter = 'none'; hx.globalCompositeOperation = 'destination-in';
      var hg = hx.createLinearGradient(0, 0, 0, hh); hg.addColorStop(0, 'rgba(0,0,0,0)'); hg.addColorStop(0.35, 'rgba(0,0,0,0.18)'); hg.addColorStop(0.7, 'rgba(0,0,0,0.55)'); hg.addColorStop(1, 'rgba(0,0,0,1)'); hx.fillStyle = hg; hx.fillRect(0, 0, hw, hh);
      ctx.drawImage(hc, 0, py - 56, 1526, 56);
    } else {
      var strip = page === S ? deepen(S, 0.14) : S;
      ctx.fillStyle = strip; ctx.fillRect(0, py, 1526, ph); rect('cover', 0, py, 1526, ph);
      drawLogo(C, [1526 * 0.2, py + ph * 0.25, 1526 * 0.6, ph * 0.5], strip, 'c');
    }
    ctx.restore();
    drawLogo(C, [91.6, 88.6, 493, 132.1], page, 'l', { color: ink });
    var y = 299, hbot;
    if (cb) {
      var r = combo(C, 91.6, 296.4, 100, 532, 'left', ink, pillB, nb ? readable(I, pillB, 4.5) : dark ? readable(S, I, 3) : readable(I, S, 3), { sheet: page, minSmall: 28, ink: true, ref: [[91, 270, 620, 400]] });
      y = r.bottom + 60 - 0; hbot = r.bottom;
    } else {
      var lines = headLines(R), size = fitSize(ctx, lines, 167.5, 523, 800, -0.05), ls = -0.05 * size, b1 = 299 + 0.72 * size;
      hbot = b1 + 181.2 / 167.5 * size; putBlock(ctx, [{ s: lines[0], x: 91.6 - inkLeft(ctx, lines[0], size, 800), base: b1, size: size, weight: 800, ls: ls }, { s: lines[1], x: 91.6 - inkLeft(ctx, lines[1], size, 800), base: b1 + 181.2 / 167.5 * size, size: size, weight: 800, ls: ls }], ink, [[91, 270, 620, 400]]);
    }
    var steps = stepsList(R).filter(function (s) { return !s.qr2; });
    var FFh = dark ? finalFill(R, deepen(page, 0.12)) : null, hink = bodyInk(dark ? deepen(page, 0.12) : page, ink);
    var hys = drawSteps(C, steps, { x0: 0, tx: 91.6, tw: 524, fs: 32.5, y0: hbot + 84, gap: 40, padTop: 0, rowH: 23, noNote: true, circle: null, txt: hink, chipFill: dark && FFh.mid && !nb ? 'rgba(255,255,255,.22)' : hink, chipInk: dark && FFh.mid && !nb ? '#ffffff' : readable(page, hink), lastChipFill: nb ? ink : dark ? FFh.fill : lastStepColor(R, page), lastChipInk: nb ? readable(S, ink) : dark ? FFh.ink : onFill(lastStepColor(R, page)) });
    var qs = Math.max(380, Math.min(440, py - 56 - hys.bottom - 160)), qy = hys.bottom + (py - 56 - hys.bottom - qs) / 2;
    drawQr(C, R.link1, 91.6, qy, qs, { under: pageAt(page, dark && !nb ? 0.3 : 0, qy + qs / 2) });
    drawFooter(C, 0, 2048, 1526, 112, nb ? S : dark ? INK : '#efeff2', 30);
  };

  /* сфера услуг: конверт */
  function envelope(C, S, I) {
    var ctx = C.ctx, R = C.R, X0 = 538, X1 = 1392, AX = 965, YT = 1064, YB = 1607;
    part('envelope', 'Конверт', X0, 808, X1 - X0, YB - 808);
    function front() {
      ctx.beginPath();
      ctx.moveTo(X0, YT); ctx.lineTo(572, YT); ctx.lineTo(900, 1307);
      ctx.arcTo(AX, 1256, 1030, 1307, 60); ctx.lineTo(1030, 1307);
      ctx.lineTo(1358, YT); ctx.lineTo(X1, YT);
      ctx.lineTo(X1, YB - 38); ctx.arcTo(X1, YB, X1 - 38, YB, 38);
      ctx.lineTo(X0 + 38, YB); ctx.arcTo(X0, YB, X0, YB - 38, 38); ctx.closePath();
    }
    /* задний клапан */
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.16)'; ctx.shadowBlur = 36; ctx.shadowOffsetY = 10;
    ctx.beginPath(); ctx.moveTo(X0, YT); ctx.arcTo(AX, 716, X1, YT, 45); ctx.lineTo(X1, YT); ctx.closePath();
    ctx.fillStyle = '#EEEEE8'; ctx.fill();
    ctx.restore();
    /* уголки внутренней стороны */
    [[X0, 1, 580.5], [X1, -1, 1352.1]].forEach(function (c) {
      var g = ctx.createLinearGradient(c[0], 1000, c[0], YT); g.addColorStop(0, '#CFCFCA'); g.addColorStop(1, '#E4E4DE');
      ctx.beginPath(); ctx.moveTo(c[0], YT); ctx.lineTo(c[0], 1012); ctx.lineTo(c[2], 990); ctx.lineTo(c[2], YT); ctx.closePath();
      ctx.fillStyle = g; ctx.fill();
    });
    /* внутренняя сторона: уходит под карту и ниже клапанов */
    var ig = ctx.createLinearGradient(0, YT, 0, 1340); ig.addColorStop(0, '#D4D4CF'); ig.addColorStop(1, '#E4E4DE');
    ctx.fillStyle = ig; ctx.fillRect(X0, YT - 1, X1 - X0, 1340 - YT);
    /* карта */
    var cx = 580.5, cy = 808, cw = 771.6, ch = 647.7;
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.26)'; ctx.shadowBlur = 44; ctx.shadowOffsetY = 14;
    fillRR(ctx, cx, cy, cw, ch, 79, S); ctx.restore();
    ctx.save(); rr(ctx, cx, cy, cw, ch, 79); ctx.clip();
    drawLogo(C, [cx + 39.4, cy + 28, 318.8, 85.4], S, 'l');
    drawCover(C, cx, cy + 141.4, cw, 296.3, 0, { noLogo: true });
    ctx.restore();
    /* передняя часть: общая тень и заливка */
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.24)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 14;
    front(); ctx.fillStyle = '#F7F7F3'; ctx.fill();
    ctx.restore();
    ctx.save(); front(); ctx.clip();
    /* тень карты внутрь конверта */
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.28)'; ctx.shadowBlur = 36; ctx.shadowOffsetX = 5000; ctx.shadowOffsetY = 12;
    fillRR(ctx, cx - 5000, cy, cw, ch, 79, '#000'); ctx.restore();
    /* кромка нижнего клапана: мягкая тень на боковых клапанах */
    ctx.save();
    ctx.beginPath(); ctx.moveTo(380, 900); ctx.lineTo(560, 1573); ctx.lineTo(900, 1307); ctx.arcTo(AX, 1256, 1030, 1307, 60); ctx.lineTo(1030, 1307); ctx.lineTo(1370, 1573); ctx.lineTo(1550, 900); ctx.closePath(); ctx.clip();
    var eg = ctx.createLinearGradient(560, 0, 1370, 0);
    eg.addColorStop(0, 'rgba(0,0,0,0)'); eg.addColorStop(.22, 'rgba(0,0,0,.14)'); eg.addColorStop(.5, 'rgba(0,0,0,.14)'); eg.addColorStop(.78, 'rgba(0,0,0,.14)'); eg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.strokeStyle = eg; ctx.lineWidth = 6; ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(0,0,0,.12)'; ctx.shadowBlur = 6;
    ctx.beginPath(); ctx.moveTo(560, 1573); ctx.lineTo(900, 1307); ctx.arcTo(AX, 1256, 1030, 1307, 60); ctx.lineTo(1030, 1307); ctx.lineTo(1370, 1573); ctx.stroke();
    ctx.restore();
    /* мягкие складки боковых клапанов */
    ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.12)'; ctx.lineWidth = 3; ctx.shadowColor = 'rgba(0,0,0,.12)'; ctx.shadowBlur = 4;
    [[572, YT, 900, 1307], [1358, YT, 1030, 1307]].forEach(function (l) {
      var g2 = ctx.createLinearGradient(l[0], l[1], l[2], l[3]); g2.addColorStop(0, 'rgba(0,0,0,.02)'); g2.addColorStop(.5, 'rgba(0,0,0,.12)'); g2.addColorStop(1, 'rgba(0,0,0,.02)');
      ctx.strokeStyle = g2; ctx.beginPath(); ctx.moveTo(l[0], l[1] + 1); ctx.lineTo(l[2], l[3] + 1); ctx.stroke();
    });
    ctx.restore();
    /* боковое и нижнее затемнение */
    ctx.fillStyle = lgrad(ctx, 0, YB - 70, 0, YB, [[0, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.07)']]); ctx.fillRect(X0, YB - 70, X1 - X0, 70);
    ctx.fillStyle = lgrad(ctx, X0, 0, X1, 0, [[0, 'rgba(0,0,0,.04)'], [.14, 'rgba(0,0,0,0)'], [.86, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,0,.04)']]); ctx.fillRect(X0, YT, X1 - X0, YB - YT);
    ctx.restore();
  }
  L.service = function (C) {
    var ctx = C.ctx, R = C.R, dark = C.theme === 'dark', S = R.bg, I = R.accS, cb = R.offer === 'combo';
    var nb = dark && blackBrand(S);
    ctx.fillStyle = S; ctx.fillRect(0, 0, 1526, 2160);
    var cardFill = dark ? null : INK, backCol = S;
    if (dark) {
      ctx.save(); pixClip(ctx, 0, 0, 1526, 586);
      drawCover(C, 0, 0, 1526, 586, 0);
      ctx.restore();
      /* баннер чистый; переход в фон ниже кромки: последние ряды баннера растянуты, размыты по горизонтали и растворены в S к y=740 */
      var ta = ctx.getTransform().a, tw = Math.ceil(1526 * ta), th = Math.ceil(154 * ta), tc = document.createElement('canvas');
      tc.width = tw; tc.height = th; var tx = tc.getContext('2d');
      tx.filter = 'blur(' + Math.round(60 * ta) + 'px)';
      tx.drawImage(ctx.canvas, -120 * ta, Math.floor(566 * ta), ctx.canvas.width, Math.max(1, Math.floor(19 * ta)), -120 * ta, 0, tw + 240 * ta, th);
      /* у самой кромки слабее размытие (деталь баннера продолжается), глубже уходит в сильное */
      var ac = document.createElement('canvas'); ac.width = tw; ac.height = th; var ax = ac.getContext('2d');
      ax.filter = 'blur(' + Math.round(24 * ta) + 'px)';
      ax.drawImage(ctx.canvas, -120 * ta, Math.floor(574 * ta), ctx.canvas.width, Math.max(1, Math.floor(11 * ta)), -120 * ta, 0, tw + 240 * ta, th);
      ax.filter = 'none'; ax.globalCompositeOperation = 'destination-in';
      var ag = ax.createLinearGradient(0, 0, 0, th * 0.7); ag.addColorStop(0, 'rgba(0,0,0,1)'); ag.addColorStop(1, 'rgba(0,0,0,0)'); ax.fillStyle = ag; ax.fillRect(0, 0, tw, th);
      tx.filter = 'none'; tx.drawImage(ac, 0, 0);
      tx.globalCompositeOperation = 'destination-in';
      var fg = tx.createLinearGradient(0, 0, 0, th); fg.addColorStop(0, 'rgba(0,0,0,1)'); fg.addColorStop(0.3, 'rgba(0,0,0,0.55)'); fg.addColorStop(0.65, 'rgba(0,0,0,0.18)'); fg.addColorStop(1, 'rgba(0,0,0,0)'); tx.fillStyle = fg; tx.fillRect(0, 0, tw, th);
      ctx.drawImage(tc, 0, 586, 1526, 154);
      ctx.fillStyle = lgrad(ctx, 0, 760, 0, 2060, [[0, rgba(S, 0)], [1, deepen(S, 0.55)]]); ctx.fillRect(0, 760, 1526, 1400);
      backCol = deepen(S, 0.3);
    } else {
      drawLogo(C, [10, 192.2, 1506, 403.6], S, 'c', { color: readable(I, S, 3) });
    }
    /* большая карточка */
    var TY = 760, TH = 864;
    var cardBg = nb ? tone2(S) : dark ? mix(S, '#ffffff', 0.1) : INK, plateK = 0;
    if (dark && !nb) { while (contrast('#ffffff', mix(cardBg, '#000000', plateK)) < 5.2 && plateK < 0.8) plateK += 0.05; cardBg = mix(cardBg, '#000000', plateK); }
    fillRR(ctx, 112, TY, 1297, TH, dark ? [30, 500, 50, 30] : [60, 500, 50, 60], nb ? cardBg : dark ? 'rgba(255,255,255,.10)' : INK);
    if (dark && plateK) fillRR(ctx, 112, TY, 1297, TH, [30, 500, 50, 30], 'rgba(0,0,0,' + plateK + ')');
    var tcol = '#ffffff', sc = txOn(cardBg, 28);
    drawQr(C, R.link1, 172, TY + 60, 320, { under: cardBg });
    var subTxt = R.sub.charAt(0).toLowerCase() + R.sub.slice(1) + (R.sub.length <= 16 ? ' при сохранении карты в телефон' : '');
    var hy = TY + 60 + 320 + 40, sb;
    if (cb) {
      var pf, pi;
      if (dark) { pf = tcol; pi = readable(cardBg, pf, 4.5); }
      else if (contrast(S, INK) < 1.8) { pf = '#ffffff'; pi = readable(S, '#ffffff'); }
      else { pf = S; pi = readable(INK, S, 4.5); }
      var r = combo(C, 172, hy, 60, 360, 'left', tcol, pf, pi, { minSmall: 28, ink: true, pin: true });
      sb = r.bottom + 32;
    } else {
      var lines = headLines(R), fs = fitSize(ctx, lines, 74, 360, 700, -0.027), ls = -0.027 * fs;
      putBlock(ctx, [{ s: lines[0], x: 172 - inkLeft(ctx, lines[0], fs, 700), base: hy + fs * 0.6 + 0.383 * fs, size: fs, weight: 700, ls: ls }, { s: lines[1], x: 172 - inkLeft(ctx, lines[1], fs, 700), base: hy + 1.2 * fs + fs * 0.6 + 0.383 * fs, size: fs, weight: 700, ls: ls }], tcol);
      sb = hy + 1.2 * fs + 0.983 * fs + 36;
    }
    var sb1 = textBlock(ctx, subTxt, 172, sb, { size: 30, w: 360, color: sc, lh: 1.35, trim: true }); rect('sub', 172, sb, sb1.width, sb1.height);
    var iy = Math.max(1548, sb + sb1.height + 40);
    ctx.save(); ctx.globalAlpha = 0.75; ctx.strokeStyle = sc; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(181, iy + 2); ctx.lineTo(181, iy + 23); ctx.moveTo(172, iy + 15); ctx.lineTo(181, iy + 24); ctx.lineTo(190, iy + 15); ctx.stroke(); ctx.restore();
    textBlock(ctx, 'Инструкция по установке', 211, iy + 2, { size: 28, w: 606 - 32 - 211, color: sc, lh: 1.35, alpha: 0.85, trim: true });
    ctx.save(); ctx.translate(1392, 1607); ctx.scale(0.92, 0.92); ctx.translate(-1392, -1607);
    envelope(C, S, I);
    ctx.restore();
    /* шаги */
    var steps = stepsList(R), bgS = dark ? backCol : S, col = bodyInk(dark ? backCol : S, dark ? null : readable(I, S, 3)), fs2 = 32;
    var data = [steps[0], steps[1], steps[2]], k = fs2 / 20, nc = noteC(col, bgS, 0.3), TB = TY + TH, CD = 52, gT = 18;
    var cw = data.map(function (s, i) {
      var t = textBlock(ctx, s.title, 0, 0, { size: fs2, w: i === 0 ? 520 : 400, measureOnly: true, lh: 1.35 }), w = t.width, h = CD + gT + t.height;
      if (i === 0 && s.note) { var n = textBlock(ctx, s.note, 0, 0, { size: fs2, w: 520, measureOnly: true, lh: 1.35 }); h += 14 + 0.5 * fs2 + n.height; w = Math.max(w, n.width); }
      if (s.chip) w = measure(ctx, s.title, fs2, 700, 0) + 17.1 * k + 9.4 * k + 20 * k + measure(ctx, '+' + s.chip + '₽', 32.5 * k, 700, 0) + 5.4 * k;
      return { w: w, h: h };
    });
    var hmax = Math.max(cw[0].h, cw[1].h, cw[2].h), yT = TB + Math.max(72, (2048 - TB - hmax) / 2);
    var G = Math.max(56, Math.min(120, (1297 - cw[0].w - cw[1].w - cw[2].w) / 2)), xs = [112, 112 + cw[0].w + G, 112 + cw[0].w + cw[1].w + 2 * G]; var FFs = dark ? finalFill(R, backCol) : null;
    var lockSv = LOCKINK; if (!lockSv) { col = lockFix(ctx, col, [112, yT, 1409, yT + hmax], BOLD, 700); nc = lockFix(ctx, nc, [112, yT, 112 + 520, yT + hmax], BOLD, 700); LOCKINK = true; }
    try {
      data.forEach(function (s, i) {
        var x = xs[i];
        ctx.save(); ctx.strokeStyle = dark && !nb && i === 2 && !FFs.mid ? FFs.fill : col; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x + 26, yT + 26, 26, 0, 7); /* без своего цвета (белый на цветном фоне) кружок 3 той же полярности, что 1 и 2 */ ctx.stroke(); ctx.restore();
        textMid(ctx, String(i + 1), x + 26, yT + 26, 30, 700, col, 0, 'center');
        var yb = yT + CD + gT;
        var t = textBlock(ctx, s.title, x, yb, { size: fs2, w: i === 0 ? 520 : 400, color: col, lh: 1.35 });
        if (i === 0 && s.note) textBlock(ctx, s.note, x, t.bottom + 14 + 0.5 * fs2, { size: fs2, w: 520, color: nc, lh: 1.35 });
        if (s.chip) { var tw = measure(ctx, s.title, fs2, 700, 0), cf = nb && i === 2 ? readable(I, backCol, 4.5) : col, ci = readable(bgS, cf); if (dark && !nb && i === 2) { cf = FFs.fill; ci = FFs.ink; } else if (dark && !nb && FFs.mid) { cf = 'rgba(255,255,255,.22)'; ci = '#ffffff'; } drawChip(C, x + tw + 17.1 * k, yb + 0.36 * fs2, s.chip, k, cf, ci); }
      });
    } finally { if (!lockSv) LOCKINK = false; }
    rect('text', 112, yT, 1297, hmax);
    data.forEach(function (s, i) { part('step' + (i + 1), 'Шаг ' + (i + 1), xs[i], yT, cw[i].w, cw[i].h); });
    drawFooter(C, 0, 2048, 1526, 112, nb ? S : INK, 30);
  };


  /* премиум: тихая открытка, один акцент, без шагов, плашек и градиентов на листе. Размеры в долях ширины листа W.
     Отступы мерятся по видимым пикселям: края букв, чёрные модули QR, край карты. Лишнее место уходит в поля сверху и снизу (0.47 : 0.53) */
  /* цвет подарка: самый насыщенный из фирменных (фон, акцент, текст) с хромой >= 0.05, яркость доводится до контраста с сохранением хромы; иначе белый или почти чёрный */
  function giftColor(R, sheet, min, fallback) {
    var best = null, bc = 0.05;
    [R.bg, R.acc, R.txt].forEach(function (h) { var c = toOk(h).C; if (c >= bc) { bc = c; best = h; } });
    return best ? readable(best, sheet, min) : fallback;
  }
  /* карта сливается с тёмным листом (контраст < 1.35): карту не трогаем, лист того же тона светлее или темнее */
  function sheetAway(sheet, card) {
    if (contrast(sheet, card) >= 1.35) return sheet;
    var o = toOk(sheet), first = lum(card) > lum(sheet) ? -1 : 1, res = sheet;
    for (var d = 0; d < 2; d++) {
      var dir = d ? -first : first, L = o.L, h = sheet;
      for (var i = 0; i < 60 && contrast(h, card) < 1.35; i++) { L += dir * 0.01; if (L > 0.6 || L < 0.03) break; h = fromOk(L, o.C, o.H); }
      if (contrast(h, card) >= 1.35) return h;
      if (!d) res = h;
    }
    return res;
  }
  function premPalette(R, dark, card) {
    var o = toOk(R.bg), sheet, acc, ink, mut;
    if (dark) {
      sheet = o.L < 0.3 ? R.bg : fromOk(0.17, Math.min(o.C, 0.05), o.H);
      if (card) sheet = blackBrand(card) ? '#19191B' : sheetAway(sheet, card);
      acc = giftColor(R, sheet, 6, '#ffffff'); ink = '#ffffff'; mut = noteC('#ffffff', sheet);
    } else {
      sheet = '#ffffff';
      acc = giftColor(R, sheet, 4.5, INK); ink = INK; mut = noteC(INK, sheet);
    }
    return { sheet: sheet, acc: acc, ink: ink, mut: mut };
  }
  /* строки подарка из существующих формулировок */
  function giftLines(R) {
    var hl = headLines(R);
    return R.offer === 'combo' ? [hl[0] + ' ' + hl[1], R.kindAnd + ' до ' + R.pct + '%'] : [hl[0] + ' ' + hl[1]];
  }
  /* QR в порядке «главный первым»: [[ссылка, подпись], ...] */
  function qrPairs(R) {
    if (!R.both) return [[R.link1, '']];
    return R.mainQr === 'wallet' ? [[R.link1, 'Wallet'], [R.link2, 'Telegram']] : [[R.link2, 'Telegram'], [R.link1, 'Wallet']];
  }
  var HINT = 'Отсканируй QR-код с помощью камеры телефона';
  /* видимые границы строки: asc/desc от базовой линии, l/r от точки вставки */
  function inkOf(ctx, s, size, weight, ls) {
    var rm = /^(.*\d)₽$/.exec(s);
    if (rm) { var a = inkOf(ctx, rm[1], size, weight, ls), b = inkOf(ctx, '₽', size, weight, ls), wa = measure(ctx, rm[1], size, weight, ls); return { asc: Math.max(a.asc, b.asc), desc: Math.max(a.desc, b.desc), l: a.l, r: wa + 0.06 * size + b.r, w: wa + 0.06 * size + b.w }; }
    ctx.font = fnt(size, weight); if (LS_NATIVE) ctx.letterSpacing = (ls || 0) + 'px';
    var m = ctx.measureText(s); if (LS_NATIVE) ctx.letterSpacing = '0px';
    return { asc: m.actualBoundingBoxAscent, desc: m.actualBoundingBoxDescent, l: -m.actualBoundingBoxLeft, r: m.actualBoundingBoxRight, w: m.width };
  }
  /* видимая часть логотипа в боксе (пробная отрисовка на пустом холсте, записи подсветки стираются): [x, y, w, h] от угла бокса */
  function premLogoDry(C, box, under, align, o) {
    var real = C.ctx, M = 24, sc = document.createElement('canvas'), bw = Math.ceil(box[2]), bh = Math.ceil(box[3]);
    sc.width = bw + 2 * M; sc.height = bh + 2 * M; var sx = sc.getContext('2d', { willReadFrequently: true });
    var ur = parseHex(under) || [255, 255, 255];
    sx.fillStyle = toHex(ur); sx.fillRect(0, 0, sc.width, sc.height);
    C.ctx = sx; var sr = RAW, sn = NOLOG; RAW = true; NOLOG = true;
    try { drawLogo(C, [M, M, box[2], box[3]], under, align, o); } finally { C.ctx = real; RAW = sr; NOLOG = sn; }
    delete C.rects.logo; delete C.wk.logo;
    var d = sx.getImageData(0, 0, sc.width, sc.height).data, x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (var yy = 0; yy < sc.height; yy++) for (var xx = 0; xx < sc.width; xx++) {
      var i = (yy * sc.width + xx) * 4;
      if (Math.max(Math.abs(d[i] - ur[0]), Math.abs(d[i + 1] - ur[1]), Math.abs(d[i + 2] - ur[2])) > 14) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (yy < y0) y0 = yy; if (yy > y1) y1 = yy; }
    }
    if (x1 < 0) return [0, 0, box[2], box[3]];
    return [x0 - M, y0 - M, x1 + 1 - x0, y1 + 1 - y0];
  }
  /* подарок: размеры строк по видимым краям */
  function giftInk(ctx, lines, size) {
    var lh = 1.02 * size, m = lines.map(function (t) { return inkOf(ctx, t, size, 600, -0.03 * size); }), last = m[m.length - 1];
    return { m: m, lh: lh, h: m[0].asc + (lines.length - 1) * lh + last.desc };
  }
  function premGift(C, lines, cx, inkTop, size, color) {
    var ctx = C.ctx, g = giftInk(ctx, lines, size), ws = lines.map(function (t, i) { return g.m[i].r - g.m[i].l; }), mw = Math.max.apply(null, ws);
    lines.forEach(function (t, i) { put(ctx, t, cx - (g.m[i].l + g.m[i].r) / 2, inkTop + g.m[0].asc + i * g.lh, size, 600, color, -0.03 * size); });
    rect('headline', cx - mw / 2, inkTop, mw, g.h);
    return g.h;
  }
  /* строка «На что действует»: кегль фиксированный, перенос по ширине w */
  function subInk(ctx, R, size, w) {
    var bk = textBlock(ctx, R.sub, 0, 0, { size: size, w: w, lh: 1.3, ls: -0.01, weight: 500, align: 'center', measureOnly: true });
    var m = bk.lines.map(function (ln) { return inkOf(ctx, ln.toks.map(function (t) { return t.s; }).join(' '), size, 500, -0.01 * size); });
    return { size: size, w: w, asc: m[0].asc, width: bk.width, h: m[0].asc + (m.length - 1) * 1.3 * size + m[m.length - 1].desc };
  }
  function premSubDraw(C, sb, cx, inkTop, color) {
    var y = inkTop - 0.72 * sb.size + sb.asc;
    textBlock(C.ctx, C.R.sub, cx - sb.w / 2, y, { size: sb.size, w: sb.w, color: color, lh: 1.3, ls: -0.01, weight: 500, align: 'center' });
    rect('sub', cx - sb.width / 2, inkTop, sb.width, sb.h);
  }
  function premHintDraw(C, cx, inkTop, size, color, m) {
    var w = m.r - m.l;
    put(C.ctx, HINT, cx - (m.l + m.r) / 2, inkTop + m.asc, size, 500, color, 0); rect('hint', cx - w / 2, inkTop, w, m.asc + m.desc);
  }
  function premCapsInk(ctx, pairs, size) {
    var a = 0, d = 0; pairs.forEach(function (it) { var m = inkOf(ctx, it[1], size, 600, 0); a = Math.max(a, m.asc); d = Math.max(d, m.desc); });
    return { asc: a, desc: d, h: a + d };
  }
  /* поле плашки QR: 4 модуля */
  function qrField(link, size) { return 4 * size / (qrModules(link || 'https://example.com').length + 8); }
  /* высоты колонки по центру листа: items [{h}] и зазоры между ними; поля сверху и снизу 0.47 : 0.53 от остатка */
  function stackTop(total, footTop) { return 0.47 * (footTop - total); }

  /* карта: две тени (короткая плотная и длинная мягкая), тонкий блик по верхнему краю */
  function cardShadow(ctx, W, x, y, w, h, r, fill, dark) {
    var sc = ctx.getTransform().a, L = dark ? [0.5, 0.45] : [0.16, 0.14];
    [[L[0], 0.010, 0.004], [L[1], 0.036, 0.016]].forEach(function (s) {
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,' + s[0] + ')'; ctx.shadowBlur = s[1] * W * sc; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = s[2] * W * sc;
      fillRR(ctx, x, y, w, h, r, fill); ctx.restore();
    });
  }
  function cardGloss(ctx, W, x, y, w, h, r) {
    var lw = 0.0012 * W;
    ctx.save(); rr(ctx, x, y, w, h, r); ctx.clip();
    rr(ctx, x, y, w, h, r); ctx.lineWidth = 2 * lw; ctx.strokeStyle = lgrad(ctx, 0, y, 0, y + 0.07 * w, [[0, 'rgba(255,255,255,.12)'], [1, 'rgba(255,255,255,0)']]); ctx.stroke();
    ctx.restore();
  }

  /* превью карты на шагах «Клиент» и «Карта»: телефон прямо на подложке сцены, без листа; фон холста прозрачный, тень мягкая */
  function cardPreview(C, kind) {
    var ctx = C.ctx, W = C.W, s = 600 / 510, px = (W - 600) / 2, py = (C.H - 1043.5 * s) / 2, sc = ctx.getTransform().a;
    [[0.34, 0.022, 0.006], [0.30, 0.085, 0.03]].forEach(function (a) {
      ctx.save(); ctx.shadowColor = 'rgba(0,0,0,' + a[0] + ')'; ctx.shadowBlur = a[1] * W * sc; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = a[2] * W * sc;
      fillRR(ctx, px + 3.6 * s, py + 2.4 * s, 505.2 * s, 1040.1 * s, 79.5 * s, '#000'); ctx.restore();
    });
    C.prev = true; try { drawPhone(C, px, py, 600, kind); } finally { C.prev = false; }
  }
  L['card-wallet'] = function (C) { cardPreview(C, 'wallet'); };
  L['card-tg'] = function (C) { cardPreview(C, 'tg'); };

  /* премиум с картой: карта как в Telegram (штрихкод, QR на карте никогда нет), под ней отдельные QR (один или два с подписями, между кодами не меньше 0.14W) */
  /* общая белая плашка с двумя QR: 0.82W, поля 0.09W, внутри два кода по 0.27W (без своих плашек) с подписями и тонкой линией между половинами */
  function twoPlateH(W, q, cs, cap) { return 0.045 * W + q + 0.022 * W + cap.h + 0.045 * W; }
  function drawTwoPlate(C, pairs, y, W, q, cs, cap, dark, under) {
    var ctx = C.ctx, pad = 0.045 * W, pw = 2 * (q + 2 * pad), px = (W - pw) / 2, ph = twoPlateH(W, q, cs, cap);
    /* поле до кода одинаковое со всех сторон; радиус = поле + 3.5 модуля меньшего из кодов (у него метки круче) */
    var nmax = Math.max.apply(null, pairs.map(function (it) { return qrModules(it[0] || 'https://example.com').length; }));
    rect('plate', px, y, pw, ph);
    plateRR(C, px, y, pw, ph, pad + 3.5 * q / nmax, under);
    ctx.fillStyle = 'rgba(0,0,0,0.10)'; ctx.fillRect(W / 2 - 0.00075 * W, y + pad, 0.0015 * W, q);
    pairs.forEach(function (it, i) {
      var cx = px + pw * (i === 0 ? 0.25 : 0.75), qx = cx - q / 2;
      drawQr(C, it[0], qx, y + pad, q, { bare: true });
      var ci = inkOf(ctx, it[1], cs, 600, 0); put(ctx, it[1], cx - (ci.l + ci.r) / 2, y + pad + q + 0.022 * W + cap.asc, cs, 600, INK, 0);
    });
    return ph;
  }
  /* светлый лист при двух кодах: мягкий тон бренда, чтобы белая плашка читалась; грязно-розовое и тёплое заменяется нейтральным серым */
  function twoSheet(R) {
    var o = toOk(R.bg), deg = (o.H * 180 / Math.PI + 360) % 360;
    if (o.C < 0.03 || deg < 70 || deg > 320) return '#F2F2F4';
    return fromOk(0.95, Math.min(0.02, o.C * 0.25), o.H);
  }
  /* ---------- премиум с картой: три темы шаблона ----------
     color: ровный лист в цвете бренда с мягким переходом; light: белый лист, вторая строка в цвете бренда; dark: лучи света.
     Карта: логотип, баннер клиента на всю ширину, внизу поле из R.cardLabel и «ИМЯ / Анна», без штрихкода и без кодов. */
  function hash2(x, y) { var h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; h ^= h >>> 16; return (h >>> 0) / 4294967296; }
  var GRAIN = null;
  /* постоянное зерно: одно и то же при каждой перерисовке */
  function grainPattern() {
    if (GRAIN) return GRAIN;
    var nz = document.createElement('canvas'); nz.width = nz.height = 256;
    var nx = nz.getContext('2d'), im = nx.createImageData(256, 256);
    for (var y = 0; y < 256; y++) for (var x = 0; x < 256; x++) { var i = (y * 256 + x) * 4, v = hash2(x + 17, y + 91) * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 14; }
    nx.putImageData(im, 0, 0); return (GRAIN = nz);
  }
  var RAYS = {}, RAYS_N = 0;
  /* лучи света для тёмной темы: считаются попиксельно один раз на цвет, размер и светлость карты */
  function raysCanvas(HH, CC, dkCard, gw, W) {
    var key = [HH.toFixed(3), CC.toFixed(3), dkCard ? 1 : 0, gw].join('|');
    if (RAYS[key]) return RAYS[key];
    var gh = Math.round(gw * 2160 / W), gc = document.createElement('canvas'); gc.width = gw; gc.height = gh;
    var gx = gc.getContext('2d'), gi = gx.createImageData(gw, gh), D = gi.data, ramp = [];
    var hd = toOk('#d4af37').H > 3.2 ? HH : HH * 57.3, yel = hd > 70 && hd < 115;
    for (var ri = 0; ri <= 255; ri++) {
      var rt = ri / 255;
      ramp.push(parseHex(fromOk(0.085 + (yel ? 0.60 : 0.47) * Math.pow(rt, 0.9), Math.min(CC * 0.9, 0.012 + 0.19 * Math.pow(rt, 0.8)), yel ? HH - (1 - rt) * (HH > 3.2 ? 30 : 0.52) : HH)));
    }
    for (var ps = 0; ps < 3; ps++) ramp = ramp.map(function (_, i) { var q = [0, 0, 0], n = 0; for (var d = -14; d <= 14; d++) { var e = ramp[Math.max(0, Math.min(255, i + d))]; q[0] += e[0]; q[1] += e[1]; q[2] += e[2]; n++; } return [q[0] / n, q[1] / n, q[2] / n]; });
    function ss(a, b, x) { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }
    for (var py = 0; py < gh; py++) for (var px = 0; px < gw; px++) {
      var X = px / gw, Y = py / gw;
      var u4 = X * 1.05 - Y * 0.40 + 0.13 * Math.sin(2.3 * Y + 0.5) + 0.03 * Math.sin(4.1 * Y + 1.5 * X), t4 = u4 * 1.75 + 0.42, f4 = t4 - Math.floor(t4), k4 = Math.floor(t4);
      var v = ss(0, 0.10, f4) * Math.pow(1 - f4, 1.9) * 1.12 * (0.80 + 0.20 * Math.sin(k4 * 1.9 + 2.2 * Y));
      var dc = ss(0.16, 0, Math.max(Math.abs(X - 0.5) - 0.31, Math.abs(Y - 0.69) - 0.245, 0)), dh = ss(0.50, 0.34, Y) * ss(0.60, 0.30, Math.abs(X - 0.5)), dq = ss(0.98, 1.10, Y) * ss(0.55, 0.25, Math.abs(X - 0.5)), df = ss(1.22, 1.36, Y);
      v *= (1 - 0.88 * dh) * (1 - 0.7 * dq) * (1 - 0.92 * df) * (1 - (dkCard ? 0 : 0.45) * dc);
      /* за тёмной картой свет ярче */
      if (dkCard) { var hx = (X - 0.5) / 0.50, hy2 = (Y - 0.69) / 0.42, hg = Math.max(0, 1 - hx * hx - hy2 * hy2); v = Math.min(1, v + 0.34 * hg * hg * (3 - 2 * hg) * (0.7 + 0.6 * v)); }
      var vi = Math.max(0, Math.min(254.999, v * 255)), v0 = Math.floor(vi), vf = vi - v0, ca = ramp[v0], cb = ramp[v0 + 1], dz = hash2(px, py) - 0.5, ii = (py * gw + px) * 4;
      D[ii] = ca[0] + (cb[0] - ca[0]) * vf + dz; D[ii + 1] = ca[1] + (cb[1] - ca[1]) * vf + dz; D[ii + 2] = ca[2] + (cb[2] - ca[2]) * vf + dz; D[ii + 3] = 255;
    }
    gx.putImageData(gi, 0, 0);
    if (RAYS_N >= 10) { RAYS = {}; RAYS_N = 0; }
    RAYS_N++; return (RAYS[key] = gc);
  }
  /* строчная первая буква условия: только если вторая буква строчная (имена, аббревиатуры и «ВИП» не трогаем) */
  function lowFirst(s) {
    if (s.length > 1 && s.charAt(0) !== s.charAt(0).toLowerCase() && s.charAt(1) === s.charAt(1).toLowerCase() && s.charAt(1) !== s.charAt(1).toUpperCase()) return s.charAt(0).toLowerCase() + s.slice(1);
    return s;
  }
  function pcLogoBox(R, x, y, w, k, pd, hh) {
    if (R.logo) {
      var lb = logoBBox(R.logo), lz = sizeOf(R.logo), lr0 = lb[2] / lb[3], hv = Math.min(Math.sqrt(2500 / lr0) * k, 36 * k, 0.5 * w / lr0), lk = hv / lb[3], fw = lz[0] * lk, fh = lz[1] * lk;
      return [x + pd, y + hh / 2 + 2 * k - hv / 2 - lb[1] * lk - 0.1 * fh, fw, 1.2 * fh];
    }
    return [x + pd, y + 17 * k, 0.46 * w, hh - 34 * k];
  }
  function pcCard(C, x, y, w, sheet, dark) {
    var ctx = C.ctx, R = C.R, W = 1526, k = w / 393.3, h = 309 * k, r = 38.9 * k, T = cardTxt(R, R.bg), pd = 26 * k, hh = 72 * k, cv = 151 * k;
    /* края карты на целых пикселях холста: левый и правый столбец без полупрозрачных пикселей */
    var tm = ctx.getTransform(), ex = Math.round(tm.a * x + tm.e), ey = Math.round(tm.d * y + tm.f), ew = Math.max(1, Math.round(tm.a * (x + w) + tm.e) - ex), eh = Math.max(1, Math.round(tm.d * (y + h) + tm.f) - ey);
    x = (ex - tm.e) / tm.a; y = (ey - tm.f) / tm.d; w = ew / tm.a; h = eh / tm.d;
    cardShadow(ctx, W, x, y, w, h, r, sheet, dark);
    fillRR(ctx, x, y, w, h, r, R.bg);
    part('pcard', 'Карта', x, y, w, h);
    var rw = RAW; RAW = true; drawLogo(C, pcLogoBox(R, x, y, w, k, pd, hh), R.bg, 'l', { color: T }); RAW = rw;
    ctx.save();
    rr(ctx, x, y, w, h, r); ctx.clip(); /* баннер режется тем же контуром, что и карта */
    if (R.cover) { pixClip(ctx, x, y + hh, w, cv); drawCoverImg(ctx, R.cover, x, y + hh, w, cv, R.coverPos); rect('cover', x, y + hh, w, cv); }
    ctx.restore();
    var ly = y + hh + cv + 29 * k, vy = ly + 25 * k, lab = R.cardLabel, raw0 = RAW; RAW = true;
    var vr = inkOf(ctx, 'Анна', 22 * k, 700, -0.02), lr = inkOf(ctx, 'ИМЯ', 13 * k, 600, 0.02), cw = Math.max(vr.r - vr.l, lr.r - lr.l), rx = x + w - pd - cw;
    textMid(ctx, lab[0].toUpperCase(), x + pd, ly, 13 * k, 600, T, 0.02 * 13 * k, 'left'); textMid(ctx, lab[1], x + pd, vy, 22 * k, 700, T, -0.02 * 22 * k, 'left');
    textMid(ctx, 'ИМЯ', rx, ly, 13 * k, 600, T, 0.02 * 13 * k, 'left'); textMid(ctx, 'Анна', rx, vy, 22 * k, 700, T, -0.02 * 22 * k, 'left');
    RAW = raw0;
    cardGloss(ctx, W, x, y, w, h, r);
    return h;
  }
  L['premium-card'] = function (C) {
    var ctx = C.ctx, R = C.R, theme = C.theme === 'color' || C.theme === 'dark' ? C.theme : 'light', W = 1526, H = 2048, cxm = W / 2, sc = ctx.getTransform().a;
    var pairs = qrPairs(R).slice().sort(function (a, b) { return a[1] === 'Wallet' ? -1 : b[1] === 'Wallet' ? 1 : 0; }), lines = giftLines(R);
    var hb = null, hc0 = -1;
    [R.bg, R.acc, R.txt].forEach(function (h) { var c = toOk(h); if (c.C > hc0) { hc0 = c.C; hb = c; } });
    if (hb.C < 0.02) hb = { L: hb.L, C: 0, H: 0 }; /* бренд без цвета: оттенка нет, лист нейтральный */
    var HH = hb.H, CC = Math.min(hb.C, 0.22), cbg = toOk(R.bg), dark = theme === 'dark', sheet, ink, acc, mut;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, 2160); ctx.clip();
    if (theme === 'dark') {
      sheet = fromOk(0.10, Math.min(CC, 0.012), HH);
      ctx.fillStyle = sheet; ctx.fillRect(0, 0, W, 2160);
      var gw = Math.max(48, Math.min(763, Math.round(W * sc * 0.5)));
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(raysCanvas(HH, CC, cbg.L < 0.3, gw, W), 0, 0, W, 2160);
      ink = '#ffffff'; acc = '#ffffff'; mut = rgba('#ffffff', 0.65);
    } else if (theme === 'color') {
      var hg0 = HH * 57.3, ylw = hg0 > 60 && hg0 < 125, bl = ylw ? Math.max(hb.L, 0.74) : Math.min(Math.max(hb.L, 0.46), 0.60);
      if (Math.abs(cbg.L - bl) < 0.16 && cbg.C > 0.05) bl = ylw ? 0.90 : 0.40; /* карта близка к листу по светлоте: лист темнеет, у жёлтых светлеет */
      var vg = ctx.createLinearGradient(0, 0, 0, 2160); vg.addColorStop(0, fromOk(bl + 0.035, hb.C, HH)); vg.addColorStop(1, fromOk(bl - 0.035, hb.C, HH));
      ctx.fillStyle = vg; ctx.fillRect(0, 0, W, 2160);
      sheet = fromOk(bl, hb.C, HH);
      ink = pickInk(sheet) === '#ffffff' ? '#ffffff' : INK; if (contrast('#ffffff', sheet) >= 3.6) ink = '#ffffff';
      acc = ink; mut = noteC(ink, sheet);
    } else {
      var vl = ctx.createLinearGradient(0, 0, 0, 2160); vl.addColorStop(0, '#ffffff'); vl.addColorStop(1, fromOk(0.955, Math.min(CC, 0.012), HH));
      ctx.fillStyle = vl; ctx.fillRect(0, 0, W, 2160);
      sheet = fromOk(0.97, Math.min(CC, 0.008), HH); ink = INK; acc = INK; mut = noteC(INK, sheet);
    }
    ctx.globalCompositeOperation = 'overlay'; ctx.fillStyle = ctx.createPattern(grainPattern(), 'repeat'); ctx.fillRect(0, 0, W, 2160); ctx.globalCompositeOperation = 'source-over';
    ctx.restore();
    /* цвет заголовков, выбранный человеком, рисуется как есть */
    if (R.accMan && contrast(R.acc, sheet) >= 1.15 && theme !== 'light') acc = R.acc; /* цвет заголовков, выбранный человеком, только у заголовка */
    if (theme === 'color') { ink = bodyInk(sheet, acc); mut = noteC(ink, sheet); } /* подписи того же цвета, что белый или чёрный заголовок */
    var sub = R.subEmpty ? '' : R.sub, low = lowFirst(sub), two = lines.length === 2;
    var mxw = 0.52 * W, tr = -0.03, gs, short = false;
    /* заголовок двумя строками одного кегля; условие не влезло в строку — уходит мелкой строкой под заголовок */
    var cand = two ? lines : (low ? [lines[0], low] : [lines[0]]);
    for (gs = 0.084 * W; gs > 0.066 * W; gs -= 1) { var okw = cand.every(function (t) { var m = inkOf(ctx, t, gs, 600, tr); return m.r - m.l <= mxw; }); if (okw) break; }
    if (!two && low) { if (gs <= 0.067 * W) gs = 0.084 * W; else short = true; }
    function mid(t, yy, z, wt, c, k) { var i = inkOf(ctx, t, z, wt, k); put(ctx, t, cxm - (i.l + i.r) / 2, yy, z, wt, c, k); }
    var cap0 = inkOf(ctx, '3', gs, 600, tr).asc, lh = 1.1 * gs, y = 0.135 * W + cap0, hTop = 0.135 * W;
    mid(lines[0], y, gs, 600, acc, tr);
    if (two) { y += lh; mid(lines[1], y, gs, 600, theme === 'light' ? mut : acc, tr); }
    else if (short) { y += lh; mid(low, y, gs, 600, mut, tr); }
    var wHead = Math.max.apply(null, (short ? [lines[0], low] : two ? lines : [lines[0]]).map(function (t) { var m = inkOf(ctx, t, gs, 600, tr); return m.r - m.l; }));
    rect('headline', cxm - wHead / 2, hTop, wHead, y - hTop + 0.2 * gs);
    if (short || (two && !sub)) y += 0.02 * W;
    if (!short && sub) {
      var sz = 0.031 * W, BWs = 0.62 * W;
      for (; sz > 0.024 * W; sz -= 0.5) { var q1 = inkOf(ctx, sub, sz, 500, -0.005); if (q1.r - q1.l <= BWs) break; }
      y += 0.062 * W; mid(sub, y, sz, 500, mut, -0.005); rect('sub', cxm - BWs / 2, y - sz, BWs, sz * 1.3); y += 0.005 * W;
    } else if (!short && !sub) y += 0.012 * W;
    var BW = 0.62 * W, bx = cxm - BW / 2, ch = 309 / 393.3 * BW;
    var one = pairs.length === 1, pl = (one ? 0.21 : 0.17) * W, cs = 0.0235 * W, gp = 0.075 * W, cg = 0.022 * W, hc = inkOf(ctx, 'W', cs, 500, 0).asc;
    var yb = H - 0.085 * W - hc - cg - pl, x0 = one ? cxm - pl / 2 : cxm - pl - gp / 2;
    pcCard(C, bx, y + (yb - y - ch) / 2, BW, sheet, dark);
    pairs.forEach(function (it, i) {
      var x = x0 + i * (pl + gp), q = pl / 1.22, p = 0.11 * q;
      plateRR(C, x, yb, pl, pl, p + 3.5 * q / qrModules(it[0] || 'https://example.com').length, sheet); drawQr(C, it[0], x + p, yb + p, q, { bare: true });
      var capT = one ? HINT : it[1], km = inkOf(ctx, capT, cs, 500, 0);
      put(ctx, capT, x + pl / 2 - (km.l + km.r) / 2, yb + pl + cg + hc, cs, 500, ink, 0);
    });
    ctx.save(); drawFooter(C, 0, 2048, W, 112, sheet, 30, false, true, theme === 'color' ? ink : null); ctx.restore();
  };

  /* премиум: логотип, подарок и строка, QR и подсказка по центру */
  L.premium = function (C) {
    var ctx = C.ctx, R = C.R, dark = C.theme === 'dark', W = 1526, cxm = W / 2, P = premPalette(R, dark), sheet = P.sheet, FOOT = 2048;
    ctx.fillStyle = sheet; ctx.fillRect(0, 0, W, 2160);
    var pairs = qrPairs(R), two = pairs.length === 2, lines = giftLines(R);
    if (two && !dark) { sheet = twoSheet(R); ctx.fillStyle = sheet; ctx.fillRect(0, 0, W, 2160); P = { sheet: sheet, acc: giftColor(R, sheet, 4.5, INK), ink: INK, mut: noteC(INK, sheet) }; }
    var lbox = [(W - 0.36 * W) / 2, 0, 0.36 * W, 0.10 * W], lv = premLogoDry(C, lbox, sheet, 'c', { color: P.acc });
    var sb = subInk(ctx, R, 0.032 * W, 0.8 * W), hs = 0.025 * W, hm = inkOf(ctx, HINT, hs, 500, 0), cs = 0.025 * W, cap = two ? premCapsInk(ctx, pairs, cs) : null;
    var G1 = 0.085 * W, G2 = 0.03 * W, G3 = 0.085 * W, GC = 0.02 * W, GP = 0.125 * W;
    var qk = 1, gk = 1, qMax = two ? 0.27 * W : 0.50 * W, qMin = two ? 0.27 * W : 0.42 * W, q = qMax, gs, gi, G4, qh, total, free;
    function fit() {
      gs = fitSize(ctx, lines, 0.105 * W * gk, 0.8 * W, 600, -0.03); gi = giftInk(ctx, lines, gs);
      var fld = dark ? Math.max.apply(null, pairs.map(function (it) { return qrField(it[0], q); })) : 0;
      G4 = Math.max(0.045 * W, 1.15 * fld); qh = two ? twoPlateH(W, q, cs, cap) : q;
      total = lv[3] + G1 + gi.h + G2 + sb.h + G3 + qh + G4 + hm.asc + hm.desc; free = FOOT - total;
      return 0.47 * free >= 1.27 * Math.max(G1, G3, G4);
    }
    var ok = fit();
    for (; !ok && q > qMin; ) { q = Math.max(qMin, q - 0.01 * W); ok = fit(); }
    for (; !ok && gk > 0.6; gk -= 0.02) ok = fit();
    var y = stackTop(total, FOOT);
    drawLogo(C, [cxm - lv[0] - lv[2] / 2 - lbox[2] / 2 + lbox[2] / 2, y - lv[1], lbox[2], lbox[3]], sheet, 'c', { color: P.acc }); y += lv[3] + G1;
    premGift(C, lines, cxm, y, gs, P.acc); y += gi.h + G2;
    premSubDraw(C, sb, cxm, y, P.ink); y += sb.h + G3;
    if (two) drawTwoPlate(C, pairs, y, W, q, cs, cap, dark, sheet);
    else drawQr(C, pairs[0][0], cxm - q / 2, y, q, dark ? { under: sheet } : { bare: true });
    y += qh + G4; premHintDraw(C, cxm, y, hs, P.mut, hm);
    drawFooter(C, 0, 2048, W, 112, sheet, 30);
  };

  /* ---------- API ---------- */
  var Poster = {
    demoCover: null,
    oklab: function (h) { var o = toOk(h); return [o.L, o.C * Math.cos(o.H), o.C * Math.sin(o.H)]; },
    qrStyle: QR_STYLE, qrIcon: QR_ICON, brand: BRAND,
    logoMono: logoMono,
    /* подложка под постером: тон клиента в OKLCH; edge: цвет края листа, контраст к подложке не меньше 1.3 */
    cardInk: cardInk,
    stageTone: function (bg, dark, edge) {
      var o = toOk(bg), L = dark ? 0.34 : 0.92, C = Math.min(o.C, dark ? 0.045 : 0.03), H = o.H;
      if (o.C < 0.02) { C = 0.012; H = 1.2; }
      var hex = fromOk(L, C, H);
      if (edge) for (var i = 0; i < 24 && contrast(hex, edge) < 1.3; i++) { L += (lum(edge) > lum(hex) ? -0.02 : 0.02); L = Math.max(0.05, Math.min(0.98, L)); hex = fromOk(L, C, H); }
      return hex;
    },
    names: NAMES, order: ORDER, sizes: SIZES,
    /* темы шаблона: у «Премиума с картой» ещё «Цветной» */
    themes: function (id) { return id === 'premium-card' ? ['color', 'light', 'dark'] : ['light', 'dark']; },
    themeNames: { color: 'Цветной', light: 'Светлый', dark: 'Тёмный' },
    normLink: normLink, readable: readable, contrast: contrast, parseHex: parseHex, mix: mix, lum: lum,
    drawIcon: function (ctx, st, x, y, s, r) { drawIconSq(ctx, resolve(st), x, y, s, r); },
    size: function (id) { return SIZES[id] || SIZES['uni-v']; },
    /* какие макеты доступны при выбранной карте и условиях */
    available: function (st) {
      var offer = st.offer || 'rub', ch = st.channel || 'tg';
      if (offer === 'combo') return ch === 'both' ? ['uni-v', 'premium', 'premium-card'] : ['uni-v', 'retail', 'horeca', 'service', 'premium', 'premium-card'];
      return ch === 'both' ? ['uni-v', 'uni-h', 'premium', 'premium-card'] : ORDER.slice();
    },
    ready: function () {
      if (!g.document || !document.fonts) return Promise.resolve();
      var jobs = [400, 500, 600, 700, 800].map(function (w) { return document.fonts.load(w + ' 40px Manrope', 'Аа₽Aa0Яя'); });
      return Promise.all(jobs).then(function () { return document.fonts.ready; });
    },
    draw: function (ctx, layoutId, st, pxWidth, opts) {
      opts = opts || {}; INKREC = opts.rec || null; INKPLAY = opts.play || null;
      var theme = st.theme === 'dark' ? 'dark' : 'light';
      if (layoutId.indexOf(':') > 0) { var sp = layoutId.split(':'); layoutId = sp[0]; theme = sp[1]; }
      var fn = L[layoutId] || L['uni-v'], sz = SIZES[layoutId] || SIZES['uni-v'];
      MMPX = (layoutId === 'uni-h' ? 297 : 210) / pxWidth;
      /* два набора карты: Wallet = st, Telegram = st + st.tgCard (что не задано, наследуется). Основной набор для постера: premium всегда Wallet, остальные по главному каналу */
      var RW = resolve(st), RT = st.tgCard ? resolve(Object.assign({}, st, st.tgCard)) : RW;
      var mainTg = layoutId === 'card-tg' ? true : layoutId === 'card-wallet' || layoutId === 'premium' ? false : RW.both ? RW.mainQr === 'tg' : RW.channel === 'tg';
      var R = mainTg ? RT : RW, C = { ctx: ctx, R: R, RW: RW, RT: RT, theme: theme, zones: [], rects: {}, wk: {}, qrs: [], plates: [], kt: [], parts: [], W: sz[0], H: sz[1] };
      CUR = C;
      MAN = []; [RW, RT].forEach(function (r) { if (r.accMan) MAN.push(r.acc); if (r.txtMan) MAN.push(r.txt); });
      ctx.save();
      if (opts.dx || opts.dy) ctx.translate(opts.dx || 0, opts.dy || 0);
      /* целый холст: по Y масштаб подгоняется к его высоте, чтобы последняя строка была закрашена полностью, без светлой каймы */
      var sy = pxWidth / sz[0], cvH = ctx.canvas && ctx.canvas.height;
      if (!opts.dx && !opts.dy && cvH && ctx.canvas.width === pxWidth && Math.abs(cvH - pxWidth * sz[1] / sz[0]) <= 1.5) sy = cvH / sz[1];
      ctx.scale(pxWidth / sz[0], sy); C.base = ctx.getTransform();
      ctx.beginPath(); ctx.rect(0, 0, sz[0], sz[1]); ctx.clip();
      try { fn(C); } finally { INKREC = null; INKPLAY = null; CUR = null; }
      ctx.restore();
      Object.keys(C.wk).forEach(function (k) { if (!C.rects[k]) C.rects[k] = C.wk[k]; });
      var inv = C.base.inverse(), kText = C.kt.map(function (b) { var a = inv.transformPoint({ x: b[0], y: b[1] }), z = inv.transformPoint({ x: b[2], y: b[3] }); return [a.x, a.y, z.x - a.x, z.y - a.y]; });
      var qs = C.qrs.slice().sort(function (a, b) { return b.r[2] - a.r[2]; });
      if (qs.length) {
        C.rects.icon = qs[0].ic;
        if (R.both) { var mk = R.mainQr === 'wallet' ? 'qr1' : 'qr2'; C.rects[mk] = qs[0].r; if (qs[1]) C.rects[mk === 'qr1' ? 'qr2' : 'qr1'] = qs[1].r; }
        else C.rects.qr1 = qs[0].r;
      }
      if (opts.vis && !opts.dx && !opts.dy) { try { visTrim(layoutId + ':' + theme, st, R, C.rects, sz); } catch (e) { /* рамка останется как есть */ } }
      return { kText: kText, plates: C.plates, zones: C.zones, rects: C.rects, parts: C.parts, w: sz[0], h: sz[1], footerNoK: !!C.footerNoK };
    },
    /* пары текст/подложка: контраст по худшей точке под текстом */
    audit: function (layoutId, st) {
      var sz = SIZES[layoutId.split(':')[0]] || SIZES['uni-v'], px = 760;
      var cv = document.createElement('canvas'); cv.width = px; cv.height = Math.round(px * sz[1] / sz[0]);
      var cx = cv.getContext('2d', { willReadFrequently: true }), out = [], k = px / sz[0];
      TXLOG = []; NOTEXT = false; cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height);
      Poster.draw(cx, layoutId, st, px);
      var log = TXLOG; TXLOG = null; NOTEXT = true;
      cx.clearRect(0, 0, cv.width, cv.height); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height);
      Poster.draw(cx, layoutId, st, px); NOTEXT = false;
      function pc(c) { var m = /rgba?\(([^)]+)\)/.exec(c); if (m) { var q = m[1].split(',').map(Number); return q.slice(0, 3); } return parseHex(c) || [0, 0, 0]; }
      function lr(c) { return 0.2126 * s2l(c[0]) + 0.7152 * s2l(c[1]) + 0.0722 * s2l(c[2]); }
      function ac(c) { var m = /rgba\(([^)]+)\)/.exec(c); return m ? Number(m[1].split(',')[3]) : 1; }
      log.forEach(function (t) {
        if (/^(Информация|Номер карты|Доступно бонус|Кэшбек: |Скидка: |Сумма покупок|Добавить в|Apple Wallet|бот|00400045)/.test(t.s) && t.size < 20) return;
        if (t.x1 < 0 || t.y1 < 0 || t.x0 > cv.width || t.y0 > cv.height) return;
        var x0 = Math.max(0, Math.floor(t.x0)), y0 = Math.max(0, Math.floor(t.y0)), w = Math.max(1, Math.min(cv.width - x0, Math.ceil(t.x1 - t.x0))), h = Math.max(1, Math.min(cv.height - y0, Math.ceil(t.y1 - t.y0)));
        var d = cx.getImageData(x0, y0, w, h).data, fg = pc(t.color), a = t.alpha * ac(t.color), worst = 99;
        var rs = [];
        for (var i = 0; i < d.length; i += 4 * 3) {
          var bgc = [d[i], d[i + 1], d[i + 2]], ef = [0, 1, 2].map(function (j) { return fg[j] * a + bgc[j] * (1 - a); });
          var l1 = lr(ef), l2 = lr(bgc); rs.push((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05));
        }
        rs.sort(function (u, v) { return u - v; }); worst = rs[Math.floor(rs.length * 0.04)];
        var best = 0;
        [[255, 255, 255], parseHex(INK)].forEach(function (f) { var q = []; for (var i2 = 0; i2 < d.length; i2 += 12) { var l1 = lr(f), l2 = lr([d[i2], d[i2 + 1], d[i2 + 2]]); q.push((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)); } q.sort(function (u, v) { return u - v; }); best = Math.max(best, q[Math.floor(q.length * 0.04)]); });
        var need = t.large ? 3.0 : 4.5;
        out.push({ at: Math.round(t.x0 / k) + ',' + Math.round(t.y0 / k), text: t.s, color: t.color, size: t.size, ratio: Math.round(worst * 100) / 100, need: need, limit: Math.round(best * 100) / 100, bad: worst < need - 0.15 && worst < best - 0.5 });
      });
      return out;
    },
    /* рендер 1240 px, вырезать зоны QR, прогнать jsQR */
    checkQr: function (layoutId, st) {
      var sz = SIZES[layoutId.split(':')[0]] || SIZES['uni-v'];
      var R = resolve(st), want = [R.link1, R.link2].filter(Boolean);
      if (!R.link1 && !(R.both && R.link2)) return { ok: false, reason: 'Нет ссылки для QR', results: [] };
      function run(px) {
        var cv = document.createElement('canvas'); cv.width = px; cv.height = Math.round(px * sz[1] / sz[0]);
        var cx = cv.getContext('2d', { willReadFrequently: true }); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height);
        var info = Poster.draw(cx, layoutId, st, px), k = px / sz[0], res = [];
        info.zones.forEach(function (z) {
          if (!z.link) return;
          var ins = Math.round(z.w * k * 0.035), x = Math.max(0, Math.floor(z.x * k) + ins), y = Math.max(0, Math.floor(z.y * k) + ins), w = Math.min(cv.width - x, Math.ceil(z.w * k) - 2 * ins), h = Math.min(cv.height - y, Math.ceil(z.h * k) - 2 * ins);
          var d = cx.getImageData(x, y, w, h), code = g.jsQR ? g.jsQR(d.data, w, h, { inversionAttempts: 'dontInvert' }) : null;
          /* jsQR плохо читает крупные модули: если не вышло, смотрим на уменьшенную копию, как на экране телефона */
          for (var ti = 0, ts = [360, 300, 440, 520, 260]; g.jsQR && !code && ti < ts.length; ti++) {
            var sc = document.createElement('canvas'); sc.width = sc.height = ts[ti]; var sx = sc.getContext('2d', { willReadFrequently: true });
            sx.imageSmoothingQuality = 'high'; sx.drawImage(cv, x, y, w, h, 0, 0, ts[ti], ts[ti]);
            var sd = sx.getImageData(0, 0, ts[ti], ts[ti]); code = g.jsQR(sd.data, ts[ti], ts[ti], { inversionAttempts: 'dontInvert' });
          }
          res.push({ expected: z.link, found: code ? code.data : null });
        });
        return res;
      }
      /* jsQR капризен к масштабу круглых меток: код читаемым считается, если прочитался на одном из масштабов печати */
      var res = [], scales = [1240, 1500, 2480, 1800, 2000];
      for (var si = 0; si < scales.length; si++) { res = run(scales[si]); if (!res.some(function (r) { return r.found !== r.expected; })) break; }
      var bad = res.filter(function (r) { return r.found !== r.expected; });
      return { ok: !bad.length && res.length > 0, reason: bad.length ? (bad[0].found ? 'QR ведёт не на ту ссылку' : (want.some(function (l) { return l.length > 120; }) ? 'Ссылка слишком длинная, QR не прочитается. Нужна до 120 символов' : 'QR не прочитался, проверьте ссылку')) : '', results: res };
    }
  };
  g.Poster = Poster;
})(typeof window !== 'undefined' ? window : this);
