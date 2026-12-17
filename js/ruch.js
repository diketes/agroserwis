/* =========================================================
   Agroserwis Nysa – animacje wspólne dla strony głównej i podstron (v2)
   Przyciski, kreski nad tytułami, ciemne sekcje, napisy w tle, wielkie napisy.
   Tylko transform i opacity: treść jest widoczna od razu, nic nie czeka na przewinięcie,
   a przy „ogranicz ruch” w systemie zostają same zwykłe stany.
   ========================================================= */
(function () {
  'use strict';

  const html = document.documentElement;
  const RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FINE = window.matchMedia('(pointer: fine)').matches;
  const SVG = 'http://www.w3.org/2000/svg';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const gs = () => !!(window.gsap && window.ScrollTrigger);
  const safe = (fn) => {
    try { fn(); } catch (err) { if (window.console) console.error('[agroserwis/ruch]', fn.name || 'init', err); }
  };

  /* ---------------------------------------------------------
     1. Napis w przycisku przewija się w górę po najechaniu.
        Kopia, która wjeżdża od dołu, to cień tekstu – treść się nie dubluje.
     --------------------------------------------------------- */
  const ROLL = '.btn, .hdr__nav a, .pcard__cta';
  function roll(el) {
    if (el.querySelector(':scope > .roll')) return;
    const kids = Array.from(el.childNodes);
    // tylko proste przyciski (napis + ikony); łamane na kilka linii zostają bez zmian
    if (kids.some((n) => n.nodeType === 1 && n.namespaceURI !== SVG)) return;
    if (!el.matches('.hdr__nav a, .pcard__cta') && getComputedStyle(el).whiteSpace !== 'nowrap') return;
    kids.forEach((n) => {
      if (n.nodeType !== 3 || !n.nodeValue.trim()) return;
      const box = document.createElement('span');
      box.className = 'roll';
      const t = document.createElement('span');
      t.textContent = n.nodeValue.trim();
      box.appendChild(t);
      n.replaceWith(box);
    });
  }
  function rollIn(root) {
    if (!root || root.nodeType !== 1) return;
    if (root.matches(ROLL)) roll(root);
    $$(ROLL, root).forEach(roll);
  }

  /* ---------------------------------------------------------
     2. Fala po kliknięciu przycisku – od miejsca, w które trafił palec albo kursor
     --------------------------------------------------------- */
  const RIPPLE = '.btn, .pcard__cta, .news__arrow, .deal__flip, .hero__arrows button, .slider__arrows button, .flow__nav button, .pp__arrows button, .pl-sort button';
  function initRipple() {
    if (RM) return;
    document.addEventListener('pointerdown', (e) => {
      if (e.button > 0 || !e.target.closest) return;
      const el = e.target.closest(RIPPLE);
      if (!el || el.disabled) return;
      if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
      if (!el.classList.contains('btn')) el.style.isolation = 'isolate';
      const r = el.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      const d = 2 * Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y));
      let box = el.querySelector(':scope > .ripple-box');
      if (!box) {
        box = document.createElement('span');
        box.className = 'ripple-box';
        box.setAttribute('aria-hidden', 'true');
        el.appendChild(box);
      }
      const k = document.createElement('i');
      k.className = 'ripple';
      k.style.cssText = `left:${(x - d / 2).toFixed(1)}px;top:${(y - d / 2).toFixed(1)}px;width:${d.toFixed(1)}px;height:${d.toFixed(1)}px`;
      box.appendChild(k);
      const usun = () => k.remove();
      k.addEventListener('animationend', usun);
      setTimeout(usun, 1500);
    }, { passive: true });
  }

  /* ---------------------------------------------------------
     3. Kreska przed nadtytułem sekcji rysuje się, gdy nadtytuł pojawi się na ekranie
     --------------------------------------------------------- */
  let io = null;
  function kreski(root) {
    if (!io || !root || root.nodeType !== 1) return;
    const lista = $$('.eyebrow', root);
    if (root.matches('.eyebrow')) lista.push(root);
    lista.forEach((el) => {
      if (el._kreska) return;
      el._kreska = true;
      io.observe(el);
    });
  }
  function initKreski() {
    if (RM || !('IntersectionObserver' in window)) return;
    io = new IntersectionObserver((wpisy) => wpisy.forEach((w) => {
      if (!w.isIntersecting) return;
      w.target.classList.add('is-drawn');
      io.unobserve(w.target);
    }), { rootMargin: '0px 0px -6% 0px' });
    html.classList.add('ruch');
    kreski(document.body);
  }

  /* ---------------------------------------------------------
     4. Ciemne i kolorowe sekcje: wjeżdżają jako zaokrąglona karta węższa od ekranu
        i rozszerzają się do pełnej szerokości (warstwa tła, sama treść stoi w miejscu)
     --------------------------------------------------------- */
  function rosnij(sec) {
    if (sec._rosnie || sec.hidden || RM || !gs()) return;
    sec._rosnie = true;
    let w = $(':scope > .deal__bg', sec);
    if (!w) {
      const cs = getComputedStyle(sec);
      w = document.createElement('div');
      w.className = 'grow';
      w.setAttribute('aria-hidden', 'true');
      w.style.backgroundColor = cs.backgroundColor;
      w.style.backgroundImage = cs.backgroundImage;
      sec.prepend(w);
    }
    sec.classList.add('has-grow');
    // warstwa wystaje po bokach o promień narożnika – przy pełnej szerokości narożniki są poza ekranem
    const s0 = () => {
      const W = sec.clientWidth || window.innerWidth;
      const pelna = Math.max(w.offsetWidth, W);
      return (W * (W < 700 ? .94 : .92)) / pelna;
    };
    const tryb = sec.dataset.grow || '';
    const st = (o) => Object.assign({ trigger: sec, scrub: true, invalidateOnRefresh: true }, o);
    if (tryb !== 'out') {
      gsap.fromTo(w, { scaleX: s0 }, { scaleX: 1, ease: 'none', scrollTrigger: st({ start: 'top bottom', end: 'top 35%' }) });
    }
    if (tryb !== 'in') {
      gsap.fromTo(w, { scaleX: 1 }, { scaleX: s0, ease: 'none', immediateRender: false, scrollTrigger: st({ start: 'bottom 65%', end: 'bottom top' }) });
    }
  }

  /* ---------------------------------------------------------
     5. Wielki napis konturem w tle jasnych sekcji – przesuwa się w bok przy przewijaniu
     --------------------------------------------------------- */
  function napis(sec) {
    if (sec._napis || RM || !gs()) return;
    sec._napis = true;
    const w = document.createElement('div');
    w.className = 'napis-tla';
    w.setAttribute('aria-hidden', 'true');
    const s = document.createElement('span');
    s.textContent = sec.dataset.napisTla;
    w.appendChild(s);
    sec.prepend(w);
    sec.classList.add('has-napis');
    gsap.fromTo(s, { xPercent: 4 }, { xPercent: -26, ease: 'none', scrollTrigger: { trigger: sec, start: 'top bottom', end: 'bottom top', scrub: true } });
  }

  /* ---------------------------------------------------------
     6. Wielkie napisy (stopka, FAQ): litery pod kursorem podskakują falą i błyskają na zielono
     --------------------------------------------------------- */
  const FALA = [14, 8, 3];
  function fala(el) {
    if (!el || el._fala || !FINE || RM || !gs()) return;
    el._fala = true;
    let ost = null;
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || !e.target.closest) return;
      const c = e.target.closest('.split-c');
      if (!c || c === ost) return;
      ost = c;
      const znaki = $$('.split-c', el);
      const i = znaki.indexOf(c);
      for (let k = -2; k <= 2; k++) {
        const t = znaki[i + k];
        if (!t) continue;
        gsap.to(t, {
          yPercent: -FALA[Math.abs(k)], duration: .26, ease: 'power2.out', overwrite: 'auto',
          onComplete: () => gsap.to(t, { yPercent: 0, duration: 1.1, ease: 'elastic.out(1, .35)' }),
        });
      }
      c.classList.add('is-lit');
      clearTimeout(c._lit);
      c._lit = setTimeout(() => c.classList.remove('is-lit'), 600);
    });
    el.addEventListener('pointerleave', () => { ost = null; });
  }

  /* ---------------------------------------------------------
     7. Hero: światło i napis w tle lekko podążają za myszą (głębia, tylko komputer)
     --------------------------------------------------------- */
  function heroGlebia() {
    const hero = $('.hero');
    if (!hero || !FINE || RM || !gs()) return;
    const ghost = $('.hero__ghost', hero), lamp = $('.hero__lamp', hero);
    if (!ghost || !lamp) return;
    // przesunięcia z CSS (-50%) przejmuje GSAP, żeby składały się z ruchem myszy
    gsap.set(ghost, { y: 0, yPercent: -50 });
    gsap.set(lamp, { x: 0, xPercent: -50 });
    const q = (el, p) => gsap.quickTo(el, p, { duration: 1.4, ease: 'power3' });
    const gx = q(ghost, 'x'), gy = q(ghost, 'y'), lx = q(lamp, 'x'), ly = q(lamp, 'y');
    hero.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const px = e.clientX / window.innerWidth - .5, py = e.clientY / window.innerHeight - .5;
      gx(-px * 56); gy(-py * 26); lx(px * 110); ly(py * 46);
    }, { passive: true });
    hero.addEventListener('pointerleave', () => { gx(0); gy(0); lx(0); ly(0); });
  }

  /* ---------------------------------------------------------
     8. „Galaretka”: galerie lekko się wyginają przy szybkim przewijaniu i wracają sprężyście
        (tylko szersze ekrany – na telefonie przewijanie palcem zostaje spokojne)
     --------------------------------------------------------- */
  const GALERIE = '[data-bento], [data-podium], [data-best-rest], [data-stack], [data-news-scroller], [data-deck], [data-related-list]';
  function galaretka() {
    if (RM || !gs() || !window.matchMedia('(min-width: 768px)').matches) return;
    const els = $$(GALERIE);
    if (!els.length) return;
    let cel = 0, teraz = 0;
    ScrollTrigger.create({
      start: 0, end: 'max',
      onUpdate: (s) => { cel = Math.max(-3.2, Math.min(3.2, s.getVelocity() / -420)); },
    });
    gsap.ticker.add(() => {
      cel *= .9;
      const nowy = teraz + (cel - teraz) * .16;
      if (Math.abs(nowy) < .01 && Math.abs(cel) < .01) {
        if (teraz !== 0) { teraz = 0; gsap.set(els, { skewY: 0, force3D: false }); }
        return;
      }
      teraz = nowy;
      gsap.set(els, { skewY: teraz, force3D: true });
    });
  }

  /* ---------------------------------------------------------
     9. Menu w nagłówku: podświetlenie przepływa między pozycjami za myszą (tylko komputer)
     --------------------------------------------------------- */
  function navPigulka() {
    const nav = $('.hdr__nav');
    if (!nav || !FINE || RM || !gs()) return;
    const p = document.createElement('span');
    p.className = 'hdr__pill';
    p.setAttribute('aria-hidden', 'true');
    nav.prepend(p);
    nav.classList.add('has-pill');
    let widac = false;
    nav.addEventListener('pointerover', (e) => {
      const a = e.target.closest && e.target.closest('a');
      if (!a || !nav.contains(a)) return;
      const r = a.getBoundingClientRect(), n = nav.getBoundingClientRect();
      const cel = { x: r.left - n.left, y: r.top - n.top, width: r.width, height: r.height };
      if (!widac) { gsap.set(p, cel); widac = true; }
      gsap.to(p, Object.assign({ opacity: 1, duration: .5, ease: 'expo.out', overwrite: 'auto' }, cel));
    });
    nav.addEventListener('pointerleave', () => {
      widac = false;
      gsap.to(p, { opacity: 0, duration: .3, overwrite: 'auto' });
    });
  }

  /* ---------------------------------------------------------
     Elementy dodawane później (karty z API, pokazane sekcje)
     --------------------------------------------------------- */
  function obserwuj() {
    if (!window.MutationObserver) return;
    new MutationObserver((zmiany) => {
      zmiany.forEach((m) => {
        const t = m.target;
        if (m.type === 'attributes') {
          if (t.nodeType === 1 && !t.hidden && t.matches('[data-grow]')) safe(() => rosnij(t));
          return;
        }
        // podmieniony napis w przycisku (np. „Cała kategoria (24)”)
        if (t.nodeType === 1 && t.matches(ROLL)) roll(t);
        m.addedNodes.forEach((n) => {
          if (n.nodeType !== 1 || n.classList.contains('ripple') || n.classList.contains('ripple-box')) return;
          rollIn(n);
          kreski(n);
        });
      });
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  }

  function start() {
    safe(() => rollIn(document.body));
    safe(initRipple);
    safe(initKreski);
    safe(obserwuj);
    if (RM || !gs()) return;
    gsap.registerPlugin(ScrollTrigger);
    safe(() => $$('[data-grow]').forEach(rosnij));
    safe(() => $$('[data-napis-tla]').forEach(napis));
    safe(() => $$('.foot__giant, .faq__giant').forEach(fala));
    safe(heroGlebia);
    safe(galaretka);
    safe(navPigulka);
    ScrollTrigger.refresh();
  }

  // po skryptach strony (app.js albo podstrona.js) – one dzielą napisy na litery i włączają przewijanie
  let ruszyl = false;
  const go = () => { if (ruszyl) return; ruszyl = true; start(); };
  if (document.readyState === 'complete') go();
  else {
    document.addEventListener('DOMContentLoaded', go);
    window.addEventListener('load', go);
  }
})();
