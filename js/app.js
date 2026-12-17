/* =========================================================
   Agroserwis Nysa – nowa strona główna (v2)
   Animacje: GSAP 3 + ScrollTrigger, płynny scroll: Lenis.
   Dane produktów: js/dane.js (generowane ze sklepu).
   ========================================================= */
(function () {
  'use strict';

  const D = window.ASN_DANE || {};
  const html = document.documentElement;
  const RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FINE = window.matchMedia('(pointer: fine)').matches;
  const HAS_GSAP = !!(window.gsap && window.ScrollTrigger);
  // podgląd (plik, ten komputer albo komputer w domowej sieci) – linki do żywego sklepu w nowej karcie
  const PREVIEW = !/(^|\.)agroserwisnysa\.pl$/.test(location.hostname); // podgląd (komputer, Wi-Fi, serwer demo) – wszędzie poza domeną sklepu
  // nasze podstrony (produkt.html, lista.html) w tej samej karcie, sklep w podglądzie obok
  const openUrl = (url) => {
    let wlasna = false;
    try { wlasna = new URL(url, location.href).origin === location.origin; } catch (err) { /* nic */ }
    if (PREVIEW && !wlasna) window.open(url, '_blank', 'noopener');
    else window.location.href = url;
  };
  const produktUrl = (p) => (p && p.id ? 'produkt.html?id=' + encodeURIComponent(p.id) : (p && p.link) || '#');
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const wrap = (v, n) => ((v % n) + n) % n;
  const pad2 = (n) => String(n).padStart(2, '0');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const parsePrice = (s) => (s ? parseFloat(String(s).replace(/[^\d,]/g, '').replace(',', '.')) || 0 : 0);
  const fmtPrice = (v) => {
    const parts = v.toFixed(2).split('.');
    return parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + ',' + parts[1] + '\u00a0zł';
  };

  let lenis = null;
  let hdrTheme = 'light';
  let overlayOpen = false;

  /* ---------------------------------------------------------
     1. Treści z danych sklepu
     --------------------------------------------------------- */
  function card(p, opt) {
    opt = opt || {};
    const out = !p.dostepny;
    const disc = p.rabat > 0 && p.cenaRegularna;
    const imgs = (p.zdjecia || []).slice(0, 2).map((z) =>
      `<img src="${esc(z)}" alt="" width="500" height="500" loading="lazy" decoding="async" draggable="false">`).join('');
    const left = out ? '<span class="badge badge--out">Niedostępny</span>' : (disc ? `<span class="badge">-${p.rabat}%</span>` : '');
    const right = opt.rank ? `<span class="badge badge--rank">TOP ${opt.rank}</span>` : (opt.nowosc ? '<span class="badge badge--new">Nowość</span>' : '');
    const price = p.cena ? `<div class="pcard__price"><span class="pcard__now"><span class="sr-only">${disc ? 'Cena promocyjna: ' : 'Cena: '}</span>${esc(p.cena)}</span>${disc ? `<span class="pcard__old"><span class="sr-only">Cena regularna: </span>${esc(p.cenaRegularna)}</span>` : ''}</div>` : '';
    const low = disc && p.najnizsza ? `<p class="pcard__lowest">Najniższa cena z 30 dni przed obniżką: ${esc(p.najnizsza)}</p>` : '';
    const href = esc(produktUrl(p));
    return `<article class="pcard${out ? ' is-out' : ''}" data-cursor="Zobacz">
      <a class="pcard__media" href="${href}" tabindex="-1" aria-hidden="true">${imgs}${left}${right}</a>
      <div class="pcard__body">
        <span class="pcard__brand">${esc(p.marka)}${p.kategoria ? ' · ' + esc(p.kategoria) : ''}</span>
        <h3 class="pcard__name"><a href="${href}">${esc(p.nazwa)}</a></h3>
        ${price}${low}
        <a class="pcard__cta" href="${href}" aria-label="Zobacz produkt: ${esc(p.nazwa)}">Zobacz produkt<svg><use href="#i-arrow"/></svg></a>
      </div>
    </article>`;
  }

  function renderContent() {
    const best = D.bestsellery || [];
    const podium = $('[data-podium]');
    if (podium) {
      podium.innerHTML = best.slice(0, 3).map((p, i) =>
        `<div class="podium__col podium__col--${i + 1}">
           <span class="podium__rank" aria-hidden="true">${i + 1}</span>
           ${card(p, { rank: i + 1 })}
           <div class="podium__block"><span>TOP</span><b>${i + 1}</b></div>
         </div>`).join('');
    }
    const rest = $('[data-best-rest]');
    if (rest) rest.innerHTML = best.slice(3).map((p, i) => card(p, { rank: i + 4 })).join('');
    const news = $('[data-news-cards]');
    if (news) news.innerHTML = (D.nowosci || []).map((p) => card(p, { nowosc: true })).join('');

    const pd = D.produktDnia;
    const deal = $('.deal');
    if (!pd) { if (deal) deal.hidden = true; return; }
    $$('[data-deal-link]').forEach((a) => { a.href = produktUrl(pd); });
    $('[data-deal-name]').textContent = pd.nazwa;
    $('[data-deal-brand]').textContent = pd.marka || '';
    $('[data-deal-ghost]').textContent = pd.napis || '';
    const big = pd.zdjeciaDuze && pd.zdjeciaDuze.length ? pd.zdjeciaDuze : pd.zdjecia;
    $$('[data-deal-img]').forEach((img, i) => {
      img.src = big[i] || big[0];
      img.alt = i === 0 ? pd.nazwa : pd.nazwa + ' – drugie zdjęcie';
    });
    $('[data-deal-price]').textContent = pd.cena || '';
    const disc = pd.rabat > 0 && pd.cenaRegularna;
    $('[data-deal-off]').textContent = disc ? `-${pd.rabat}%` : '';
    $('[data-deal-off]').hidden = !disc;
    $('[data-deal-regular]').textContent = pd.cenaRegularna || '';
    $('.deal__was').hidden = !disc;
    $('[data-deal-lowest]').textContent = pd.najnizsza || '';
    $('.deal__lowest').hidden = !(disc && pd.najnizsza);
    const rating = $('[data-deal-rating]');
    if (pd.ocena) rating.innerHTML = `<span aria-hidden="true">★★★★★</span> <b>${esc(pd.ocena)}/5</b> · ${esc(pd.opinie)} opinii klientów`;
    else rating.hidden = true;
    const kroki = pd.kroki || [];
    $('[data-deal-steps]').innerHTML = kroki.map((k) =>
      `<article class="deal__step">
         <h3><span class="deal__val">${esc(k.tytul)}</span>${k.pod ? `<span class="deal__pod">${esc(k.pod)}</span>` : ''}</h3>
         <p>${esc(k.tekst)}</p>
       </article>`).join('');
    const upd = $('[data-updated]');
    if (upd && D.aktualizacja) upd.textContent = 'Produkty i ceny ze sklepu agroserwisnysa.pl – stan na ' + D.aktualizacja;
  }

  /* ---------------------------------------------------------
     2. Elementy działające także bez animacji
     --------------------------------------------------------- */
  function initTimer() {
    const els = { h: $('[data-flip="h"]'), m: $('[data-flip="m"]'), s: $('[data-flip="s"]') };
    if (!els.h) return;
    const set = (el, v) => {
      if (el.textContent === v) return;
      el.textContent = v;
      if (HAS_GSAP && !RM) gsap.fromTo(el, { rotateX: -85, transformPerspective: 260 }, { rotateX: 0, duration: .55, ease: 'back.out(2.2)' });
    };
    const tick = () => {
      const now = new Date();
      const end = new Date(now);
      end.setHours(23, 59, 59, 999);
      const d = Math.max(0, end - now);
      set(els.h, pad2(Math.floor(d / 3600000)));
      set(els.m, pad2(Math.floor((d % 3600000) / 60000)));
      set(els.s, pad2(Math.floor((d % 60000) / 1000)));
    };
    tick();
    setInterval(tick, 1000);
  }

  function scrollToEl(target, offset) {
    if (lenis) lenis.scrollTo(target, { offset: offset || 0, duration: 1.6, easing: (t) => 1 - Math.pow(1 - t, 4) });
    else if (typeof target === 'number') window.scrollTo({ top: target, behavior: RM ? 'auto' : 'smooth' });
    else target.scrollIntoView({ behavior: RM ? 'auto' : 'smooth' });
  }

  function initAnchors() {
    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (!a) return;
      const id = a.getAttribute('href');
      if (id.length < 2) return;
      const t = document.querySelector(id);
      if (!t) return;
      e.preventDefault();
      if (a.hasAttribute('data-menu-link')) closeMenu();
      scrollToEl(t, 0);
      if (!t.hasAttribute('tabindex')) t.setAttribute('tabindex', '-1');
      t.focus({ preventScroll: true });
    });
    const top = $('[data-to-top]');
    if (top) top.addEventListener('click', () => scrollToEl(0));
  }

  // --- menu pełnoekranowe ---
  let menuOpen = false;
  function openMenu() {
    const menu = $('[data-menu]'), btn = $('[data-menu-btn]');
    menuOpen = true; overlayOpen = true;
    menu.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
    $('[data-hdr]').classList.remove('is-hidden');
    applyTheme('dark');
    if (lenis) lenis.stop();
    if (HAS_GSAP && !RM) {
      gsap.fromTo($('.menu__bg', menu), { clipPath: 'circle(0% at calc(100% - 50px) 70px)' }, { clipPath: 'circle(150% at calc(100% - 50px) 70px)', duration: .9, ease: 'expo.inOut' });
      gsap.fromTo($$('.menu__main a, .menu__side > *', menu), { y: 70, opacity: 0 }, { y: 0, opacity: 1, duration: .9, ease: 'expo.out', stagger: .04, delay: .25 });
    } else {
      $('.menu__bg', menu).style.clipPath = 'none';
    }
    const first = $('.menu__main a', menu);
    if (first) first.focus({ preventScroll: true });
  }
  function closeMenu() {
    if (!menuOpen) return;
    const menu = $('[data-menu]'), btn = $('[data-menu-btn]');
    menuOpen = false; overlayOpen = false;
    btn.setAttribute('aria-expanded', 'false');
    applyTheme(hdrTheme);
    if (lenis) lenis.start();
    if (HAS_GSAP && !RM) {
      gsap.to($$('.menu__main a, .menu__side > *', menu), { opacity: 0, y: -30, duration: .3, stagger: .015 });
      gsap.to($('.menu__bg', menu), { clipPath: 'circle(0% at calc(100% - 50px) 70px)', duration: .7, ease: 'expo.inOut', delay: .15, onComplete: () => { menu.hidden = true; } });
    } else {
      menu.hidden = true;
    }
  }
  function initMenu() {
    const btn = $('[data-menu-btn]');
    if (!btn) return;
    btn.addEventListener('click', () => (menuOpen ? closeMenu() : openMenu()));
    $$('.menu__side a').forEach((a) => a.addEventListener('click', closeMenu));
  }

  // --- wyszukiwarka ---
  function initSearch() {
    const box = $('[data-search]'), form = $('[data-search-form]');
    if (!box) return;
    const input = $('input', form);
    const open = () => {
      box.hidden = false; overlayOpen = true;
      if (lenis) lenis.stop();
      if (HAS_GSAP && !RM) gsap.fromTo(form, { y: -40, opacity: 0, scale: .96 }, { y: 0, opacity: 1, scale: 1, duration: .6, ease: 'expo.out' });
      setTimeout(() => input.focus(), 30);
    };
    const close = () => { box.hidden = true; overlayOpen = false; if (lenis) lenis.start(); };
    $$('[data-search-open]').forEach((b) => b.addEventListener('click', open));
    $('[data-search-close]').addEventListener('click', close);
    box.addEventListener('click', (e) => { if (e.target === box) close(); });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = input.value.trim();
      if (!q) return;
      location.href = 'lista.html?q=' + encodeURIComponent(q);
    });
    document.addEventListener('keydown', (e) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
      if ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        if (box.hidden) open();
      } else if (e.key === 'Escape') {
        if (!box.hidden) close();
        if (menuOpen) closeMenu();
        if (!$('[data-modal]').hidden) closeModal();
      }
    });
  }

  // --- FAQ ---
  function initFaq() {
    const toggle = (b, open) => {
      const p = document.getElementById(b.getAttribute('aria-controls'));
      b.setAttribute('aria-expanded', String(open));
      if (HAS_GSAP) {
        gsap.to(p, {
          height: open ? 'auto' : 0, duration: RM ? 0 : (open ? .75 : .45), ease: open ? 'expo.out' : 'power3.inOut',
          onComplete: () => { if (window.ScrollTrigger) ScrollTrigger.refresh(); },
        });
        if (open && !RM) gsap.fromTo($('p', p), { y: 16, opacity: 0 }, { y: 0, opacity: 1, duration: .6, delay: .08, ease: 'power3.out' });
      } else {
        p.style.height = open ? 'auto' : '0';
      }
    };
    $$('.qa button').forEach((b) => {
      b.addEventListener('click', () => {
        const isOpen = b.getAttribute('aria-expanded') === 'true';
        $$('.qa button[aria-expanded="true"]').forEach((o) => { if (o !== b) toggle(o, false); });
        toggle(b, !isOpen);
      });
    });
  }

  // --- modal filmu ---
  let lastFocus = null;
  function openModal(id) {
    // otwarta z pliku (file://) strona nie wyśle adresu – YouTube odmawia odtwarzania (błąd 153)
    if (location.protocol === 'file:') {
      window.open(`https://www.youtube.com/shorts/${encodeURIComponent(id)}`, '_blank', 'noopener');
      return;
    }
    const m = $('[data-modal]');
    $('[data-modal-frame]').innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0&playsinline=1" title="Film z kanału AgroSerwis Nysa" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
    $('[data-modal-alt]').href = `https://www.youtube.com/shorts/${encodeURIComponent(id)}`;
    lastFocus = document.activeElement;
    m.hidden = false; overlayOpen = true;
    if (lenis) lenis.stop();
    if (HAS_GSAP && !RM) {
      gsap.fromTo('.modal__backdrop', { opacity: 0 }, { opacity: 1, duration: .4 });
      gsap.fromTo('.modal__box', { y: 70, scale: .9, opacity: 0 }, { y: 0, scale: 1, opacity: 1, duration: .7, ease: 'expo.out' });
    }
    $('.modal__close').focus();
  }
  function closeModal() {
    const m = $('[data-modal]');
    m.hidden = true; overlayOpen = false;
    $('[data-modal-frame]').innerHTML = '';
    if (lenis) lenis.start();
    if (lastFocus) lastFocus.focus({ preventScroll: true });
  }
  function initModal() {
    $$('[data-modal-close]').forEach((b) => b.addEventListener('click', closeModal));
  }

  /* ---------------------------------------------------------
     3. Pomocnicze animacje
     --------------------------------------------------------- */
  function split(el) {
    if (el._chars) return el._chars;
    // tylko zwykłe białe znaki – twarda spacja (&nbsp;) zostaje w środku słowa
    const text = el.textContent.replace(/[ \t\r\n]+/g, ' ').trim();
    el.setAttribute('aria-label', text.replace(/\u00a0/g, ' '));
    el.innerHTML = text.split(' ').map((w) =>
      `<span class="split-w" aria-hidden="true">${Array.from(w).map((c) => `<span class="split-c">${c === '\u00a0' ? '&nbsp;' : esc(c)}</span>`).join('')}</span>`
    ).join(' ');
    el._chars = $$('.split-c', el);
    return el._chars;
  }

  function splitIn(el, delay) {
    const chars = split(el);
    // litery „przewracają się” do przodu w 3D (perspektywa na .split-w w CSS)
    return gsap.fromTo(chars, { yPercent: 100, rotationX: -88, opacity: 0, transformOrigin: '50% 0%' }, {
      yPercent: 0, rotationX: 0, opacity: 1, duration: 1.1, ease: 'expo.out', stagger: { each: .022 }, delay: delay || 0,
    });
  }

  function initSplits() {
    $$('[data-split]').forEach((el) => {
      if (el.closest('.hero')) return;
      const chars = split(el);
      gsap.set(chars, { yPercent: 100, rotationX: -88, opacity: 0, transformOrigin: '50% 0%' });
      ScrollTrigger.create({
        trigger: el, start: 'top 88%', once: true,
        onEnter: () => gsap.to(chars, { yPercent: 0, rotationX: 0, opacity: 1, duration: 1.1, ease: 'expo.out', stagger: { each: .02 } }),
      });
    });
  }

  function initReveals() {
    $$('[data-reveal]').forEach((el) => {
      gsap.set(el, { y: 50, opacity: 0 });
      ScrollTrigger.create({
        trigger: el, start: 'top 92%', once: true,
        onEnter: () => gsap.to(el, { y: 0, opacity: 1, duration: 1.1, ease: 'expo.out', clearProps: 'transform,opacity' }),
      });
    });
  }

  function batchIn(selector, from, extra) {
    const els = $$(selector);
    if (!els.length) return;
    // przejścia CSS na transform walczyłyby z GSAP – wyłączone na czas wejścia
    els.forEach((el) => { el.style.transition = 'none'; });
    gsap.set(els, from);
    ScrollTrigger.batch(els, {
      start: 'top 92%', once: true,
      onEnter: (batch) => gsap.to(batch, Object.assign({
        x: 0, y: 0, rotation: 0, rotationX: 0, rotationY: 0, scale: 1, opacity: 1,
        duration: 1.1, ease: 'expo.out', stagger: .07, clearProps: 'transform,opacity,transition',
      }, extra || {})),
    });
  }

  function initTilt() {
    if (!FINE || RM) return;
    $$('[data-tilt]').forEach((el) => {
      const rx = gsap.quickTo(el, 'rotationX', { duration: .6, ease: 'power3' });
      const ry = gsap.quickTo(el, 'rotationY', { duration: .6, ease: 'power3' });
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
        rx((.5 - py) * 10);
        ry((px - .5) * 12);
        el.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
        el.style.setProperty('--my', (py * 100).toFixed(1) + '%');
      });
      el.addEventListener('pointerleave', () => { rx(0); ry(0); });
    });
  }

  function initMagnet() {
    if (!FINE || RM) return;
    $$('[data-magnet]').forEach((el) => {
      const xTo = gsap.quickTo(el, 'x', { duration: .7, ease: 'elastic.out(1, .45)' });
      const yTo = gsap.quickTo(el, 'y', { duration: .7, ease: 'elastic.out(1, .45)' });
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        xTo((e.clientX - (r.left + r.width / 2)) * .22);
        yTo((e.clientY - (r.top + r.height / 2)) * .3);
        el.style.setProperty('--x', (e.clientX - r.left) + 'px');
        el.style.setProperty('--y', (e.clientY - r.top) + 'px');
      });
      el.addEventListener('pointerleave', () => { xTo(0); yTo(0); });
    });
  }

  /* ---------------------------------------------------------
     4. Nagłówek, motyw, postęp
     --------------------------------------------------------- */
  function applyTheme(t) {
    const hdr = $('[data-hdr]');
    hdr.classList.toggle('is-dark', t === 'dark');
    hdr.classList.toggle('is-orange', t === 'orange');
  }

  function initHeader() {
    const hdr = $('[data-hdr]'), bar = $('[data-progress]');
    ScrollTrigger.create({
      start: 0, end: 'max',
      onUpdate: (self) => {
        const y = self.scroll();
        document.body.classList.toggle('is-scrolled', y > 40);
        document.body.classList.toggle('is-past-hero', y > window.innerHeight * .75);
        if (!overlayOpen) {
          if (y > 320 && self.direction === 1) hdr.classList.add('is-hidden');
          else if (self.direction === -1 || y <= 320) hdr.classList.remove('is-hidden');
        }
        bar.style.transform = `scaleX(${self.progress.toFixed(4)})`;
      },
    });
    $$('main [data-theme], footer[data-theme]').forEach((sec) => {
      ScrollTrigger.create({
        trigger: sec, start: 'top 52px', end: 'bottom 52px',
        onToggle: (self) => {
          if (!self.isActive) return;
          hdrTheme = sec.dataset.theme;
          if (!menuOpen) applyTheme(hdrTheme);
        },
      });
    });
    $$('.hdr__nav a').forEach((a) => {
      const t = $(a.getAttribute('href'));
      if (!t) return;
      ScrollTrigger.create({
        trigger: t, start: 'top 55%', end: 'bottom 55%',
        onToggle: (self) => a.classList.toggle('is-current', self.isActive),
      });
    });
  }

  /* ---------------------------------------------------------
     5. HERO – produkty na łuku 3D
     --------------------------------------------------------- */
  const ringState = { intro: RM ? 1 : 0 };
  function initRing() {
    const ring = $('[data-ring]');
    if (!ring) return;
    const hero = $('.hero');
    const items = $$('.ring__item', ring);
    const N = items.length, STEP = Math.PI * 2 / N;
    const nameEl = $('[data-ring-name]'), idxEl = $('[data-ring-index]'), linkEl = $('[data-ring-link]'), ghost = $('[data-ghost]');
    // auto: < 0 = przerwa po ruchu użytkownika (sekundy), v = obecne tempo samoobrotu (kategorie na sekundę)
    const st = { pos: 0, target: 0, drag: false, vis: true, hoverItem: false, W: 0, H: 0, S: 160, Rx: 400, Ry: 60, cy: 200, front: 1.5, current: -1, t: 0, auto: 0, v: 0, spinning: false, spread: 0 };
    const AUTO_V = .3;
    const easeIntro = gsap.parseEase('expo.out');

    function measure() {
      const r = ring.getBoundingClientRect();
      st.W = r.width; st.H = r.height;
      const vw = window.innerWidth, mob = vw < 768;
      st.front = mob ? 1.55 : 1.5;
      st.cy = st.H * (mob ? .44 : .45);
      const maxS = (st.H - st.cy - 8) / (.77 * st.front);
      st.S = clamp(Math.min(vw * (mob ? .30 : .155), maxS, st.H * .5), 84, 250);
      st.Rx = Math.min(vw * (mob ? .62 : .37), 660);
      st.Ry = st.S * .36;
      const fh = st.S * st.front;
      ring.style.setProperty('--s', st.S.toFixed(1) + 'px');
      ring.style.setProperty('--cy', st.cy.toFixed(1) + 'px');
      ring.style.setProperty('--pw', (fh * .9).toFixed(1) + 'px');
      ring.style.setProperty('--py', (st.cy + fh * .36).toFixed(1) + 'px');
      // kolorowe koło za środkowym sprzętem (w tle sekcji, pod napisem-duchem)
      hero.style.setProperty('--sun-y', (ring.offsetTop + st.cy - st.S * .1).toFixed(1) + 'px');
      hero.style.setProperty('--sun-d', (fh * 1.42).toFixed(1) + 'px');
      fitGhost();
    }

    function fitGhost() {
      const txt = ghost.textContent || '';
      const vw = window.innerWidth;
      const fs = Math.min(vw * .24, (vw * .98) / Math.max(4, txt.length * .5));
      ghost.parentElement.style.fontSize = fs.toFixed(1) + 'px';
    }

    function layout() {
      const bob = RM ? 0 : 1;
      for (let i = 0; i < N; i++) {
        let a = (i - st.pos) * STEP;
        a = Math.atan2(Math.sin(a), Math.cos(a));
        const z = Math.cos(a), sn = Math.sin(a);
        const d = (z + 1) / 2;
        const f = Math.max(0, 1 - Math.abs(a) / STEP);
        const fe = f * f * (3 - 2 * f);
        let scale = (.36 + .64 * Math.pow(d, 1.6)) * (1 + (st.front - 1) * fe);
        let x = sn * st.Rx;
        let y = -(1 - z) * st.Ry * 1.35 - fe * st.S * .1;
        y += Math.sin(st.t * 1.5 + i * 1.7) * (3 + 5 * fe) * bob;
        const rz = sn * 9 * (1 - fe);
        const ry = -sn * 26;
        let op = .16 + .84 * Math.pow(d, .9);
        // przewijanie w dół: łuk się rozchyla, tylne sprzęty unoszą się do góry
        if (st.spread > 0) {
          x *= 1 + st.spread * .55;
          y -= st.spread * st.S * .55 * (1 - d);
        }
        // wejście
        if (ringState.intro < 1) {
          const k = easeIntro(clamp((ringState.intro - (i / N) * .35) / .65, 0, 1));
          x *= k;
          y = lerp(st.H * .7, y, k);
          scale *= lerp(.2, 1, k);
          op *= k;
        }
        const el = items[i];
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) perspective(900px) rotateY(${ry.toFixed(2)}deg) rotate(${rz.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
        // głębia samą przezroczystością i skalą – filtr (blur, brightness) przeliczany co klatkę przycinał telefony
        el.style.opacity = op.toFixed(3);
        el.style.zIndex = String(Math.round(d * 100) + (fe > .5 ? 100 : 0));
      }
    }

    function swapText(el, txt, instant) {
      if (instant || RM) { el.textContent = txt; return; }
      gsap.killTweensOf(el);
      gsap.to(el, {
        yPercent: -115, duration: .2, ease: 'power2.in',
        onComplete: () => { el.textContent = txt; gsap.fromTo(el, { yPercent: 115 }, { yPercent: 0, duration: .55, ease: 'expo.out' }); },
      });
    }
    function swapGhost(txt, instant) {
      if (instant || RM) { ghost.textContent = txt; fitGhost(); return; }
      gsap.killTweensOf(ghost);
      gsap.to(ghost, {
        opacity: 0, scale: .94, duration: .22, ease: 'power2.in',
        onComplete: () => { ghost.textContent = txt; fitGhost(); gsap.fromTo(ghost, { opacity: 0, scale: 1.08 }, { opacity: 1, scale: 1, duration: .9, ease: 'expo.out' }); },
      });
    }

    function setCurrent(i) {
      const first = st.current === -1;
      st.current = i;
      const it = items[i];
      const name = it.dataset.name;
      idxEl.textContent = pad2(i + 1);
      linkEl.href = it.href;
      linkEl.setAttribute('aria-label', 'Zobacz kategorię: ' + name);
      items.forEach((el, k) => { el.tabIndex = k === i ? 0 : -1; });
      if (first) hero.style.setProperty('--accent', it.dataset.accent);
      else gsap.to(hero, { '--accent': it.dataset.accent, duration: .8, ease: 'power2.out' });
      swapText(nameEl, name, first);
      swapGhost(name, first);
    }

    // wejście na stronę: cały łuk robi jeden pełny obrót i zwalnia na pierwszej kategorii
    let spinTw = null;
    const stopSpin = () => {
      if (!spinTw) return;
      spinTw.kill(); spinTw = null; st.spinning = false;
    };
    ringState.spin = () => {
      if (RM) return;
      const o = { p: st.pos - N };
      st.spinning = true;
      spinTw = gsap.to(o, {
        p: Math.round(st.pos), duration: 3.1, ease: 'power3.out',
        onUpdate: () => { st.pos = st.target = o.p; },
        onComplete: () => { spinTw = null; st.spinning = false; st.auto = -.4; },
      });
    };
    // ruch użytkownika: samoobrót staje od razu i wraca po chwili
    const bumpAuto = () => { stopSpin(); st.auto = -2.5; st.v = 0; };
    function goTo(i) {
      const base = Math.round(st.target);
      const diff = ((i - wrap(base, N)) % N + N + N / 2) % N - N / 2;
      st.target = base + diff;
      bumpAuto();
    }

    // przeciąganie
    let downX = 0, downPos = 0, lastX = 0, lastT = 0, vel = 0, moved = false, pid = null;
    const spacing = () => Math.max(60, st.Rx * Math.sin(STEP) * 1.05);
    ring.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('button')) return;
      bumpAuto();
      st.drag = true; moved = false; pid = e.pointerId;
      downX = lastX = e.clientX; downPos = st.pos; lastT = performance.now(); vel = 0;
    });
    window.addEventListener('pointermove', (e) => {
      if (!st.drag || e.pointerId !== pid) return;
      const dx = e.clientX - downX;
      if (!moved && Math.abs(dx) > 6) {
        moved = true;
        ring.classList.add('is-drag');
        try { ring.setPointerCapture(pid); } catch (err) { /* nic */ }
      }
      if (!moved) return;
      st.pos = downPos - dx / spacing();
      const now = performance.now(), dt = now - lastT;
      if (dt > 0) vel = lerp(vel, (e.clientX - lastX) / dt, .45);
      lastX = e.clientX; lastT = now;
    });
    const up = () => {
      if (!st.drag) return;
      st.drag = false;
      ring.classList.remove('is-drag');
      if (moved) { st.target = Math.round(st.pos - (vel * 240) / spacing()); bumpAuto(); }
      else st.target = Math.round(st.pos);
    };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    ring.addEventListener('dragstart', (e) => e.preventDefault());
    ring.addEventListener('click', (e) => {
      if (moved) { e.preventDefault(); moved = false; return; }
      const it = e.target.closest('.ring__item');
      if (!it) return;
      const i = items.indexOf(it);
      if (i !== st.current) { e.preventDefault(); goTo(i); }
    });
    ring.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); st.target = Math.round(st.target) + 1; bumpAuto(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); st.target = Math.round(st.target) - 1; bumpAuto(); }
      else if (e.key === 'Enter' && e.target === ring) { openUrl(items[st.current].href); }
    });
    let lastWheel = 0;
    ring.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || Math.abs(e.deltaX) < 6) return;
      e.preventDefault();
      const now = performance.now();
      if (now - lastWheel > 380) { st.target = Math.round(st.target) + Math.sign(e.deltaX); lastWheel = now; bumpAuto(); }
    }, { passive: false });
    items.forEach((el) => {
      el.addEventListener('pointerenter', () => { st.hoverItem = true; });
      el.addEventListener('pointerleave', () => { st.hoverItem = false; });
      el.addEventListener('focus', () => { const i = items.indexOf(el); if (i !== st.current) goTo(i); });
    });
    $('[data-ring-prev]').addEventListener('click', () => { st.target = Math.round(st.target) - 1; bumpAuto(); });
    $('[data-ring-next]').addEventListener('click', () => { st.target = Math.round(st.target) + 1; bumpAuto(); });

    ScrollTrigger.create({ trigger: hero, start: 'top bottom', end: 'bottom top', onToggle: (s) => { st.vis = s.isActive; } });

    gsap.ticker.add((time, dtMs) => {
      if (!st.vis) return;
      const dt = Math.min(.05, dtMs / 1000);
      st.t += dt;
      if (!st.drag && !st.spinning) {
        // samoobrót: stałe, płynne tempo (pod myszką wolniej), po ruchu użytkownika chwila przerwy
        if (st.auto < 0) st.auto = Math.min(0, st.auto + dt);
        const chce = (!RM && ringState.intro >= 1 && !overlayOpen && st.auto >= 0) ? AUTO_V * (st.hoverItem ? .22 : 1) : 0;
        st.v += (chce - st.v) * (1 - Math.exp(-dt * 2.4));
        if (st.v > .001) st.target += st.v * dt;
        st.pos += (st.target - st.pos) * (RM ? 1 : 1 - Math.exp(-dt * 7));
      }
      layout();
      if (!st.spinning) {
        const cur = wrap(Math.round(st.pos), N);
        if (cur !== st.current) setCurrent(cur);
      }
    });

    // wysokość sceny zależy od czcionek i tytułu – mierzymy przy każdej zmianie rozmiaru
    if (window.ResizeObserver) new ResizeObserver(measure).observe(ring);
    else window.addEventListener('resize', measure);
    if (document.fonts) document.fonts.ready.then(measure);
    measure();
    setCurrent(0);
    layout();

    if (!RM) {
      const sc = { trigger: hero, start: 'top top', end: 'bottom top', scrub: true };
      gsap.to(ring, { yPercent: -10, scale: .9, ease: 'none', scrollTrigger: sc });
      gsap.to('.hero__copy', { y: -90, opacity: 0, ease: 'none', scrollTrigger: { trigger: hero, start: 'top top', end: '55% top', scrub: true } });
      gsap.to(ghost, { xPercent: -14, ease: 'none', scrollTrigger: sc });
      gsap.to('.hero__label', { y: 60, opacity: 0, ease: 'none', scrollTrigger: { trigger: hero, start: '30% top', end: '80% top', scrub: true } });
      gsap.to('.hero__sun', { yPercent: 26, scale: 1.25, ease: 'none', scrollTrigger: sc });
      ScrollTrigger.create({ trigger: hero, start: 'top top', end: 'bottom top', onUpdate: (s) => { st.spread = s.progress; } });
    }
  }

  function heroIntro() {
    if (RM) return;
    const hdr = $('[data-hdr]');
    hdr.style.transition = 'none';
    const tl = gsap.timeline();
    tl.from(hdr, { y: -40, opacity: 0, duration: .9, ease: 'expo.out', clearProps: 'transform,opacity,transition' }, 0)
      .from('.hero__copy .eyebrow', { y: 24, opacity: 0, duration: .8, ease: 'expo.out' }, .05)
      .add(splitIn($('.hero__title')), .1)
      .from('.hero__ctas > *', { y: 30, opacity: 0, duration: .9, ease: 'expo.out', stagger: .08 }, .45)
      .to(ringState, { intro: 1, duration: 1.9, ease: 'none' }, .15)
      .add(() => { if (ringState.spin) ringState.spin(); }, .15)
      .from('.hero__sun', { scale: 0, duration: 1.5, ease: 'expo.out' }, .3)
      .from('.hero__sun i', { opacity: 0, duration: 1.6, ease: 'power2.out', stagger: .15 }, .6)
      .from('.pedestal', { scale: .5, opacity: 0, duration: 1.3, ease: 'expo.out' }, .55)
      .from('.hero__label > *', { y: 36, opacity: 0, duration: .9, ease: 'expo.out', stagger: .08 }, .9)
      .from('.hero__ghost', { opacity: 0, duration: 1.2 }, .6);
  }

  /* ---------------------------------------------------------
     6. Ekran ładowania
     --------------------------------------------------------- */
  function runLoader(done) {
    const loader = $('[data-loader]');
    // powrót z karty produktu albo listy – bez ekranu ładowania (przejście robi przeglądarka)
    if (!loader || RM || html.classList.contains('z-wewnatrz')) { if (loader) loader.classList.add('is-done'); done(); return; }
    let seen = false;
    try { seen = sessionStorage.getItem('asn-intro') === '1'; } catch (err) { /* nic */ }
    const imgs = $$('.ring__item img, .hdr__logo img, .hero__venom');
    let loaded = 0;
    imgs.forEach((img) => {
      if (img.complete) loaded++;
      else {
        img.addEventListener('load', () => loaded++, { once: true });
        img.addEventListener('error', () => loaded++, { once: true });
      }
    });
    const num = $('[data-loader-num]'), bar = $('[data-loader-bar]');
    const minTime = seen ? .45 : 1.3;
    const t0 = performance.now();
    let p = 0, finished = false;
    gsap.set('.loader__curtain', { clipPath: 'inset(0% 0% 0% 0%)' });
    const finish = () => {
      if (finished) return;
      finished = true;
      num.textContent = '100';
      bar.style.transform = 'scaleX(1)';
      try { sessionStorage.setItem('asn-intro', '1'); } catch (err) { /* nic */ }
      gsap.timeline({ onComplete: () => loader.classList.add('is-done') })
        .to('.loader__inner', { yPercent: -40, opacity: 0, duration: .55, ease: 'power3.in' })
        .to('.loader__curtain', { clipPath: 'inset(0% 0% 100% 0%)', duration: 1, ease: 'expo.inOut' }, '-=.15')
        .add(done, '-=.6');
    };
    const tick = () => {
      const el = (performance.now() - t0) / 1000;
      const goal = Math.min(imgs.length ? loaded / imgs.length : 1, el / minTime);
      p += (goal - p) * .14;
      if (goal >= 1 && p > .992) p = 1;
      num.textContent = String(Math.round(p * 100));
      bar.style.transform = `scaleX(${p.toFixed(3)})`;
      if (p >= 1 || el > 6) { finish(); return; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /* ---------------------------------------------------------
     7. Slider banerów
     --------------------------------------------------------- */
  function initSlider() {
    const root = $('[data-slider]');
    if (!root) return;
    const frame = $('[data-slider-frame]', root);
    const slides = $$('[data-slide]', root);
    const dots = $$('[data-slider-dots] button', root);
    const idx = $('[data-slider-index]', root);
    const N = slides.length;
    let cur = 0, busy = false, paused = false, inView = false;
    const prog = { p: 0 };
    slides.forEach((s, i) => {
      if (i) gsap.set(s, { clipPath: 'inset(0% 0% 0% 100%)' });
      s.setAttribute('aria-hidden', i ? 'true' : 'false');
      if (i) s.setAttribute('tabindex', '-1');
    });
    const auto = gsap.to(prog, {
      p: 1, duration: 6.5, ease: 'none', paused: true,
      onUpdate: () => dots[cur].style.setProperty('--p', prog.p.toFixed(3)),
      onComplete: () => go(cur + 1, 1),
    });
    const sync = () => { if (inView && !paused && !RM && !document.hidden) auto.play(); else auto.pause(); };

    function go(n, dir) {
      n = wrap(n, N);
      if (busy || n === cur) return;
      busy = true;
      dir = dir || (n > cur ? 1 : -1);
      const from = slides[cur], to = slides[n];
      const imgFrom = $('img', from), imgTo = $('img', to);
      to.classList.add('is-in');
      to.setAttribute('aria-hidden', 'false'); to.removeAttribute('tabindex');
      from.setAttribute('aria-hidden', 'true'); from.setAttribute('tabindex', '-1');
      const dur = RM ? 0 : 1.15;
      gsap.timeline({
        onComplete: () => {
          from.classList.remove('is-active');
          to.classList.remove('is-in');
          to.classList.add('is-active');
          gsap.set(from, { clipPath: 'inset(0% 0% 0% 100%)' });
          gsap.set(imgFrom, { clearProps: 'transform' });
          busy = false;
        },
      })
        .fromTo(to, { clipPath: dir > 0 ? 'inset(0% 0% 0% 100%)' : 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: dur, ease: 'expo.inOut' }, 0)
        .fromTo(imgTo, { scale: 1.2, xPercent: dir * 10 }, { scale: 1, xPercent: 0, duration: dur * 1.25, ease: 'expo.out' }, dur * .1)
        .to(imgFrom, { xPercent: -dir * 14, scale: 1.06, duration: dur, ease: 'expo.inOut' }, 0);
      cur = n;
      idx.textContent = pad2(n + 1);
      dots.forEach((d, i) => {
        d.classList.toggle('is-done', i < n);
        d.style.setProperty('--p', 0);
        d.setAttribute('aria-current', i === n ? 'true' : 'false');
      });
      prog.p = 0;
      auto.restart();
      sync();
    }

    dots.forEach((d, i) => d.addEventListener('click', () => go(i)));
    $('[data-slider-prev]', root).addEventListener('click', () => go(cur - 1, -1));
    $('[data-slider-next]', root).addEventListener('click', () => go(cur + 1, 1));
    frame.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { paused = true; sync(); } });
    frame.addEventListener('pointerleave', () => { paused = false; sync(); });
    // przesuwanie palcem / myszą
    let sx = 0, sy = 0, down = false, swiped = false;
    frame.addEventListener('pointerdown', (e) => { down = true; swiped = false; sx = e.clientX; sy = e.clientY; });
    window.addEventListener('pointerup', (e) => {
      if (!down) return;
      down = false;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) { swiped = true; go(cur + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1); }
    });
    frame.addEventListener('click', (e) => { if (swiped) { e.preventDefault(); swiped = false; } }, true);
    frame.addEventListener('dragstart', (e) => e.preventDefault());
    document.addEventListener('visibilitychange', sync);
    ScrollTrigger.create({ trigger: root, start: 'top bottom', end: 'bottom top', onToggle: (s) => { inView = s.isActive; sync(); } });
    if (!RM) {
      gsap.fromTo(frame, { scale: .9, y: 50 }, { scale: 1, y: 0, ease: 'none', scrollTrigger: { trigger: root, start: 'top bottom', end: 'top 60%', scrub: .5 } });
    }
    dots[0].setAttribute('aria-current', 'true');
  }

  /* ---------------------------------------------------------
     8. Produkt dnia – jeden ekran: wejście, karta 3D, liczniki
     --------------------------------------------------------- */
  let priced = false;
  function priceAnim() {
    const pd = D.produktDnia;
    if (priced || !pd || RM) return;
    priced = true;
    const el = $('[data-deal-price]');
    const to = parsePrice(pd.cena), from = parsePrice(pd.cenaRegularna) || to;
    const o = { v: from };
    gsap.fromTo('.deal__was s', { '--strike': 0 }, { '--strike': 1, duration: .7, ease: 'power2.out' });
    gsap.to(o, { v: to, duration: 1.6, ease: 'expo.out', onUpdate: () => { el.textContent = fmtPrice(o.v); }, onComplete: () => { el.textContent = pd.cena; } });
    gsap.fromTo('[data-deal-off]', { scale: 0, rotate: -40 }, { scale: 1, rotate: -4, duration: .9, ease: 'back.out(2.6)', delay: .55 });
  }

  // „650 m³/h” liczy się od zera do 650, na końcu zostaje dokładnie tekst ze sklepu
  function countUp(el, delay) {
    const txt = el.textContent;
    const m = txt.match(/^(\d{1,3}(?:[  ]\d{3})+|\d+)([.,]\d+)?/);
    if (!m) return;
    const dec = m[2] ? m[2].length - 1 : 0;
    const val = parseFloat(m[1].replace(/[  ]/g, '') + (m[2] ? '.' + m[2].slice(1) : ''));
    if (!(val > 0)) return;
    const rest = txt.slice(m[0].length);
    const fmt = (v) => (dec ? v.toFixed(dec).replace('.', ',') : Math.round(v).toLocaleString('pl-PL')) + rest;
    const o = { v: 0 };
    el.textContent = fmt(0);
    gsap.to(o, { v: val, duration: 1.5, delay: delay || 0, ease: 'expo.out', onUpdate: () => { el.textContent = fmt(o.v); }, onComplete: () => { el.textContent = txt; } });
  }

  function initDeal() {
    const sec = $('.deal');
    if (!sec || sec.hidden) return;
    const stage = $('[data-deal-stage]', sec), float = $('.deal__float', sec), card = $('[data-deal-card]', sec);
    const glare = $('.deal__glare', sec), flipBtn = $('[data-deal-flip]', sec), ghost = $('[data-deal-ghost]', sec);
    const head = $('.deal__head', sec), steps = $$('.deal__step', sec), offer = $('[data-deal-offer]', sec);
    if (!stage || !card || !flipBtn) return;

    // karta: przechylenie (rx, ry) i obrót na drugie zdjęcie (flip) składane w jedno przekształcenie
    const st = { flip: 0, rx: 0, ry: 0 };
    const render = () => gsap.set(card, { rotationX: st.rx, rotationY: st.flip + st.ry });
    let tyl = false;
    const obroc = () => {
      tyl = !tyl;
      flipBtn.setAttribute('aria-pressed', String(tyl));
      gsap.to(st, { flip: tyl ? 180 : 0, duration: RM ? 0 : 1.1, ease: 'power3.inOut', overwrite: 'auto', onUpdate: render });
    };
    flipBtn.addEventListener('click', obroc);
    card.addEventListener('click', obroc);

    if (RM) return;
    if (FINE) {
      const qx = gsap.quickTo(st, 'rx', { duration: .7, ease: 'power3', onUpdate: render });
      const qy = gsap.quickTo(st, 'ry', { duration: .7, ease: 'power3', onUpdate: render });
      stage.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse') return;
        const r = stage.getBoundingClientRect();
        const px = clamp((e.clientX - r.left) / r.width, 0, 1) - .5, py = clamp((e.clientY - r.top) / r.height, 0, 1) - .5;
        qx(-py * 18);
        qy(px * 26);
        glare.style.setProperty('--glare', (110 - (px + .5) * 130).toFixed(1) + '%');
      });
      stage.addEventListener('pointerleave', () => { qx(0); qy(0); });
    }

    // przewijanie lekko obraca kartę i przesuwa napis w tle – bez przypinania sekcji
    const sc = { trigger: sec, start: 'top bottom', end: 'bottom top' };
    gsap.fromTo(float, { rotationY: -22, rotationZ: -2.5 }, { rotationY: 16, rotationZ: 2, ease: 'none', scrollTrigger: Object.assign({ scrub: .8 }, sc) });
    gsap.fromTo(ghost, { xPercent: 10 }, { xPercent: -10, ease: 'none', scrollTrigger: Object.assign({ scrub: true }, sc) });
    // karta unosi się i opada, a cień pod nią oddycha w tym samym rytmie
    const shadow = $('.deal__shadow', sec), off = $('[data-deal-off]', sec);
    const bob = gsap.timeline({ repeat: -1, yoyo: true, paused: true, defaults: { duration: 2.6, ease: 'sine.inOut' } })
      .to(float, { y: -14 }, 0)
      .to(shadow, { scaleX: .82, opacity: .58 }, 0);
    // naklejka z rabatem co kilka sekund podskakuje (po wejściu ceny, tylko gdy sekcja jest na ekranie)
    const wob = gsap.timeline({ repeat: -1, repeatDelay: 3.2, paused: true })
      .to(off, { scale: 1.16, rotate: -12, duration: .22, ease: 'power2.out' })
      .to(off, { scale: 1, rotate: 3, duration: .26, ease: 'power2.inOut' })
      .to(off, { rotate: -4, duration: .8, ease: 'elastic.out(1, .4)' });
    let widac = false, wobGotowy = false;
    const ruch = () => {
      if (widac) bob.play(); else bob.pause();
      if (wobGotowy && widac) wob.play(); else wob.pause();
    };
    ScrollTrigger.create(Object.assign({ onToggle: (s) => { widac = s.isActive; ruch(); } }, sc));

    // wejście: wszystko naraz, raz i krótko – treść stoi na miejscu, zanim sekcja wypełni ekran
    steps.forEach((el) => { el.style.transition = 'none'; });
    const tl = gsap.timeline({ paused: true, defaults: { ease: 'expo.out' } });
    tl.from(head.children, { y: 40, opacity: 0, duration: 1, stagger: .08 }, 0)
      .from(stage, { y: 120, scale: .74, opacity: 0, duration: 1.4 }, .05)
      .from(st, { ry: -150, duration: 1.8, ease: 'power4.out', onUpdate: render }, .05)
      .from(steps, { y: 56, rotationX: -32, transformPerspective: 900, transformOrigin: '50% 0%', opacity: 0, duration: 1.1, stagger: .07, clearProps: 'transform,opacity' }, .2)
      .add(() => $$('.deal__val', sec).forEach((v, i) => countUp(v, i * .08)), .3)
      .from(offer, { x: 70, opacity: 0, duration: 1.2, clearProps: 'transform,opacity' }, .25)
      .add(priceAnim, .65)
      .add(() => gsap.delayedCall(2.2, () => { wobGotowy = !off.hidden; ruch(); }), .65)
      .add(() => steps.forEach((el) => { el.style.transition = ''; }));
    ScrollTrigger.create({ trigger: sec, start: 'top 82%', once: true, onEnter: () => tl.play() });
  }

  /* ---------------------------------------------------------
     9. Kategorie, bestsellery, szyny
     --------------------------------------------------------- */
  function initBento() {
    batchIn('.bento .tile', { y: 90, rotationX: -32, opacity: 0, transformOrigin: '50% 100%' });
    batchIn('.depts a', { y: 30, opacity: 0 }, { stagger: .05 });
  }

  function initPodium() {
    const podium = $('[data-podium]');
    if (!podium) return;
    const blocks = $$('.podium__block', podium), cards = $$('.pcard', podium), ranks = $$('.podium__rank', podium);
    gsap.set(blocks, { height: 0 });
    cards.forEach((c) => { c.style.transition = 'none'; });
    gsap.set(cards, { y: -80, opacity: 0 });
    gsap.set(ranks, { yPercent: 50, opacity: 0 });
    ScrollTrigger.create({
      trigger: podium, start: 'top 78%', once: true,
      onEnter: () => {
        gsap.timeline()
          .to(blocks, { height: (i, el) => (getComputedStyle(el).getPropertyValue('--h') || '80px').trim(), duration: 1.4, ease: 'elastic.out(1, .55)', stagger: .14 })
          .to(cards, { y: 0, opacity: 1, duration: 1, ease: 'back.out(1.5)', stagger: .12, clearProps: 'transform,opacity,transition' }, .1)
          .to(ranks, { yPercent: 0, opacity: 1, duration: 1.2, ease: 'expo.out', stagger: .12 }, .25)
          .add(() => gsap.set(blocks, { clearProps: 'height' }));
      },
    });
    batchIn('[data-best-rest] .pcard', { x: 120, opacity: 0, rotation: 3 }, { stagger: .08 });
  }

  function dragScroll(el) {
    let down = false, sx = 0, sl = 0, moved = false, v = 0, lx = 0, lt = 0, raf = 0;
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      down = true; moved = false; sx = lx = e.clientX; sl = el.scrollLeft; lt = performance.now(); v = 0;
      cancelAnimationFrame(raf);
    });
    window.addEventListener('pointermove', (e) => {
      if (!down) return;
      const dx = e.clientX - sx;
      if (!moved && Math.abs(dx) > 5) { moved = true; el.classList.add('is-drag'); }
      if (!moved) return;
      el.scrollLeft = sl - dx;
      const now = performance.now();
      v = lerp(v, (e.clientX - lx) / Math.max(1, now - lt), .5);
      lx = e.clientX; lt = now;
    });
    window.addEventListener('pointerup', () => {
      if (!down) return;
      down = false;
      if (!moved) return;
      let vel = v * 16;
      const glide = () => {
        el.scrollLeft -= vel;
        vel *= .94;
        if (Math.abs(vel) > .4) raf = requestAnimationFrame(glide);
        else el.classList.remove('is-drag');
      };
      glide();
      setTimeout(() => { moved = false; }, 0);
    });
    el.addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); } }, true);
    el.addEventListener('dragstart', (e) => e.preventDefault());
  }

  /* ---------------------------------------------------------
     10. Działy – mozaika: banery odsłaniają się raz, przy wejściu
     --------------------------------------------------------- */
  function initStack() {
    const cards = $$('[data-stack] .stack__card');
    if (!cards.length) return;
    const zdjecia = (lista) => lista.map((c) => $('img', c)).filter(Boolean);
    gsap.set(cards, { clipPath: 'inset(14% 10% 14% 10% round 26px)', opacity: 0 });
    gsap.set(zdjecia(cards), { scale: 1.3 });
    ScrollTrigger.batch(cards, {
      start: 'top 90%', once: true,
      onEnter: (batch) => {
        gsap.to(batch, { clipPath: 'inset(0% 0% 0% 0% round 26px)', opacity: 1, duration: 1.2, ease: 'expo.out', stagger: .1, clearProps: 'clipPath,opacity' });
        gsap.to(zdjecia(batch), { scale: 1, duration: 1.6, ease: 'expo.out', stagger: .1, clearProps: 'transform' });
      },
    });
  }

  /* ---------------------------------------------------------
     11. Nowości – pasek na boki: palec, mysz (przeciąganie), strzałki
     --------------------------------------------------------- */
  function initNews() {
    const sc = $('[data-news-scroller]');
    if (!sc) return;
    const prev = $('[data-news-prev]'), next = $('[data-news-next]'), bar = $('[data-news-bar]');
    dragScroll(sc);
    // strzałka przesuwa o tyle kart, ile widać, minus jedna – żeby było widać, skąd się przyjechało
    const krok = () => {
      const c = $('.pcard', sc);
      if (!c) return sc.clientWidth * .8;
      const w = c.offsetWidth + 22;
      return w * Math.max(1, Math.floor(sc.clientWidth / w) - 1);
    };
    const jedz = (dir) => sc.scrollBy({ left: dir * krok(), behavior: RM ? 'auto' : 'smooth' });
    if (prev) prev.addEventListener('click', () => jedz(-1));
    if (next) next.addEventListener('click', () => jedz(1));
    const stan = () => {
      const max = sc.scrollWidth - sc.clientWidth;
      if (prev) prev.disabled = sc.scrollLeft < 4;
      if (next) next.disabled = sc.scrollLeft > max - 4;
      if (bar) {
        bar.style.setProperty('--w', (sc.clientWidth / Math.max(sc.scrollWidth, 1)).toFixed(4));
        bar.style.setProperty('--x', (sc.scrollLeft / Math.max(sc.clientWidth, 1)).toFixed(4));
      }
    };
    sc.addEventListener('scroll', stan, { passive: true });
    window.addEventListener('resize', stan);
    // karty dochodzą do paska skryptem, przed kafelkiem „Wszystkie nowości” – przeglądarka trzyma wtedy
    // przyciągnięcie do tego kafelka i przewija pasek na koniec; wracamy na początek
    const naPoczatek = () => { sc.scrollLeft = 0; stan(); };
    naPoczatek();
    requestAnimationFrame(naPoczatek);
    window.addEventListener('load', () => { if (!sc.matches(':hover')) naPoczatek(); else stan(); });
  }

  /* ---------------------------------------------------------
     12. Doradca, dlaczego, liczniki
     --------------------------------------------------------- */
  function initAdvisor() {
    batchIn('[data-advisor] .acard', { rotationY: -75, opacity: 0, transformOrigin: '0% 50%' }, { stagger: .09, duration: 1.2 });
    if (RM) return;
    // ikony maszyn rysują się kreską (pathLength=1 w SVG), a kropki – grudki, krople, kurz – pojawiają się po nich
    const karty = $$('[data-advisor] .acard');
    karty.forEach((karta, k) => {
      const kreski = $$('.acard__svg [pathLength]', karta);
      const kropki = $$('.acard__svg [fill="currentColor"]', karta);
      if (!kreski.length) return;
      gsap.set(kreski, { strokeDasharray: '1 2', strokeDashoffset: 1 });
      if (kropki.length) gsap.set(kropki, { opacity: 0, scale: 0, transformOrigin: '50% 50%' });
      ScrollTrigger.create({
        trigger: karta, start: 'top 90%', once: true,
        onEnter: () => {
          const tl = gsap.timeline({ delay: .25 + k * .09 })
            .to(kreski, { strokeDashoffset: 0, duration: 1.1, ease: 'power2.inOut', stagger: .045 });
          if (kropki.length) tl.to(kropki, { opacity: 1, scale: 1, duration: .5, ease: 'back.out(3)', stagger: .06, clearProps: 'transform' }, '-=.35');
        },
      });
    });
    // kompas w nagłówku sekcji: okrąg się rysuje, a igła szuka kierunku i się uspokaja
    const kompas = $('[data-kompas] svg');
    if (kompas) {
      const okrag = $('circle[pathLength]', kompas);
      const igla = $('.ico-igla', kompas);
      gsap.set(okrag, { strokeDasharray: '1 2', strokeDashoffset: 1 });
      gsap.set(igla, { rotation: -120, opacity: 0, svgOrigin: '12 12' });
      ScrollTrigger.create({
        trigger: kompas, start: 'top 92%', once: true,
        onEnter: () => {
          gsap.timeline()
            .to(okrag, { strokeDashoffset: 0, duration: .9, ease: 'power2.inOut' })
            .to(igla, { opacity: 1, duration: .25 }, .3)
            .to(igla, { rotation: 0, duration: 2.2, ease: 'elastic.out(1.1, .28)', svgOrigin: '12 12' }, .3);
        },
      });
    }
  }

  function initWhy() {
    $$('[data-odo]').forEach(initOdo);
    if (RM) return;
    const mq = $('[data-scroll-marquee]');
    if (mq) gsap.fromTo(mq, { xPercent: 0 }, { xPercent: -28, ease: 'none', scrollTrigger: { trigger: '.why', start: 'top bottom', end: 'bottom top', scrub: true } });
    $$('.wcard__icon').forEach((svg) => {
      const parts = $$('path, circle', svg);
      parts.forEach((p) => {
        const len = Math.ceil(p.getTotalLength ? p.getTotalLength() : 200);
        p.style.strokeDasharray = len;
        p.style.strokeDashoffset = len;
      });
      ScrollTrigger.create({
        trigger: svg, start: 'top 88%', once: true,
        onEnter: () => gsap.to(parts, { strokeDashoffset: 0, duration: 1.6, ease: 'power2.inOut', stagger: .2 }),
      });
    });
  }

  function initOdo(el) {
    const val = parseInt(el.dataset.odo, 10);
    const suf = el.dataset.suffix || '';
    const label = el.textContent.trim();
    const str = String(val).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    el.innerHTML = '';
    const cols = [];
    const box = document.createElement('span');
    box.setAttribute('aria-hidden', 'true');
    box.style.display = 'contents';
    Array.from(str).forEach((ch) => {
      if (/\d/.test(ch)) {
        const col = document.createElement('span');
        col.className = 'odo__col';
        const strip = document.createElement('span');
        strip.className = 'odo__strip';
        let h = '';
        for (let k = 0; k < 3; k++) for (let d = 0; d < 10; d++) h += `<span>${d}</span>`;
        strip.innerHTML = h;
        col.appendChild(strip);
        box.appendChild(col);
        cols.push({ strip, d: +ch });
      } else {
        const s = document.createElement('span');
        s.className = 'odo__sep';
        box.appendChild(s);
      }
    });
    if (suf) {
      const s = document.createElement('span');
      s.className = 'odo__suf';
      s.textContent = suf.trim();
      s.style.marginLeft = suf.startsWith(' ') ? '.2em' : '.04em';
      box.appendChild(s);
    }
    el.appendChild(box);
    const sr = document.createElement('span');
    sr.className = 'sr-only';
    sr.textContent = label;
    el.appendChild(sr);
    el.removeAttribute('aria-label');
    const final = () => cols.forEach((c) => gsap.set(c.strip, { yPercent: -(20 + c.d) * (100 / 30) }));
    if (RM) { final(); return; }
    ScrollTrigger.create({
      trigger: el, start: 'top 90%', once: true,
      onEnter: () => cols.forEach((c, i) => gsap.fromTo(c.strip, { yPercent: 0 }, {
        yPercent: -(20 + c.d) * (100 / 30), duration: 2.1 + i * .12, ease: 'power4.out', delay: i * .04,
      })),
    });
  }

  /* ---------------------------------------------------------
     13. Filmy – karuzela 3D
     --------------------------------------------------------- */
  function initFlow() {
    const root = $('[data-flow]');
    if (!root) return;
    const cards = $$('.flow__card', root);
    const N = cards.length;
    const idx = $('[data-flow-index]');
    const st = { pos: 0, target: 0, drag: false, vis: false, W: 280, cur: -1 };
    const measure = () => { st.W = cards[0].offsetWidth || 280; };
    function layout() {
      cards.forEach((c, i) => {
        const d = i - st.pos, ad = Math.abs(d), sg = Math.sign(d);
        const x = sg * (Math.min(ad, 1) * st.W * .82 + Math.max(0, ad - 1) * st.W * .52);
        const z = -Math.min(ad, 4) * 150;
        const ry = -clamp(d, -1, 1) * 44;
        const s = 1 - Math.min(ad, 3) * .05;
        const op = ad > 3.3 ? 0 : 1 - Math.max(0, ad - 2) * .7;
        c.style.transform = `translate(-50%, -50%) translate3d(${x.toFixed(1)}px, 0, ${z.toFixed(1)}px) rotateY(${ry.toFixed(2)}deg) scale(${s.toFixed(3)})`;
        c.style.opacity = op.toFixed(3);
        c.style.zIndex = String(100 - Math.round(ad * 10));
        c.style.setProperty('--dim', (Math.min(ad, 2) * .28).toFixed(3));
      });
      const cur = clamp(Math.round(st.pos), 0, N - 1);
      if (cur !== st.cur) {
        st.cur = cur;
        idx.textContent = pad2(cur + 1);
        cards.forEach((c, i) => { c.classList.toggle('is-active', i === cur); c.tabIndex = i === cur ? 0 : -1; });
      }
    }
    let downX = 0, downPos = 0, lastX = 0, lastT = 0, vel = 0, moved = false, pid = null;
    const span = () => st.W * .82;
    root.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      st.drag = true; moved = false; pid = e.pointerId;
      downX = lastX = e.clientX; downPos = st.pos; lastT = performance.now(); vel = 0;
    });
    window.addEventListener('pointermove', (e) => {
      if (!st.drag || e.pointerId !== pid) return;
      const dx = e.clientX - downX;
      if (!moved && Math.abs(dx) > 6) { moved = true; root.classList.add('is-drag'); try { root.setPointerCapture(pid); } catch (err) { /* nic */ } }
      if (!moved) return;
      st.pos = clamp(downPos - dx / span(), -.4, N - .6);
      const now = performance.now(), dt = now - lastT;
      if (dt > 0) vel = lerp(vel, (e.clientX - lastX) / dt, .45);
      lastX = e.clientX; lastT = now;
    });
    const up = () => {
      if (!st.drag) return;
      st.drag = false;
      root.classList.remove('is-drag');
      if (moved) st.target = clamp(Math.round(st.pos - (vel * 220) / span()), 0, N - 1);
    };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    root.addEventListener('dragstart', (e) => e.preventDefault());
    root.addEventListener('click', (e) => {
      const c = e.target.closest('.flow__card');
      if (moved) { e.preventDefault(); moved = false; return; }
      if (!c) return;
      const i = cards.indexOf(c);
      if (i !== st.cur) st.target = i;
      else openModal(c.dataset.yt);
    });
    root.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); st.target = clamp(Math.round(st.target) + 1, 0, N - 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); st.target = clamp(Math.round(st.target) - 1, 0, N - 1); }
    });
    $('[data-flow-prev]').addEventListener('click', () => { st.target = clamp(Math.round(st.target) - 1, 0, N - 1); });
    $('[data-flow-next]').addEventListener('click', () => { st.target = clamp(Math.round(st.target) + 1, 0, N - 1); });
    ScrollTrigger.create({ trigger: root, start: 'top bottom', end: 'bottom top', onToggle: (s) => { st.vis = s.isActive; } });
    gsap.ticker.add((t, dtMs) => {
      if (!st.vis) return;
      const dt = Math.min(.05, dtMs / 1000);
      if (!st.drag) st.pos += (st.target - st.pos) * (RM ? 1 : 1 - Math.exp(-dt * 8));
      layout();
    });
    window.addEventListener('resize', measure);
    measure();
    st.target = st.pos = Math.floor(N / 2);
    layout();
    if (!RM) {
      gsap.from(root, { rotationX: 18, y: 80, opacity: 0, transformPerspective: 1600, duration: 1.3, ease: 'expo.out', clearProps: 'transform,opacity', scrollTrigger: { trigger: root, start: 'top 88%', once: true } });
    }
  }

  /* ---------------------------------------------------------
     14. Marki – suwak porównania
     --------------------------------------------------------- */
  function initVersus() {
    const v = $('[data-versus]'), h = $('[data-versus-handle]');
    if (!v) return;
    let pos = 50, down = false, drag = false, sx = 0;
    const proxy = { p: 50 };
    const set = (p) => {
      pos = clamp(p, 0, 100);
      v.style.setProperty('--pos', pos.toFixed(2) + '%');
      h.setAttribute('aria-valuenow', String(Math.round(pos)));
      h.setAttribute('aria-valuetext', pos > 60 ? 'Więcej świata VENOM' : pos < 40 ? 'Więcej świata TAIA' : 'VENOM i TAIA po równo');
    };
    const animTo = (p, dur, ease) => {
      gsap.killTweensOf(proxy);
      proxy.p = pos;
      gsap.to(proxy, { p, duration: RM ? 0 : (dur || 1.1), ease: ease || 'elastic.out(1, .55)', onUpdate: () => set(proxy.p) });
    };
    const fromEvent = (e) => { const r = v.getBoundingClientRect(); return ((e.clientX - r.left) / r.width) * 100; };
    v.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('a')) return;
      down = true; drag = false; sx = e.clientX;
      if (e.target.closest('[data-versus-handle]')) { drag = true; v.classList.add('is-drag'); gsap.killTweensOf(proxy); }
    });
    window.addEventListener('pointermove', (e) => {
      if (!down) return;
      if (!drag && Math.abs(e.clientX - sx) > 6) { drag = true; v.classList.add('is-drag'); gsap.killTweensOf(proxy); }
      if (drag) set(fromEvent(e));
    });
    const up = () => {
      if (!down) return;
      down = false;
      if (!drag) return;
      drag = false;
      v.classList.remove('is-drag');
      animTo(pos > 80 ? 100 : pos < 20 ? 0 : 50);
    };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    h.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); animTo(pos - 10, .5, 'power3.out'); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); animTo(pos + 10, .5, 'power3.out'); }
      else if (e.key === 'Home') { e.preventDefault(); animTo(0, .7, 'power3.out'); }
      else if (e.key === 'End') { e.preventDefault(); animTo(100, .7, 'power3.out'); }
    });
    h.addEventListener('dblclick', () => animTo(50));
    if (!RM) {
      set(100);
      ScrollTrigger.create({ trigger: v, start: 'top 62%', once: true, onEnter: () => animTo(50, 1.8, 'elastic.out(1, .5)') });
    }
  }

  /* ---------------------------------------------------------
     15. FAQ, społeczność, pasek, finał, stopka
     --------------------------------------------------------- */
  function initFaqGiant() {
    const g = $('[data-giant]');
    if (!g) return;
    const chars = split(g);
    gsap.fromTo(chars, { yPercent: 105, rotate: 8 }, {
      yPercent: 0, rotate: 0, duration: 1.1, ease: 'expo.out', stagger: .04,
      scrollTrigger: { trigger: '.faq', start: 'top 80%', once: true },
    });
    batchIn('.qa', { y: 40, opacity: 0 }, { stagger: .06 });
  }

  function initDeck() {
    const deck = $('[data-deck]');
    if (!deck) return;
    const cards = $$('.scard', deck);
    const mm = gsap.matchMedia();
    // karty wychodzą z jednej talii na swoje miejsca – raz, w nieco ponad sekundę, zamiast przez pół ekranu przewijania
    mm.add('(min-width: 768px)', () => {
      const tl = gsap.timeline({ paused: true });
      cards.forEach((c, i) => {
        tl.from(c, {
          x: () => deck.offsetWidth / 2 - (c.offsetLeft + c.offsetWidth / 2),
          y: () => (deck.offsetHeight / 2 - (c.offsetTop + c.offsetHeight / 2)) + 60,
          rotation: (i - (cards.length - 1) / 2) * 9,
          duration: 1.3, ease: 'expo.out', clearProps: 'transform',
        }, i * .05);
      });
      ScrollTrigger.create({ trigger: deck, start: 'top 80%', once: true, onEnter: () => tl.play() });
    });
    mm.add('(max-width: 767px)', () => {
      batchIn('[data-deck] .scard', { y: 70, opacity: 0, rotation: 2 });
    });
  }

  function initBand() {
    const tracks = $$('[data-band]');
    if (!tracks.length || RM) return;
    // dwa paski krzyżują się jak „X” i jadą w przeciwne strony; szybkie przewijanie je rozpędza
    // okres pętli = początek drugiej (zdublowanej) połowy elementów
    const period = (track) => {
      const k = track.children;
      return k.length > 1 ? k[k.length / 2].offsetLeft - k[0].offsetLeft : 0;
    };
    const paski = tracks.map((track) => ({ track, x: 0, half: 0, znak: track.dataset.bandDir === '1' ? -1 : 1 }));
    const mierz = () => paski.forEach((p) => { p.half = period(p.track); });
    mierz();
    window.addEventListener('resize', mierz);
    window.addEventListener('load', mierz);
    if (document.fonts) document.fonts.ready.then(mierz);
    let dir = -1, boost = 0, vis = false;
    ScrollTrigger.create({
      trigger: tracks[0].closest('.bands') || tracks[0], start: 'top bottom', end: 'bottom top',
      onToggle: (s) => { vis = s.isActive; },
      onUpdate: (s) => { dir = s.direction === 1 ? -1 : 1; boost = Math.min(10, Math.abs(s.getVelocity()) / 250); },
    });
    gsap.ticker.add((t, dtMs) => {
      if (!vis) return;
      const krok = dir * 1.3 * (dtMs / 16.67) * (1 + boost);
      boost *= .93;
      paski.forEach((p) => {
        if (!p.half) return;
        p.x += krok * p.znak;
        if (p.x <= -p.half) p.x += p.half;
        if (p.x > 0) p.x -= p.half;
        p.track.style.transform = `translate3d(${p.x.toFixed(1)}px, 0, 0)`;
      });
    });
  }

  function initOrbit() {
    const o = $('[data-orbit]');
    if (!o) return;
    const srcs = $$('.ring__item img').map((i) => i.getAttribute('src'));
    o.innerHTML = srcs.map((s) => `<img src="${esc(s)}" alt="" width="500" height="500" loading="lazy" decoding="async">`).join('');
    const imgs = $$('img', o), N = imgs.length;
    let W = 0, H = 0, a0 = 0, vis = false;
    const measure = () => { W = o.offsetWidth; H = o.offsetHeight; };
    measure();
    window.addEventListener('resize', measure);
    const draw = () => {
      imgs.forEach((img, i) => {
        const a = a0 + (i / N) * Math.PI * 2;
        const depth = (Math.sin(a) + 1) / 2;
        const x = Math.cos(a) * W * .43, y = Math.sin(a) * H * .33 + H * .04;
        const s = .5 + depth * .65;
        img.style.transform = `translate(-50%, -50%) translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${s.toFixed(3)})`;
        img.style.opacity = (.18 + depth * .7).toFixed(3);
        img.style.zIndex = String(Math.round(depth * 10));
      });
    };
    draw();
    if (RM) return;
    ScrollTrigger.create({ trigger: '.final', start: 'top bottom', end: 'bottom top', onToggle: (s) => { vis = s.isActive; } });
    gsap.ticker.add((t, dtMs) => { if (!vis) return; a0 += dtMs * .00011; draw(); });
    gsap.fromTo(o, { scale: .6, opacity: 0 }, { scale: 1, opacity: 1, duration: 1.6, ease: 'expo.out', scrollTrigger: { trigger: '.final', start: 'top 75%', once: true } });
  }

  function initFooter() {
    if (RM) return;
    const g = $('.foot__giant');
    if (g) {
      const chars = split(g);
      gsap.fromTo(chars, { yPercent: 100 }, { yPercent: 0, duration: 1, ease: 'expo.out', stagger: .035, scrollTrigger: { trigger: g, start: 'top 98%', once: true } });
    }
    batchIn('.foot__col, .foot__contact, .foot__brand', { y: 40, opacity: 0 });
  }

  /* ---------------------------------------------------------
     START
     --------------------------------------------------------- */
  // w podglądzie kliknięcie produktu czy kategorii nie zamyka nowej strony – sklep otwiera się obok
  function previewLinks() {
    if (!PREVIEW) return;
    $$('a[href^="http"]').forEach((a) => {
      if (!a.target) { a.target = '_blank'; a.rel = 'noopener'; }
    });
  }

  // błąd w jednej sekcji nie może wyłączyć całej strony
  function safe(fn) {
    try { fn(); } catch (err) { if (window.console) console.error('[agroserwis]', fn.name || 'init', err); }
  }

  function start() {
    html.classList.add('app');
    safe(renderContent);
    safe(previewLinks);
    safe(initTimer);
    safe(initAnchors);
    safe(initMenu);
    safe(initSearch);
    safe(initFaq);
    safe(initModal);
    safe(() => $$('[data-rail]').forEach(dragScroll));
    safe(initNews);

    if (!HAS_GSAP) {
      html.classList.add('loader-off');
      return;
    }
    gsap.registerPlugin(ScrollTrigger);
    // anim = układ sterowany skryptem (karuzela); motion = animacje przewijania i przypinanie
    html.classList.add('anim');
    if (!RM) html.classList.add('motion');

    if (!RM && window.Lenis) {
      safe(() => {
        lenis = new window.Lenis({ lerp: .1, smoothWheel: true, wheelMultiplier: 1 });
        lenis.on('scroll', ScrollTrigger.update);
        gsap.ticker.add((t) => lenis.raf(t * 1000));
        gsap.ticker.lagSmoothing(0);
      });
    }

    // żadna sekcja nie jest już przypinana – każda zajmuje tyle miejsca, ile treści
    safe(initRing);
    safe(initSlider);
    safe(initDeal);
    if (!RM) {
      safe(initSplits);
      safe(initReveals);
      safe(initBento);
      safe(initPodium);
      safe(initStack);
      safe(() => batchIn('[data-news-scroller] .pcard, [data-news-scroller] .news__end', { y: 90, rotation: 3, opacity: 0 }, { stagger: .07 }));
      safe(initAdvisor);
      safe(initDeck);
      safe(initFaqGiant);
    }
    safe(initWhy);
    safe(initFlow);
    safe(initVersus);
    safe(initBand);
    safe(initOrbit);
    safe(initFooter);
    safe(initTilt);
    safe(initMagnet);
    safe(initHeader);

    ScrollTrigger.refresh();
    window.addEventListener('load', () => ScrollTrigger.refresh());
    if (document.fonts) document.fonts.ready.then(() => ScrollTrigger.refresh());
    safe(() => runLoader(() => { safe(heroIntro); safe(doKotwicy); }));
  }

  // index.html#kategorie z podstrony: przypięte sekcje zmieniają wysokość strony, więc przewijamy po ich ułożeniu
  function doKotwicy() {
    const id = decodeURIComponent(location.hash || '');
    if (id.length < 2) return;
    let cel = null;
    try { cel = document.querySelector(id); } catch (err) { return; }
    if (!cel) return;
    ScrollTrigger.refresh();
    scrollToEl(cel, 0);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
