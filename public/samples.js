/* Примеры: вымышленные бизнесы. Логотип, баннер 1125×432 и иконка рисуются кодом на canvas, готовых картинок нет.
   Имена: просто вид бизнеса. Samples.list: данные; Samples.draw(id): Promise<{ logo, cover, icon }> (три canvas). */
(function (g) {
  'use strict';

  var FAM = "'Manrope', system-ui, sans-serif";

  /* bg/accent/text: цвета постера и карты; art: цвета рисунков (ink, a), баннера (bb фон, bc круг, bi значок, deco) и иконки (ib фон, ii значок) */
  var LIST = [
    { id: 'bakery', name: 'Пекарня', bg: '#E7D2A6', accent: '#5B3A1E', text: '#4A2E16', subs: ['На всю выпечку', 'На всё в витрине', 'На все покупки'],
      art: { ink: '#5B3A1E', a: '#C98B3E', bb: '#DDBF86', bc: '#F3E5C4', bi: '#6B4423', deco: '#C9A15E', ib: '#6B4423', ii: '#F3E5C4' } },
    { id: 'optics', name: 'Оптика', bg: '#C8364F', accent: '#FFE3E0', text: '#FFFFFF', subs: ['На все оправы', 'На все очки', 'На весь ассортимент'],
      art: { ink: '#FFFFFF', a: '#FFC9CE', bb: '#B02B44', bc: '#D9546A', bi: '#FFFFFF', deco: '#E36F82', ib: '#8F2038', ii: '#FFFFFF' } },
    { id: 'dental', name: 'Стоматология', bg: '#D6F0E6', accent: '#13806E', text: '#0D3D36', subs: ['На все услуги', 'На все услуги, кроме имплантации', 'На гигиену и лечение'],
      art: { ink: '#18907D', a: '#18907D', bb: '#BFE6D8', bc: '#EAF8F2', bi: '#18907D', deco: '#8FD0BC', ib: '#18907D', ii: '#FFFFFF' } },
    { id: 'bar', name: 'Бар', bg: '#121212', accent: '#C8834F', text: '#F2E4D6', subs: ['На всё меню', 'На всё меню, кроме алкоголя', 'На все напитки'],
      art: { ink: '#C8834F', a: '#F2E4D6', bb: '#1C1917', bc: '#26211D', bi: '#C8834F', deco: '#C8834F', ib: '#C8834F', ii: '#121212' } },
    { id: 'market', name: 'Маркет', bg: '#FFD426', accent: '#151515', text: '#151515', subs: ['На все товары', 'На весь ассортимент', 'На все покупки'],
      art: { ink: '#151515', a: '#151515', bb: '#FFC400', bc: '#FFE066', bi: '#151515', deco: '#151515', ib: '#151515', ii: '#FFD426' } },
    { id: 'boutique', name: 'Бутик', bg: '#F1F0ED', accent: '#111111', text: '#111111', subs: ['На всю коллекцию', 'На все покупки', 'На весь ассортимент'],
      art: { ink: '#111111', a: '#111111', bb: '#E6E4DF', bc: '#F7F6F4', bi: '#111111', deco: '#111111', ib: '#111111', ii: '#F1F0ED' } },
    { id: 'flowers', name: 'Цветы', bg: '#EBC7C6', accent: '#8C3F55', text: '#52212F', subs: ['На все букеты', 'На все товары', 'На все покупки'],
      art: { ink: '#B85C74', a: '#F6E3C8', bb: '#E3B2B3', bc: '#F4DADA', bi: '#B85C74', deco: '#F0C4C6', ib: '#B85C74', ii: '#FBEAEA' } },
    { id: 'coffee', name: 'Кофейня', bg: '#1E4D3B', accent: '#E9DCBA', text: '#F3EAD3', subs: ['На всё меню', 'На все напитки', 'На все покупки в зале и на вынос'],
      art: { ink: '#F3EAD3', a: '#C9A66B', bb: '#173D2E', bc: '#2A6049', bi: '#F3EAD3', deco: '#2F6B52', ib: '#F3EAD3', ii: '#1E4D3B' } }
  ];

  function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  /* ---------- значки: квадрат 100×100, цвета ink и a; вырезы через destination-out, поэтому годятся на любом фоне ---------- */
  var MOTIF = {
    bakery: function (x, ink) {
      x.fillStyle = ink; x.beginPath(); x.moveTo(10, 64);
      x.bezierCurveTo(6, 40, 26, 24, 50, 24); x.bezierCurveTo(74, 24, 94, 40, 90, 64);
      x.quadraticCurveTo(89, 78, 76, 78); x.lineTo(24, 78); x.quadraticCurveTo(11, 78, 10, 64); x.fill();
      x.globalCompositeOperation = 'destination-out'; x.lineWidth = 5.5; x.lineCap = 'round'; x.strokeStyle = '#000';
      [30, 50, 70].forEach(function (cx) { x.beginPath(); x.moveTo(cx - 5, 58); x.lineTo(cx + 5, 40); x.stroke(); });
    },
    optics: function (x, ink) {
      x.lineWidth = 6.5; x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = ink;
      [26, 74].forEach(function (cx) { x.beginPath(); x.arc(cx, 52, 18.5, 0, 7); x.stroke(); });
      x.beginPath(); x.moveTo(44.5, 48); x.quadraticCurveTo(50, 42, 55.5, 48); x.stroke();
    },
    dental: function (x, ink) {
      x.fillStyle = ink; x.beginPath(); x.moveTo(50, 24);
      x.bezierCurveTo(44, 14, 20, 12, 18, 36); x.bezierCurveTo(17, 52, 28, 58, 30, 74);
      x.bezierCurveTo(31, 86, 41, 92, 44, 78); x.bezierCurveTo(46, 68, 48, 64, 50, 64);
      x.bezierCurveTo(52, 64, 54, 68, 56, 78); x.bezierCurveTo(59, 92, 69, 86, 70, 74);
      x.bezierCurveTo(72, 58, 83, 52, 82, 36); x.bezierCurveTo(80, 12, 56, 14, 50, 24); x.closePath(); x.fill();
      x.globalCompositeOperation = 'destination-out'; x.strokeStyle = '#000'; x.lineWidth = 4.5; x.lineCap = 'round';
      x.beginPath(); x.arc(33, 36, 8, Math.PI * 0.95, Math.PI * 1.5); x.stroke();
    },
    bar: function (x, ink, a) {
      x.lineWidth = 4.5; x.lineCap = 'round'; x.lineJoin = 'round'; x.strokeStyle = ink;
      x.beginPath(); x.moveTo(20, 30); x.lineTo(80, 30); x.lineTo(50, 62); x.closePath(); x.stroke();
      x.beginPath(); x.moveTo(50, 62); x.lineTo(50, 86); x.moveTo(33, 86); x.lineTo(67, 86); x.stroke();
      x.lineWidth = 3.5; x.strokeStyle = a; x.beginPath(); x.moveTo(64, 14); x.lineTo(49, 47); x.stroke();
      x.fillStyle = a; x.beginPath(); x.arc(50, 45, 5, 0, 7); x.fill();
    },
    market: function (x, ink) {
      x.strokeStyle = ink; x.lineWidth = 7; x.lineCap = 'round'; x.beginPath(); x.moveTo(30, 42); x.bezierCurveTo(32, 14, 68, 14, 70, 42); x.stroke();
      x.fillStyle = ink; x.beginPath(); x.moveTo(12, 42); x.lineTo(88, 42); x.lineTo(80, 80); x.quadraticCurveTo(79, 87, 72, 87); x.lineTo(28, 87); x.quadraticCurveTo(21, 87, 20, 80); x.closePath(); x.fill();
      x.globalCompositeOperation = 'destination-out'; x.strokeStyle = '#000'; x.lineWidth = 5; x.lineCap = 'round';
      [36, 50, 64].forEach(function (cx) { x.beginPath(); x.moveTo(cx, 54); x.lineTo(cx, 74); x.stroke(); });
    },
    boutique: function (x, ink) {
      x.strokeStyle = ink; x.lineWidth = 3.6; x.lineCap = 'round'; x.lineJoin = 'round';
      x.beginPath(); x.arc(50, 28, 9, Math.PI / 2, Math.PI * 2); x.stroke();
      x.beginPath(); x.moveTo(50, 37); x.lineTo(50, 46); x.moveTo(50, 46); x.lineTo(10, 74); x.lineTo(90, 74); x.closePath(); x.stroke();
    },
    flowers: function (x, ink, a) {
      x.fillStyle = ink; x.strokeStyle = ink; x.lineWidth = 5; x.lineCap = 'round';
      for (var i = 0; i < 6; i++) { var t = i * Math.PI / 3 - Math.PI / 2; x.beginPath(); x.arc(50 + 19 * Math.cos(t), 40 + 19 * Math.sin(t), 15, 0, 7); x.fill(); }
      x.beginPath(); x.moveTo(50, 62); x.lineTo(50, 92); x.stroke();
      x.beginPath(); x.ellipse(63, 80, 11, 5, -0.55, 0, 7); x.fill();
      x.fillStyle = a; x.beginPath(); x.arc(50, 40, 10, 0, 7); x.fill();
    },
    coffee: function (x, ink, a) {
      x.fillStyle = ink; x.beginPath(); x.moveTo(14, 42); x.lineTo(70, 42); x.lineTo(68, 62); x.quadraticCurveTo(66, 78, 50, 78); x.lineTo(34, 78); x.quadraticCurveTo(18, 78, 16, 62); x.closePath(); x.fill();
      x.strokeStyle = ink; x.lineWidth = 6; x.lineCap = 'round';
      x.beginPath(); x.arc(70, 54, 10, -1.45, 1.35); x.stroke();
      x.beginPath(); x.moveTo(8, 88); x.lineTo(76, 88); x.stroke();
      x.strokeStyle = a; x.lineWidth = 4.5;
      [26, 42, 58].forEach(function (cx) { x.beginPath(); x.moveTo(cx, 32); x.bezierCurveTo(cx - 7, 25, cx + 7, 19, cx, 11); x.stroke(); });
    }
  };

  /* значок в квадрате s с центром (cx, cy) */
  function motif(ctx, id, cx, cy, s, ink, a) {
    var k = Math.max(2, Math.ceil(s)), c = canvas(k, k), x = c.getContext('2d');
    x.scale(k / 100, k / 100); MOTIF[id](x, ink, a || ink);
    ctx.drawImage(c, cx - s / 2, cy - s / 2, s, s);
  }

  /* ---------- логотип: значок и слово, прозрачный фон ---------- */
  function drawLogo(sm) {
    var H = 230, ic = 190, gap = 30, m = 24, fs = 116, A = sm.art, probe = canvas(8, 8).getContext('2d');
    probe.font = '800 ' + fs + 'px ' + FAM;
    var tw = probe.measureText(sm.name).width; if (tw > 560) { fs = Math.floor(fs * 560 / tw); probe.font = '800 ' + fs + 'px ' + FAM; tw = probe.measureText(sm.name).width; }
    var cap = probe.measureText('Н').actualBoundingBoxAscent;
    var c = canvas(Math.ceil(m + ic + gap + tw + m), H), x = c.getContext('2d', { willReadFrequently: true });
    motif(x, sm.id, m + ic / 2, H / 2, ic, A.ink, A.a);
    x.font = '800 ' + fs + 'px ' + FAM; x.fillStyle = sm.text; x.textBaseline = 'alphabetic';
    x.fillText(sm.name, m + ic + gap, H / 2 + cap / 2);
    return c;
  }

  /* ---------- баннер: значок по центру, парные фигуры по бокам ---------- */
  var W = 1125, HB = 432, CX = W / 2, CY = HB / 2;
  function circle(x, cx, cy, r, fill) { x.fillStyle = fill; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); }
  function ring(x, cx, cy, r, w, col) { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.stroke(); }
  function pair(fn) { [-1, 1].forEach(function (d) { fn(d, CX + d * 410); }); }
  var DECO = {
    bakery: function (x, A) {
      pair(function (d, px) { [-92, 0, 92].forEach(function (dy) { x.save(); x.translate(px + d * 30, CY + dy); x.rotate(d * 0.55); x.fillStyle = A.deco; x.beginPath(); x.ellipse(0, 0, 20, 46, 0, 0, 7); x.fill(); x.restore(); }); });
    },
    optics: function (x, A) { pair(function (d, px) { ring(x, px + d * 60, CY, 150, 26, A.deco); ring(x, px + d * 60, CY, 70, 26, A.deco); }); },
    dental: function (x, A) {
      pair(function (d, px) {
        [[-90, 0], [70, 0], [-10, 120 * d]].forEach(function (g, i) {
          var cx = px + (i === 2 ? g[1] * 0.45 : g[1]) + d * 20, cy = CY + g[0]; x.fillStyle = A.deco; x.beginPath();
          x.roundRect ? x.roundRect(cx - 9, cy - 34, 18, 68, 9) : x.rect(cx - 9, cy - 34, 18, 68); x.roundRect ? x.roundRect(cx - 34, cy - 9, 68, 18, 9) : x.rect(cx - 34, cy - 9, 68, 18); x.fill();
        });
      });
    },
    bar: function (x, A) { [198, 214].forEach(function (r) { ring(x, CX, CY, r, 2.5, A.deco); }); pair(function (d, px) { [-90, 0, 90].forEach(function (dy) { circle(x, px + d * 30, CY + dy, 7, A.deco); }); }); },
    market: function (x, A) { pair(function (d, px) { for (var i = 0; i < 3; i++) for (var j = 0; j < 3; j++) circle(x, px + d * 20 + (i - 1) * 64, CY + (j - 1) * 64, 12, A.deco); }); },
    boutique: function (x, A) { x.fillStyle = A.deco; pair(function (d, px) { x.fillRect(px + d * 40 - 1.5, 44, 3, HB - 88); x.fillRect(px + d * 40 + d * 36 - 1.5, 44, 3, HB - 88); }); ring(x, CX, CY, 176, 3, A.deco); },
    flowers: function (x, A) {
      pair(function (d, px) { [[0, -84, 62], [d * 70, 4, 46], [0, 92, 62], [d * -90, 10, 26]].forEach(function (g) { circle(x, px + g[0] + d * 30, CY + g[1], g[2], A.deco); }); });
    },
    coffee: function (x, A) {
      pair(function (d, px) { [[-80, 0.5], [60, -0.7], [-10, 0.1]].forEach(function (g, i) {
        x.save(); x.translate(px + d * (i === 2 ? 90 : 20), CY + g[0]); x.rotate(g[1] * d); x.fillStyle = A.deco; x.beginPath(); x.ellipse(0, 0, 40, 56, 0, 0, 7); x.fill();
        x.strokeStyle = A.bb; x.lineWidth = 6; x.lineCap = 'round'; x.beginPath(); x.moveTo(0, -48); x.bezierCurveTo(-22, -16, 22, 16, 0, 48); x.stroke(); x.restore(); });
      });
    }
  };
  function drawCover(sm) {
    var A = sm.art, c = canvas(W, HB), x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = A.bb; x.fillRect(0, 0, W, HB);
    x.save(); x.beginPath(); x.rect(0, 0, W, HB); x.clip(); DECO[sm.id](x, A); x.restore();
    circle(x, CX, CY, 176, A.bc);
    motif(x, sm.id, CX, CY, 270, A.bi, A.a);
    return c;
  }

  /* ---------- иконка push 512×512 ---------- */
  function drawIcon(sm) {
    var A = sm.art, c = canvas(512, 512), x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = A.ib; x.fillRect(0, 0, 512, 512);
    motif(x, sm.id, 256, 256, 330, A.ii, sm.id === 'flowers' ? A.ib : A.ii);
    return c;
  }

  function get(id) { for (var i = 0; i < LIST.length; i++) if (LIST[i].id === id) return LIST[i]; return LIST[0]; }
  function fonts() {
    try { return Promise.all(LIST.map(function (s) { return document.fonts.load('800 100px Manrope', s.name); })).catch(function () {}); } catch (e) { return Promise.resolve(); }
  }
  g.Samples = {
    list: LIST, get: get,
    draw: function (id) { var sm = get(id); return fonts().then(function () { return { logo: drawLogo(sm), cover: drawCover(sm), icon: drawIcon(sm) }; }); }
  };
})(typeof window !== 'undefined' ? window : this);
