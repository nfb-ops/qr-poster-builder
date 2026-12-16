// Панель в правом нижнем углу области просмотра (на узком экране в правом верхнем, чтобы не закрывать список шаблонов): «Случайный пример» (кубик, клавиша R вне полей ввода) и «Вернуть мои данные».
// Данные пользователя перед первой подстановкой примера откладываются в localStorage и возвращаются кнопкой.
(() => {
  const PT = window.PT, SM = window.Samples;
  if (window.__sampleBar || !PT || !SM || !PT.demo) return; window.__sampleBar = true;

  const BK = 'qr-poster-builder-backup';
  const LINKS = { linkWallet: 'https://example.com/card', linkTg: 'https://t.me/example_bot' };
  const CHANNELS = ['wallet', 'tg', 'both'];
  const OFFERS = ['rub', 'pct', 'combo'], OFFER_WORD = { rub: 'рубли', pct: 'процент', combo: 'вместе' };
  const CHAN_WORD = { wallet: 'Wallet', tg: 'Telegram', both: 'обе ссылки' };
  const RUBS = ['50', '100', '150', '200', '300', '500', '1000', '1500', '5000'], PCTS = ['3', '5', '7', '10', '15', '20'], SPENDS = ['10', '20', '30', '50', '99'];
  const pick = (a) => a[Math.floor(Math.random() * a.length)];

  // другой фон карты Telegram: тот же цвет примера, темнее или светлее (оттенок и насыщенность сохраняются, меняется светлота)
  const shiftTone = (hex, d) => {
    const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d0 = mx - mn;
    let l = (mx + mn) / 2, h = 0, sat = 0;
    if (d0) {
      sat = d0 / (1 - Math.abs(2 * l - 1));
      h = mx === r ? ((g - b) / d0 + 6) % 6 : mx === g ? (b - r) / d0 + 2 : (r - g) / d0 + 4; h *= 60;
    }
    // у тёмных светлее, у светлых темнее, иначе знак по d; шаг 0.08..0.14 по светлоте
    const dir = l < 0.2 ? 1 : l > 0.85 ? -1 : d > 0 ? 1 : -1; l = Math.max(0.04, Math.min(0.96, l + dir * Math.abs(d)));
    const f = (k) => { const a = ((k + h / 30) % 12), c = sat * Math.min(l, 1 - l); const v = l - c * Math.max(-1, Math.min(a - 3, 9 - a, 1)); return Math.round(v * 255).toString(16).padStart(2, '0'); };
    return ('#' + f(0) + f(8) + f(4)).toUpperCase();
  };

  // Настройки (выгода, суммы, текст, канал) на каждый клик случайные и от примера не зависят
  let lastPair = '';
  const settings = (sm) => {
    let offer, channel, pair;
    do { offer = pick(OFFERS); channel = pick(CHANNELS); pair = offer + channel; } while (pair === lastPair);
    lastPair = pair;
    const rub = Math.random() < 0.05 ? '100000' : pick(RUBS), pct = Math.random() < 0.05 ? '50' : pick(PCTS);
    return { offer, channel, rub: offer === 'pct' ? '' : rub, pct: offer === 'rub' ? '' : pct, kind: pick(['cashback', 'discount']), spend: pick(SPENDS), sub: pick(sm.subs),
      mainQr: pick(['wallet', 'tg']), chips: offer !== 'pct' && Math.random() < 0.5, altTg: channel === 'both' && Math.random() < 1 / 3 ? pick([-0.14, -0.1, 0.1, 0.14]) : 0 };
  };

  // ── Панель: правый нижний угол, кнопки 44 px ──
  const st = document.createElement('style');
  st.textContent = '.sb-bar{position:absolute;right:8px;bottom:8px;z-index:6;display:flex;gap:4px;padding:4px;border-radius:16px;background:#1f1f1f;box-shadow:0 0 0 1px rgba(255,255,255,.1),0 8px 24px rgba(0,0,0,.28),0 2px 6px rgba(0,0,0,.18)}'
    + '.sb-b{width:44px;height:44px;display:grid;place-items:center;border:0;border-radius:12px;background:transparent;color:rgba(255,255,255,.82);cursor:pointer;padding:0;transition:background 120ms ease,color 120ms ease}'
    + '.sb-b:hover{background:rgba(255,255,255,.1);color:#fff}.sb-b:focus-visible{outline:2px solid #fff;outline-offset:-2px}.sb-b[hidden]{display:none}'
    + '@media (max-width:1099px){.sb-bar{top:12px;right:12px;bottom:auto}}';
  document.head.appendChild(st);
  const S = (p) => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
  const DOT = (x, y) => `<circle cx="${x}" cy="${y}" r="1.2" fill="currentColor" stroke="none"/>`;
  const mk = (title, icon) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'sb-b'; b.title = title; b.setAttribute('aria-label', title); b.innerHTML = icon; return b; };
  const bar = document.createElement('div'); bar.className = 'sb-bar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Примеры');
  const rnd = mk('Случайный пример (R)', S('<rect x="3" y="3" width="18" height="18" rx="4"/>' + DOT(8, 8) + DOT(16, 8) + DOT(12, 12) + DOT(8, 16) + DOT(16, 16)));
  const back = mk('Вернуть мои данные', S('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>'));
  back.hidden = true;
  // «Вернуть» слева: панель привязана к правому краю, поэтому кубик при появлении кнопки остаётся на месте
  bar.appendChild(back); bar.appendChild(rnd);
  bar.addEventListener('pointerdown', (e) => e.stopPropagation());
  (document.getElementById('stage') || document.body).appendChild(bar);

  // ── Копия данных пользователя: в памяти и в localStorage (app.js хранит картинки в _src как dataURL) ──
  let backup = null; try { backup = JSON.parse(localStorage.getItem(BK) || 'null'); } catch (_) { }
  const syncBack = () => { back.hidden = !backup; };
  syncBack();
  const hasData = (s) => !!(s.name.trim() || s.sub || s.rub || s.pct || s.link1 || s.linkTg || s.linkWallet || (s._src && Object.keys(s._src).length) || s.logoRaw || s.cover || s.icon);
  const keepMine = () => {
    const s = PT.state; if (backup || s.demo || !hasData(s)) return;
    backup = PT.raw();
    try { localStorage.setItem(BK, JSON.stringify(backup)); }
    catch (_) { setTimeout(() => PT.toast('Не хватило места в браузере: ваши данные вернутся кнопкой только до перезагрузки'), 900); }
    syncBack();
  };

  // ── Колода и применение ──
  let deck = [], last = null, token = 0, chain = Promise.resolve();
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const draw = () => {
    if (!deck.length) { deck = shuffle(SM.list.slice()); if (deck[deck.length - 1] === last) deck.unshift(deck.pop()); }
    return deck.pop();
  };
  last = SM.list.find((c) => c.id === PT.state.sample) || null;

  const apply = async (sm, my, cfg) => {
    await PT.demo(sm.id); if (my !== token) return;
    PT.set(Object.assign({ offer: cfg.offer, rub: cfg.rub, pct: cfg.pct, kind: cfg.kind, sub: cfg.sub, spend: cfg.spend, chips: cfg.chips, channel: cfg.channel, mainQr: cfg.mainQr }, LINKS));
    // при «Обе» в 1 случае из 3 у Telegram другой фон (темнее или светлее цвета примера); цвет текста у него пересчитывается сам
    if (cfg.channel === 'both' && cfg.altTg) {
      PT.set({ cardView: 'tg' });
      PT.set({ bg: shiftTone(PT.state.bg, cfg.altTg) });
      PT.set({ cardView: 'wallet' });
    }
    PT.toast(sm.name + ', ' + OFFER_WORD[cfg.offer] + ', ' + CHAN_WORD[cfg.channel], { ms: 1800 });
  };
  const run = (job) => { const my = ++token; chain = chain.then(() => (my === token ? job(my) : null)).catch(() => { }); return chain; };

  const next = () => { const sm = draw(); last = sm; const cfg = settings(sm); keepMine(); run((my) => apply(sm, my, cfg)); };
  rnd.addEventListener('click', next);
  back.addEventListener('click', () => {
    const b = backup; if (!b) return;
    run(async (my) => {
      await PT.load(b); if (my !== token) return;
      backup = null; try { localStorage.removeItem(BK); } catch (_) { } syncBack(); last = null; PT.toast('Ваши данные вернулись', { ms: 1800 });
    });
  });
  addEventListener('keydown', (e) => {
    if (e.code !== 'KeyR' || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.repeat) return;
    const t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    e.preventDefault(); next();
  });
})();
