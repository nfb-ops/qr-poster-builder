/* PDF для типографии: CMYK (ISO Coated v2 300%) + вылеты, целиком в браузере.
   Нужен print-lut.js (window.PRINT_LUT). Использование: PrintPdf.make({canvas, trimMm:[w,h], bleedMm:3, kOnly:[[x,y,w,h]], linkBlue:[[x,y,w,h]], title}) -> Promise<Blob> */
(function (g) {
  'use strict';
  var MM = 72 / 25.4;
  var LUT = null, KMAP = null;

  function b64(s) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function init() {
    if (LUT) return;
    if (!g.PRINT_LUT) throw new Error('print-lut.js не подключён');
    LUT = b64(g.PRINT_LUT.data); KMAP = b64(g.PRINT_LUT.kmap);
  }

  /* отдача управления интерфейсу */
  var yieldCh = null;
  function tick() {
    return new Promise(function (res) {
      try {
        if (!yieldCh) { yieldCh = new MessageChannel(); }
        yieldCh.port1.onmessage = function () { res(); };
        yieldCh.port2.postMessage(0);
      } catch (e) { setTimeout(res, 0); }
    });
  }

  /* ---------- RGBA -> CMYK, тетраэдральная интерполяция по LUT 33^3 ---------- */
  /* src: RGBA, so: смещение, n: пикселей, dst: CMYK (4 байта на пиксель), dd: смещение. Прозрачность смешивается с белым. */
  function convertSpan(src, so, n, dst, dd) {
    var L = LUT, dR = 33 * 33 * 4, dG = 33 * 4, dB = 4, p3d = dR + dG + dB;
    var last = -1, c0 = 0, c1 = 0, c2 = 0, c3 = 0;
    for (var i = 0; i < n; i++, so += 4, dd += 4) {
      var r = src[so], gg = src[so + 1], b = src[so + 2], a = src[so + 3];
      if (a !== 255) { r = ((r * a + 255 * (255 - a) + 127) / 255) | 0; gg = ((gg * a + 255 * (255 - a) + 127) / 255) | 0; b = ((b * a + 255 * (255 - a) + 127) / 255) | 0; }
      var key = (r << 16) | (gg << 8) | b;
      if (key !== last) {
        last = key;
        var r32 = r * 32, g32 = gg * 32, b32 = b * 32;
        var ri = (r32 / 255) | 0, gi = (g32 / 255) | 0, bi = (b32 / 255) | 0;
        if (ri > 31) ri = 31; if (gi > 31) gi = 31; if (bi > 31) bi = 31;
        var fr = r32 - ri * 255, fg = g32 - gi * 255, fb = b32 - bi * 255;
        var base = ((ri * 33 + gi) * 33 + bi) * 4, p1, p2, w1, w2, w3;
        if (fr >= fg) {
          if (fg >= fb) { p1 = base + dR; w1 = fr; p2 = p1 + dG; w2 = fg; w3 = fb; }
          else if (fr >= fb) { p1 = base + dR; w1 = fr; p2 = p1 + dB; w2 = fb; w3 = fg; }
          else { p1 = base + dB; w1 = fb; p2 = p1 + dR; w2 = fr; w3 = fg; }
        } else {
          if (fr >= fb) { p1 = base + dG; w1 = fg; p2 = p1 + dR; w2 = fr; w3 = fb; }
          else if (fg >= fb) { p1 = base + dG; w1 = fg; p2 = p1 + dB; w2 = fb; w3 = fr; }
          else { p1 = base + dB; w1 = fb; p2 = p1 + dG; w2 = fg; w3 = fr; }
        }
        var p3 = base + p3d, v0, v1, v2, v3;
        v0 = L[base] * 255 + w1 * (L[p1] - L[base]) + w2 * (L[p2] - L[p1]) + w3 * (L[p3] - L[p2]);
        v1 = L[base + 1] * 255 + w1 * (L[p1 + 1] - L[base + 1]) + w2 * (L[p2 + 1] - L[p1 + 1]) + w3 * (L[p3 + 1] - L[p2 + 1]);
        v2 = L[base + 2] * 255 + w1 * (L[p1 + 2] - L[base + 2]) + w2 * (L[p2 + 2] - L[p1 + 2]) + w3 * (L[p3 + 2] - L[p2 + 2]);
        v3 = L[base + 3] * 255 + w1 * (L[p1 + 3] - L[base + 3]) + w2 * (L[p2 + 3] - L[p1 + 3]) + w3 * (L[p3 + 3] - L[p2 + 3]);
        c0 = ((v0 + 127) / 255) | 0; c1 = ((v1 + 127) / 255) | 0; c2 = ((v2 + 127) / 255) | 0; c3 = ((v3 + 127) / 255) | 0;
        var s = c0 + c1 + c2 + c3;
        if (s > 765) { /* страховка TAC 300%: срезаем CMY, K не трогаем */
          var room = Math.max(765 - c3, 0), cm = c0 + c1 + c2, k = room / cm;
          c0 = (c0 * k) | 0; c1 = (c1 * k) | 0; c2 = (c2 * k) | 0;
        }
      }
      dst[dd] = c0; dst[dd + 1] = c1; dst[dd + 2] = c2; dst[dd + 3] = c3;
    }
  }

  /* ---------- зоны ---------- */
  function normRects(list, W, H) {
    var out = [];
    (list || []).forEach(function (r) {
      if (!r || r.length < 4) return;
      /* внутрь на доли пикселя: край зоны не должен цеплять соседний фон */
      var x0 = Math.max(0, Math.ceil(r[0] - 0.01)), y0 = Math.max(0, Math.ceil(r[1] - 0.01)), x1 = Math.min(W, Math.floor(r[0] + r[2] + 0.01)), y1 = Math.min(H, Math.floor(r[1] + r[3] + 0.01));
      if (x1 > x0 && y1 > y0) out.push([x0, y0, x1, y1]);
    });
    return out;
  }

  /* нейтральные тёмные пиксели -> только K; цветные остаются составными (плавный переход по насыщенности и светлоте) */
  function kOnlySpan(src, so, n, dst, dd) {
    for (var i = 0; i < n; i++, so += 4, dd += 4) {
      var r = src[so], gg = src[so + 1], b = src[so + 2];
      var mx = r > gg ? (r > b ? r : b) : (gg > b ? gg : b), mn = r < gg ? (r < b ? r : b) : (gg < b ? gg : b), s = mx - mn;
      var nw = s <= 8 ? 1 : (s >= 28 ? 0 : (28 - s) / 20);
      if (nw === 0) continue;
      var lum = (r * 54 + gg * 183 + b * 19) >> 8;
      var lw = lum <= 225 ? 1 : (lum >= 250 ? 0 : (250 - lum) / 25);
      var w = nw * lw;
      if (w <= 0) continue;
      var k = KMAP[lum];
      if (w >= 0.999) { dst[dd] = 0; dst[dd + 1] = 0; dst[dd + 2] = 0; dst[dd + 3] = k; }
      else {
        var q = 1 - w;
        dst[dd] = Math.round(dst[dd] * q); dst[dd + 1] = Math.round(dst[dd + 1] * q); dst[dd + 2] = Math.round(dst[dd + 2] * q); dst[dd + 3] = Math.round(dst[dd + 3] * q + k * w);
      }
    }
  }

  var BLUE = [29, 114, 255], BLUE_CMYK = [217, 128, 0, 0]; /* #1D72FF -> C85 M50 Y0 K0 */

  /* фон зоны: самый частый цвет, не похожий на синий (белый, если зона вся синяя) */
  function zoneBg(img) {
    var d = img.data, hist = {}, best = 0xFFFFFF, bn = 0;
    for (var i = 0; i < d.length; i += 4 * 3) {
      var r = d[i], gg = d[i + 1], b = d[i + 2];
      if (Math.abs(r - BLUE[0]) + Math.abs(gg - BLUE[1]) + Math.abs(b - BLUE[2]) < 90) continue;
      var k = ((r >> 3) << 10) | ((gg >> 3) << 5) | (b >> 3), c = (hist[k] || 0) + 1; hist[k] = c;
      if (c > bn) { bn = c; best = (r << 16) | (gg << 8) | b; }
    }
    return [(best >> 16) & 255, (best >> 8) & 255, best & 255];
  }

  /* синий: доля синего a по проекции на отрезок фон->синий; результат = (1-a)*фон + a*C85M50 */
  function blueSpan(src, so, n, dst, dd, bg, bgC) {
    var ux = BLUE[0] - bg[0], uy = BLUE[1] - bg[1], uz = BLUE[2] - bg[2], uu = ux * ux + uy * uy + uz * uz;
    if (uu < 900) return;
    for (var i = 0; i < n; i++, so += 4, dd += 4) {
      var vx = src[so] - bg[0], vy = src[so + 1] - bg[1], vz = src[so + 2] - bg[2];
      var a = (vx * ux + vy * uy + vz * uz) / uu;
      if (a <= 0.01) continue;
      if (a > 1) a = 1;
      var ex = vx - a * ux, ey = vy - a * uy, ez = vz - a * uz, res = Math.sqrt(ex * ex + ey * ey + ez * ez);
      var rw = 1 - res / 40;
      if (rw <= 0) continue;
      var w = rw >= 0.9 && a >= 0.97 ? 1 : (rw > 1 ? 1 : rw);
      if (w >= 0.9 && a >= 0.97) { a = 1; w = 1; }
      for (var k = 0; k < 4; k++) {
        var tgt = (1 - a) * bgC[k] + a * BLUE_CMYK[k];
        dst[dd + k] = Math.round(dst[dd + k] * (1 - w) + tgt * w);
      }
    }
  }

  /* ---------- холст -> CMYK с вылетами ---------- */
  async function toCmyk(canvas, W, H, bpx, kRects, bRects, onProgress) {
    var OW = W + 2 * bpx, OH = H + 2 * bpx, out = new Uint8Array(OW * OH * 4);
    var ctx = canvas.getContext('2d', { willReadFrequently: true }) || canvas.getContext('2d');
    var bgs = bRects.map(function (r) {
      var bg = zoneBg(ctx.getImageData(r[0], r[1], r[2] - r[0], r[3] - r[1])), t = new Uint8Array(4);
      convertSpan(new Uint8ClampedArray([bg[0], bg[1], bg[2], 255]), 0, 1, t, 0);
      return { bg: bg, c: [t[0], t[1], t[2], t[3]] };
    });
    var BAND = 64, t0 = performance.now();
    for (var y = 0; y < H; y += BAND) {
      var bh = Math.min(BAND, H - y), img = ctx.getImageData(0, y, W, bh), d = img.data;
      for (var j = 0; j < bh; j++) {
        var so = j * W * 4, dd = ((y + j + bpx) * OW + bpx) * 4;
        convertSpan(d, so, W, out, dd);
        var yy = y + j, k;
        for (k = 0; k < kRects.length; k++) {
          var r = kRects[k];
          if (yy >= r[1] && yy < r[3]) kOnlySpan(d, so + r[0] * 4, r[2] - r[0], out, dd + r[0] * 4);
        }
        for (k = 0; k < bRects.length; k++) {
          var q = bRects[k];
          if (yy >= q[1] && yy < q[3]) blueSpan(d, so + q[0] * 4, q[2] - q[0], out, dd + q[0] * 4, bgs[k].bg, bgs[k].c);
        }
      }
      img = null; d = null;
      if (onProgress) onProgress(0.6 * (y + bh) / H);
      if (performance.now() - t0 > 24) { await tick(); t0 = performance.now(); }
    }
    /* вылеты: зеркальное продолжение краёв (отражение относительно линии реза) */
    if (bpx > 0) {
      var o32 = new Uint32Array(out.buffer), x, i;
      for (y = 0; y < H; y++) {
        var row = (y + bpx) * OW;
        for (i = 0; i < bpx; i++) {
          o32[row + bpx - 1 - i] = o32[row + bpx + Math.min(i, W - 1)];
          o32[row + bpx + W + i] = o32[row + bpx + W - 1 - Math.min(i, W - 1)];
        }
      }
      var rb = OW * 4;
      for (i = 0; i < bpx; i++) {
        var s1 = (bpx + Math.min(i, H - 1)) * rb, s2 = (bpx + H - 1 - Math.min(i, H - 1)) * rb;
        out.copyWithin((bpx - 1 - i) * rb, s1, s1 + rb);
        out.copyWithin((bpx + H + i) * rb, s2, s2 + rb);
      }
    }
    return { data: out, w: OW, h: OH };
  }

  /* ---------- PNG-предиктор (Sub/Up по строке, где сумма модулей меньше) ---------- */
  function pngFilter(src, rowBytes, y0, rows) {
    var out = new Uint8Array(rows * (rowBytes + 1)), none, bpp = 4;
    var subB = new Uint8Array(rowBytes), upB = new Uint8Array(rowBytes);
    for (var r = 0; r < rows; r++) {
      var so = (y0 + r) * rowBytes, po = so - rowBytes, hasUp = (y0 + r) > 0, sa = 0, ua = 0, i, v;
      for (i = 0; i < rowBytes; i++) {
        var cur = src[so + i];
        v = (cur - (i >= bpp ? src[so + i - bpp] : 0)) & 255; subB[i] = v; sa += v < 128 ? v : 256 - v;
        v = (cur - (hasUp ? src[po + i] : 0)) & 255; upB[i] = v; ua += v < 128 ? v : 256 - v;
      }
      var oo = r * (rowBytes + 1);
      if (sa <= ua) { out[oo] = 1; out.set(subB, oo + 1); } else { out[oo] = 2; out.set(upB, oo + 1); }
    }
    return out;
  }

  /* ---------- Flate ---------- */
  var HAS_CS = typeof CompressionStream === 'function' && typeof Blob === 'function' && typeof Blob.prototype.stream === 'function' && typeof Response === 'function';
  async function deflateBlob(u8) {
    var st = new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate'));
    return await new Response(st).blob();
  }

  async function packImage(cm, onProgress) {
    var rowBytes = cm.w * 4, data = cm.data;
    if (!HAS_CS) return { blob: new Blob([data]), filter: null, pred: false };
    /* пробное сжатие 3 полос по 48 строк: берём предиктор, если он режет заметно */
    var use = false;
    try {
      var rawS = 0, fltS = 0, bandRows = Math.min(48, cm.h);
      for (var t = 1; t <= 3; t++) {
        var y0 = Math.max(1, Math.min(cm.h - bandRows, Math.floor(cm.h * t / 4)));
        rawS += (await deflateBlob(data.subarray(y0 * rowBytes, (y0 + bandRows) * rowBytes))).size;
        fltS += (await deflateBlob(pngFilter(data, rowBytes, y0, bandRows))).size;
      }
      use = fltS < rawS * 0.9;
    } catch (e) { use = false; }
    if (onProgress) onProgress(0.7);
    var blob;
    if (use) {
      var parts = [], STEP = 128;
      for (var y = 0; y < cm.h; y += STEP) {
        parts.push(pngFilter(data, rowBytes, y, Math.min(STEP, cm.h - y)));
        if (onProgress) onProgress(0.7 + 0.1 * y / cm.h);
        await tick();
      }
      var src = new Blob(parts); parts = null;
      blob = await new Response(src.stream().pipeThrough(new CompressionStream('deflate'))).blob();
    } else {
      blob = await deflateBlob(data);
    }
    return { blob: blob, filter: 'FlateDecode', pred: use };
  }

  /* ---------- PDF ---------- */
  function num(v) { return String(Math.round(v * 10000) / 10000); }
  function hex(u8) { var s = ''; for (var i = 0; i < u8.length; i++) s += (u8[i] < 16 ? '0' : '') + u8[i].toString(16); return s; }
  function utf16hex(str) {
    var s = 'FEFF';
    for (var i = 0; i < str.length; i++) { var c = str.charCodeAt(i); s += ('0000' + c.toString(16)).slice(-4); }
    return '<' + s.toUpperCase() + '>';
  }
  function pdfDate() { var d = new Date(), p = function (n) { return ('0' + n).slice(-2); }; return 'D:' + d.getUTCFullYear() + p(d.getUTCMonth() + 1) + p(d.getUTCDate()) + p(d.getUTCHours()) + p(d.getUTCMinutes()) + p(d.getUTCSeconds()) + 'Z'; }

  function buildPdf(img, geo, title) {
    var enc = new TextEncoder(), parts = [], pos = 0, offs = {};
    function push(x) { var u = typeof x === 'string' ? enc.encode(x) : x; parts.push(u); pos += u.length !== undefined ? u.length : x.size; }
    function pushBlob(b) { parts.push(b); pos += b.size; }
    function obj(n, body) { offs[n] = pos; push(n + ' 0 obj\n' + body + '\nendobj\n'); }
    push('%PDF-1.4\n'); push(new Uint8Array([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A]));
    var bleed = geo.bleedPt, mw = geo.mediaW, mh = geo.mediaH;
    obj(1, '<< /Type /Catalog /Pages 2 0 R /OutputIntents [7 0 R] >>');
    obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + num(mw) + ' ' + num(mh) + '] /CropBox [' + num(bleed) + ' ' + num(bleed) + ' ' + num(bleed + geo.trimW) + ' ' + num(bleed + geo.trimH) + '] /BleedBox [0 0 ' + num(mw) + ' ' + num(mh) + '] /TrimBox [' + num(bleed) + ' ' + num(bleed) + ' ' + num(bleed + geo.trimW) + ' ' + num(bleed + geo.trimH) + '] /Resources << /ProcSet [/PDF /ImageC] /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>');
    var cs = 'q\n' + num(geo.imgW) + ' 0 0 ' + num(geo.imgH) + ' ' + num(geo.imgX) + ' ' + num(geo.imgY) + ' cm\n/Im0 Do\nQ\n';
    obj(4, '<< /Length ' + cs.length + ' >>\nstream\n' + cs + 'endstream');
    offs[5] = pos;
    push('5 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + img.w + ' /Height ' + img.h + ' /ColorSpace /DeviceCMYK /BitsPerComponent 8' +
      (img.filter ? ' /Filter /FlateDecode' : '') + (img.pred ? ' /DecodeParms << /Predictor 15 /Colors 4 /BitsPerComponent 8 /Columns ' + img.w + ' >>' : '') +
      ' /Length ' + img.blob.size + ' >>\nstream\n');
    pushBlob(img.blob); push('\nendstream\nendobj\n');
    obj(6, '<< /Title ' + utf16hex(title) + ' /Producer (QR Poster Builder) /Creator (QR Poster Builder) /CreationDate (' + pdfDate() + ') /Trapped /False >>');
    obj(7, '<< /Type /OutputIntent /S /GTS_PDFX /OutputConditionIdentifier (FOGRA39) /OutputCondition (Coated FOGRA39, ISO Coated v2 300% ECI) /RegistryName (http://www.color.org) /Info (ISO Coated v2 300% (ECI)) >>');
    var xr = pos, id = new Uint8Array(16); (g.crypto || {}).getRandomValues ? g.crypto.getRandomValues(id) : id.forEach(function (_, i) { id[i] = Math.random() * 256; });
    var x = 'xref\n0 8\n0000000000 65535 f \n';
    for (var n = 1; n <= 7; n++) x += ('0000000000' + offs[n]).slice(-10) + ' 00000 n \n';
    x += 'trailer\n<< /Size 8 /Root 1 0 R /Info 6 0 R /ID [<' + hex(id) + '> <' + hex(id) + '>] >>\nstartxref\n' + xr + '\n%%EOF\n';
    push(x);
    return new Blob(parts, { type: 'application/pdf' });
  }

  async function make(o) {
    init();
    var canvas = o.canvas, W = canvas.width, H = canvas.height, tm = o.trimMm, bleedMm = o.bleedMm == null ? 3 : o.bleedMm;
    if (!canvas || !tm || tm.length < 2) throw new Error('PrintPdf.make: нужны canvas и trimMm');
    var bpx = Math.ceil(bleedMm * Math.max(W / tm[0], H / tm[1]) - 1e-6);
    var sx = tm[0] * MM / W, sy = tm[1] * MM / H, bleedPt = bleedMm * MM;
    var geo = { bleedPt: bleedPt, trimW: tm[0] * MM, trimH: tm[1] * MM, mediaW: (tm[0] + 2 * bleedMm) * MM, mediaH: (tm[1] + 2 * bleedMm) * MM };
    /* картинка чуть шире поля (вылет в пикселях округлён вверх), обрез остаётся ровно на TrimBox */
    geo.imgW = (W + 2 * bpx) * sx; geo.imgH = (H + 2 * bpx) * sy; geo.imgX = bleedPt - bpx * sx; geo.imgY = bleedPt - bpx * sy;
    var onP = o.onProgress, kR = normRects(o.kOnly, W, H), bR = normRects(o.linkBlue, W, H);
    var cm = await toCmyk(canvas, W, H, bpx, kR, bR, onP);
    var packed = await packImage(cm, onP);
    cm.data = null; cm = null;
    var img = { w: W + 2 * bpx, h: H + 2 * bpx, blob: packed.blob, filter: packed.filter, pred: packed.pred };
    var blob = buildPdf(img, geo, o.title || 'Постер');
    if (onP) onP(1);
    return blob;
  }

  g.PrintPdf = { make: make, _convertRGBA: function (rgba, n) { init(); var out = new Uint8Array(n * 4); convertSpan(rgba, 0, n, out, 0); return out; }, _hasCompression: HAS_CS };
})(typeof window !== 'undefined' ? window : this);
