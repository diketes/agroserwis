/* =========================================================
   Agroserwis Nysa – wspólny silnik podstron (produkt.html, lista.html).
   Te same efekty co na stronie głównej: ekran ładowania z kurtyną, płynne przewijanie (Lenis),
   napisy wjeżdżające literami, magnetyczne przyciski, kafelki 3D, menu i wyszukiwarka.
   Udostępnia window.ASN dla skryptów stron (js/produkt.js, js/lista.js).
   Dane produktów: serwer podglądu (/api/…), który czyta je ze sklepu – patrz narzedzia/sklep.py.
   ========================================================= */
(function () {
  'use strict';

  const html = document.documentElement;
  const RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FINE = window.matchMedia('(pointer: fine)').matches;
  const HAS_GSAP = !!(window.gsap && window.ScrollTrigger);
  const SKLEP = 'https://agroserwisnysa.pl';
  // podgląd (ten komputer albo domowa sieć) – strony sklepu otwierają się w nowej karcie
  const PREVIEW = !/(^|\.)agroserwisnysa\.pl$/.test(location.hostname); // podgląd (komputer, Wi-Fi, serwer demo) – wszędzie poza domeną sklepu
  const WEWN = html.classList.contains('z-wewnatrz');

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const pad2 = (n) => String(n).padStart(2, '0');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const parsePrice = (s) => (s ? parseFloat(String(s).replace(/[^\d,]/g, '').replace(',', '.')) || 0 : 0);
  const fmtPrice = (v) => {
    const parts = v.toFixed(2).split('.');
    return parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ',' + parts[1] + ' zł';
  };
  const zdj = (id, rozmiar) => (id ? `${SKLEP}/environment/cache/images/productGfx_${id}_${rozmiar || '500_500'}.webp` : '');
  // 1 produkt, 2 produkty, 5 produktów
  const odmiana = (n, jeden, kilka, wiele) => {
    n = Math.abs(n);
    if (n === 1) return jeden;
    const d = n % 10, s = n % 100;
    return d >= 2 && d <= 4 && (s < 12 || s > 14) ? kilka : wiele;
  };

  // działy i kategorie jak w menu sklepu (do szybkich przejść na liście)
  const DRZEWO = [
    { id: 340, nazwa: 'Dom i ogród', dzieci: [[126, 'Kosiarki'], [183, 'Kosiarki spalinowe'], [174, 'Kosiarki akumulatorowe'], [127, 'Traktorki ogrodowe'], [107, 'Glebogryzarki'], [108, 'Rozdrabniacze do gałęzi'], [257, 'Dmuchawy i odkurzacze do liści'], [259, 'Wiertnice glebowe'], [198, 'Grille ogrodowe']] },
    { id: 202, nazwa: 'AGD', dzieci: [[207, 'Roboty planetarne'], [211, 'Frytkownice Air Fryer'], [158, 'Odkurzacze'], [179, 'Odkurzacze piorące'], [244, 'Klimatyzatory'], [219, 'Grzejniki'], [203, 'AGD do kuchni']] },
    { id: 341, nazwa: 'Budowa i warsztat', dzieci: [[348, 'Agregaty'], [223, 'Nagrzewnice'], [225, 'Nagrzewnice elektryczne'], [226, 'Nagrzewnice olejowe'], [261, 'Nagrzewnice gazowe'], [157, 'Piły łańcuchowe'], [252, 'Piły łańcuchowe VENOM'], [159, 'Kosy spalinowe'], [249, 'Kosy spalinowe VENOM'], [166, 'Myjki ciśnieniowe'], [259, 'Wiertnice glebowe']] },
    { id: 262, nazwa: 'Części i akcesoria', dzieci: [[263, 'Części do kosiarek'], [264, 'Części do glebogryzarek'], [265, 'Części do kos i podkaszarek'], [266, 'Części do pilarek'], [268, 'Części do myjek'], [269, 'Części do dmuchaw'], [270, 'Części do wiertnic'], [271, 'Części do odkurzaczy'], [272, 'Części do AGD'], [267, 'Oleje']] },
  ];

  let lenis = null;
  let hdrTheme = 'light';
  let overlayOpen = false;
  let menuOpen = false;

  /* ---------------------------------------------------------
     Dane
     --------------------------------------------------------- */
  function api(sciezka) {
    // js/api.js: na serwerze podglądu – zapytanie /api, w kopii statycznej (GitHub Pages) – gotowe pliki JSON
    if (window.AgroAPI) return window.AgroAPI.get(sciezka);
    if (location.protocol === 'file:') {
      return Promise.reject(new Error('Strona otwarta z pliku – uruchom podgląd przez uruchom.bat, wtedy produkty wczytają się ze sklepu.'));
    }
    return fetch(sciezka, { headers: { Accept: 'application/json' } }).then(
      (r) => r.json().catch(() => ({})).then((d) => {
        if (!r.ok) throw new Error(d.blad || `Serwer podglądu odpowiedział błędem ${r.status}.`);
        return d;
      }),
      () => { throw new Error('Brak połączenia z serwerem podglądu – sprawdź, czy działa uruchom.bat.'); }
    );
  }

  // kafelek produktu – ten sam wygląd co na stronie głównej, ale prowadzi do naszej karty produktu
  function card(p, opt) {
    opt = opt || {};
    const out = !p.dostepny;
    const disc = p.rabat > 0 && p.cenaRegularna;
    const href = 'produkt.html?id=' + encodeURIComponent(p.id);
    const src = p.zdjecie ? zdj(p.zdjecie) : '';
    const img = src ? `<img src="${esc(src)}" alt="" width="500" height="500" loading="lazy" decoding="async" draggable="false">` : '';
    const left = out ? '<span class="badge badge--out">Niedostępny</span>' : (disc ? `<span class="badge">-${p.rabat}%</span>` : '');
    const right = opt.rank ? `<span class="badge badge--rank">TOP ${opt.rank}</span>` : (opt.nowosc ? '<span class="badge badge--new">Nowość</span>' : '');
    const price = p.cena ? `<div class="pcard__price"><span class="pcard__now"><span class="sr-only">${disc ? 'Cena promocyjna: ' : 'Cena: '}</span>${esc(p.cena)}</span>${disc ? `<span class="pcard__old"><span class="sr-only">Cena regularna: </span>${esc(p.cenaRegularna)}</span>` : ''}</div>` : '';
    const low = disc && p.najnizsza ? `<p class="pcard__lowest">Najniższa cena z 30 dni przed obniżką: ${esc(p.najnizsza)}</p>` : '';
    return `<article class="pcard${out ? ' is-out' : ''}" data-cursor="Zobacz">
      <a class="pcard__media" href="${href}" tabindex="-1" aria-hidden="true">${img}${left}${right}</a>
      <div class="pcard__body">
        <span class="pcard__brand">${esc(p.marka)}${p.kategoria ? ' · ' + esc(p.kategoria) : ''}</span>
        <h3 class="pcard__name"><a href="${href}">${esc(p.nazwa)}</a></h3>
        ${price}${low}
        <a class="pcard__cta" href="${href}" aria-label="Zobacz produkt: ${esc(p.nazwa)}">Zobacz produkt<svg><use href="#i-arrow"/></svg></a>
      </div>
    </article>`;
  }

  /* ---------------------------------------------------------
     Ekran ładowania i wejście strony
     --------------------------------------------------------- */
  let oczekujace = 0;
  const poWejsciu = [];
  let weszla = false;
  let gotowa;
  const started = new Promise((r) => { gotowa = r; });

  // ekran ładowania czeka, aż strona wczyta swoje dane
  function wait(p) {
    oczekujace++;
    Promise.resolve(p).catch(() => {}).then(() => { oczekujace--; });
    return p;
  }
  // animacja wejścia: po zdjęciu kurtyny (albo od razu po przejściu z innej strony)
  function intro(fn) {
    if (weszla) { safe(fn); return; }
    poWejsciu.push(fn);
  }
  function wejdz() {
    if (weszla) return;
    weszla = true;
    poWejsciu.splice(0).forEach(safe);
  }
  function czekajNaDane(done) {
    const t0 = performance.now();
    const tick = () => {
      if (oczekujace <= 0 || performance.now() - t0 > 9000) { done(); return; }
      requestAnimationFrame(tick);
    };
    tick();
  }

  function runLoader(done) {
    const loader = $('[data-loader]');
    if (!loader || RM || WEWN || !HAS_GSAP) {
      if (loader) loader.classList.add('is-done');
      czekajNaDane(done);
      return;
    }
    let seen = false;
    try { seen = sessionStorage.getItem('asn-intro') === '1'; } catch (err) { /* nic */ }
    const num = $('[data-loader-num]'), bar = $('[data-loader-bar]');
    const minTime = seen ? .5 : 1.2;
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
        .add(() => {
          const hdr = $('[data-hdr]');
          hdr.style.transition = 'none';
          gsap.from(hdr, { y: -40, opacity: 0, duration: .9, ease: 'expo.out', clearProps: 'transform,opacity,transition' });
          done();
        }, '-=.62');
    };
    const tick = () => {
      const el = (performance.now() - t0) / 1000;
      const ready = oczekujace <= 0;
      const goal = Math.min(ready ? 1 : .9, el / minTime);
      p += (goal - p) * .14;
      if (ready && goal >= 1 && p > .992) p = 1;
      num.textContent = String(Math.round(p * 100));
      bar.style.transform = `scaleX(${p.toFixed(3)})`;
      if (p >= 1 || el > 9) { finish(); return; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /* ---------------------------------------------------------
     Przewijanie, menu, wyszukiwarka, film
     --------------------------------------------------------- */
  function scrollToEl(target, offset) {
    if (lenis) lenis.scrollTo(target, { offset: offset || 0, duration: 1.4, easing: (t) => 1 - Math.pow(1 - t, 4) });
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
      scrollToEl(t, -90);
    });
    const top = $('[data-to-top]');
    if (top) top.addEventListener('click', () => scrollToEl(0));
  }

  // strony sklepu (koszyk, regulamin, „Kup w sklepie”) w podglądzie otwierają się obok
  function initZewnetrzne() {
    document.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const a = e.target.closest('a[href^="http"]');
      if (!a || a.target || !PREVIEW) return;
      let u;
      try { u = new URL(a.href); } catch (err) { return; }
      if (u.origin === location.origin) return;
      e.preventDefault();
      window.open(a.href, '_blank', 'noopener');
    });
  }

  function applyTheme(t) {
    const hdr = $('[data-hdr]');
    hdr.classList.toggle('is-dark', t === 'dark');
    hdr.classList.toggle('is-orange', t === 'orange');
  }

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
  function closeMenu(instant) {
    if (!menuOpen) return;
    const menu = $('[data-menu]'), btn = $('[data-menu-btn]');
    menuOpen = false; overlayOpen = false;
    btn.setAttribute('aria-expanded', 'false');
    applyTheme(hdrTheme);
    if (lenis) lenis.start();
    if (HAS_GSAP && !RM && instant !== true) {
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
  }

  let closeSearch = () => {};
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
    closeSearch = () => { if (box.hidden) return; box.hidden = true; overlayOpen = false; if (lenis) lenis.start(); };
    $$('[data-search-open]').forEach((b) => b.addEventListener('click', open));
    $('[data-search-close]').addEventListener('click', closeSearch);
    box.addEventListener('click', (e) => { if (e.target === box) closeSearch(); });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const q = input.value.trim();
      if (q) location.href = 'lista.html?q=' + encodeURIComponent(q);
    });
    document.addEventListener('keydown', (e) => {
      const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
      if ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        if (box.hidden) open();
      } else if (e.key === 'Escape') {
        closeSearch();
        if (menuOpen) closeMenu();
        const m = $('[data-modal]');
        if (m && !m.hidden) closeModal();
      }
    });
  }

  let lastFocus = null;
  function openModal(id, poziomy) {
    const m = $('[data-modal]');
    const adres = poziomy ? `https://www.youtube.com/watch?v=${encodeURIComponent(id)}` : `https://www.youtube.com/shorts/${encodeURIComponent(id)}`;
    if (!m || location.protocol === 'file:') { window.open(adres, '_blank', 'noopener'); return; }
    m.classList.toggle('modal--wide', !!poziomy);
    $('[data-modal-frame]').innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1&rel=0&playsinline=1" title="Film o produkcie" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
    $('[data-modal-alt]').href = adres;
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
    if (!m || m.hidden) return;
    m.hidden = true; overlayOpen = false;
    $('[data-modal-frame]').innerHTML = '';
    if (lenis) lenis.start();
    if (lastFocus) lastFocus.focus({ preventScroll: true });
  }
  function initModal() {
    $$('[data-modal-close]').forEach((b) => b.addEventListener('click', closeModal));
  }

  /* ---------------------------------------------------------
     Animacje pomocnicze (jak na stronie głównej)
     --------------------------------------------------------- */
  function split(el) {
    if (el._chars) return el._chars;
    const text = el.textContent.replace(/[ \t\r\n]+/g, ' ').trim();
    el.setAttribute('aria-label', text.replace(/ /g, ' '));
    el.innerHTML = text.split(' ').map((w) =>
      `<span class="split-w" aria-hidden="true">${Array.from(w).map((c) => `<span class="split-c">${c === ' ' ? '&nbsp;' : esc(c)}</span>`).join('')}</span>`
    ).join(' ');
    el._chars = $$('.split-c', el);
    return el._chars;
  }
  function splitIn(el, delay) {
    if (!el || !HAS_GSAP || RM) return window.gsap ? gsap.timeline() : null;
    const chars = split(el);
    // długie nazwy produktów: krótsze opóźnienie między literami
    const each = clamp(.9 / Math.max(chars.length, 1), .006, .022);
    // litery „przewracają się” do przodu w 3D (perspektywa na .split-w w CSS)
    return gsap.fromTo(chars, { yPercent: 100, rotationX: -88, opacity: 0, transformOrigin: '50% 0%' }, {
      yPercent: 0, rotationX: 0, opacity: 1, duration: 1.1, ease: 'expo.out', stagger: { each }, delay: delay || 0,
    });
  }
  function initSplits(root) {
    if (!HAS_GSAP || RM) return;
    $$('[data-split]', root).forEach((el) => {
      if (el._splitInit || el.closest('[hidden]')) return;
      el._splitInit = true;
      const chars = split(el);
      gsap.set(chars, { yPercent: 100, rotationX: -88, opacity: 0, transformOrigin: '50% 0%' });
      ScrollTrigger.create({
        trigger: el, start: 'top 88%', once: true,
        onEnter: () => gsap.to(chars, { yPercent: 0, rotationX: 0, opacity: 1, duration: 1.1, ease: 'expo.out', stagger: { each: .02 } }),
      });
    });
  }
  // Przejście CSS na transform (hover) gryzie się z animacją GSAP „from”, która startuje z opóźnieniem:
  // element zostaje w stanie początkowym (np. przesunięty i pomniejszony). Na czas animacji wejścia
  // wyłączamy przejścia jej celów i przywracamy je, gdy oś czasu się skończy. Wołać zaraz po zbudowaniu osi.
  function bezPrzejsc(tl) {
    if (!tl || !tl.getChildren) return tl;
    const els = new Set();
    tl.getChildren(true, true, false).forEach((t) => t.targets().forEach((el) => { if (el && el.style) els.add(el); }));
    els.forEach((el) => { el.style.transition = 'none'; });
    tl.eventCallback('onComplete', () => els.forEach((el) => { el.style.transition = ''; }));
    return tl;
  }

  // wejście elementów przy przewijaniu (porcjami, z opóźnieniem między elementami)
  function revealIn(els, from, extra) {
    els = typeof els === 'string' ? $$(els) : Array.from(els || []);
    if (!els.length || !HAS_GSAP || RM) return;
    els.forEach((el) => { el.style.transition = 'none'; });
    gsap.set(els, from);
    ScrollTrigger.batch(els, {
      start: 'top 94%', once: true,
      onEnter: (batch) => gsap.to(batch, Object.assign({
        x: 0, y: 0, rotation: 0, rotationX: 0, rotationY: 0, scale: 1, opacity: 1,
        duration: 1.1, ease: 'expo.out', stagger: .07, clearProps: 'transform,opacity,transition',
      }, extra || {})),
    });
  }
  function initTilt(root) {
    if (!FINE || RM || !HAS_GSAP) return;
    $$('[data-tilt]', root).forEach((el) => {
      if (el._tilt) return;
      el._tilt = true;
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
  function initMagnet(root) {
    if (!FINE || RM || !HAS_GSAP) return;
    $$('[data-magnet]', root).forEach((el) => {
      if (el._mag) return;
      el._mag = true;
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
  // nowo wstawione elementy: magnes, 3D, napisy, przewijane paski
  function enhance(root) {
    initTilt(root);
    initMagnet(root);
    initSplits(root);
    $$('[data-rail]', root).forEach(dragScroll);
  }

  function dragScroll(el) {
    if (el._drag) return;
    el._drag = true;
    let down = false, moved = false, sx = 0, sl = 0;
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      down = true; moved = false; sx = e.clientX; sl = el.scrollLeft;
    });
    window.addEventListener('pointermove', (e) => {
      if (!down) return;
      const dx = e.clientX - sx;
      if (!moved && Math.abs(dx) > 6) { moved = true; el.classList.add('is-drag'); }
      if (moved) el.scrollLeft = sl - dx;
    });
    window.addEventListener('pointerup', () => {
      if (!down) return;
      down = false;
      setTimeout(() => el.classList.remove('is-drag'), 0);
    });
    el.addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
  }


  function initHeader() {
    const hdr = $('[data-hdr]'), bar = $('[data-progress]');
    const pokazany = (v) => document.body.classList.toggle('hdr-widoczny', v);
    pokazany(true);
    ScrollTrigger.create({
      start: 0, end: 'max',
      onUpdate: (self) => {
        const y = self.scroll();
        document.body.classList.toggle('is-scrolled', y > 40);
        document.body.classList.toggle('is-past-hero', y > window.innerHeight * .75);
        if (!overlayOpen) {
          if (y > 320 && self.direction === 1) { hdr.classList.add('is-hidden'); pokazany(false); }
          else if (self.direction === -1 || y <= 320) { hdr.classList.remove('is-hidden'); pokazany(true); }
        }
        if (bar) bar.style.transform = `scaleX(${self.progress.toFixed(4)})`;
      },
    });
    themes();
  }
  // motyw nagłówka (jasny / ciemny) według sekcji pod nim – także dla sekcji pokazanych później
  function themes() {
    if (!HAS_GSAP) return;
    $$('main [data-theme], footer[data-theme]').forEach((sec) => {
      if (sec._theme || sec.hidden) return;
      sec._theme = true;
      ScrollTrigger.create({
        trigger: sec, start: 'top 52px', end: 'bottom 52px',
        onToggle: (self) => {
          if (!self.isActive) return;
          hdrTheme = sec.dataset.theme;
          if (!menuOpen) applyTheme(hdrTheme);
        },
      });
    });
  }

  function initFooter() {
    const upd = $('[data-updated]');
    // kopia statyczna (GitHub Pages) ma dane z ostatniego eksportu – podajemy jego czas, a nie „na żywo”
    const stan = window.AgroAPI && window.AgroAPI.statyczne ? window.AgroAPI.stan : '';
    if (upd) {
      upd.textContent = window.AgroAPI && window.AgroAPI.statyczne
        ? 'Ceny i dostępność ze sklepu agroserwisnysa.pl' + (stan ? ' – stan na ' + stan : '')
        : 'Ceny i dostępność na żywo ze sklepu agroserwisnysa.pl';
    }
    if (RM || !HAS_GSAP) return;
    const g = $('.foot__giant');
    if (g) {
      const chars = split(g);
      // litery wjeżdżają raz, w sekundę – jak na stronie głównej, bez przewijania po kawałku
      gsap.fromTo(chars, { yPercent: 100 }, { yPercent: 0, duration: 1, ease: 'expo.out', stagger: .035, scrollTrigger: { trigger: g, start: 'top 98%', once: true } });
    }
    revealIn('.foot__col, .foot__contact, .foot__brand', { y: 40, opacity: 0 });
  }

  // zmiana wysokości strony (wczytane zdjęcia, rozwinięty opis) – przelicz pozycje animacji
  let odswiezCzas = null;
  function refresh() {
    if (!HAS_GSAP) return;
    clearTimeout(odswiezCzas);
    odswiezCzas = setTimeout(() => ScrollTrigger.refresh(), 120);
  }

  function safe(fn) {
    try { fn(); } catch (err) { if (window.console) console.error('[agroserwis]', fn.name || 'init', err); }
  }

  function start() {
    html.classList.add('app');
    safe(initAnchors);
    safe(initZewnetrzne);
    safe(initMenu);
    safe(initSearch);
    safe(initModal);

    if (!HAS_GSAP) {
      html.classList.add('loader-off');
      gotowa();
      czekajNaDane(wejdz);
      return;
    }
    gsap.registerPlugin(ScrollTrigger);
    // część elementów (oceny, odznaki) bywa tylko przy niektórych produktach
    gsap.config({ nullTargetWarn: false });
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

    safe(() => enhance(document));
    safe(initFooter);
    safe(initHeader);

    document.addEventListener('load', (e) => { if (e.target && e.target.tagName === 'IMG') refresh(); }, true);
    window.addEventListener('load', () => ScrollTrigger.refresh());
    if (document.fonts) document.fonts.ready.then(() => ScrollTrigger.refresh());

    gotowa();
    safe(() => runLoader(wejdz));
  }

  // powrót przyciskiem „Wstecz” – zamknij to, co zostało otwarte
  window.addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    closeSearch();
    closeMenu(true);
    closeModal();
  });

  window.ASN = {
    $, $$, esc, clamp, pad2, parsePrice, fmtPrice, odmiana, zdj, api, card,
    RM, FINE, HAS_GSAP, SKLEP, DRZEWO, WEWN,
    wait, intro, started, split, splitIn, revealIn, bezPrzejsc, enhance, refresh, themes,
    scrollTo: scrollToEl, openModal,
    get lenis() { return lenis; },
  };

  if (document.readyState === 'complete') start();
  else document.addEventListener('DOMContentLoaded', start);
})();
