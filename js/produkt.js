/* =========================================================
   Agroserwis Nysa – karta produktu (produkt.html?id=…).
   Dane: /api/produkt/<id> (serwer podglądu czyta je ze sklepu – ceny, zdjęcia, opis, parametry).
   ========================================================= */
(function () {
  'use strict';

  const A = window.ASN;
  if (!A) return;
  const { $, $$, esc, fmtPrice, parsePrice, pad2, zdj, RM, HAS_GSAP } = A;
  const html = document.documentElement;
  const id = (new URLSearchParams(location.search).get('id') || '').replace(/\D/g, '');
  const stan = { p: null, i: 0, zdjecia: [], lb: 0 };
  const ANIM = HAS_GSAP && !RM;
  const ATUTY = [
    ['i-truck', 'Szybka wysyłka', 'Realizacja nawet w 24h'],
    ['i-shield', 'Bezpieczny zakup', 'Gwarancja producenta'],
    ['i-chat', 'Fachowe wsparcie', 'Pomoc przed i po zakupie'],
  ];

  const wielka = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  const koniecPrzejscia = () => (window.__asnVT && window.__asnVT.finished ? window.__asnVT.finished.catch(() => {}) : Promise.resolve());
  // zdjęcie przyleciało z kafelka (płynne przejście) – scena nie potrzebuje własnego wejścia
  const przylot = () => !!(window.__asnVT && $('[data-stage-img]') && $('[data-stage-img]').style.viewTransitionName !== 'none');

  /* ---------------------------------------------------------
     Wczytanie
     --------------------------------------------------------- */
  function laduj() {
    if (!id) return Promise.reject(new Error('Nie wybrano produktu – wróć do listy i kliknij wybrany produkt.'));
    return A.api('/api/produkt/' + id);
  }

  A.wait(laduj().then(
    (p) => A.started.then(() => {
      try { return pokaz(p); } catch (err) { console.error('[agroserwis] produkt', err); blad(new Error('Nie udało się wyświetlić produktu.')); return null; }
    }),
    (err) => A.started.then(() => blad(err))
  ));

  function pokaz(p) {
    stan.p = p;
    document.title = `${p.nazwa} – Agroserwis Nysa`;
    okruszki(p);
    $('[data-pp-ghost]').textContent = p.marka || (p.kategoria || '').split(' ')[0] || 'Agroserwis';
    galeria(p);
    informacje(p);
    parametry(p);
    opis(p);
    pasek(p);
    A.enhance(document);
    A.themes();
    A.refresh();
    A.intro(wejscie);
    A.intro(() => { efektyPrzewijania(); powiazane(p); dociagnij(1); });
    return gotoweZdjecie();
  }

  function okruszki(p) {
    const s = p.sciezka || [];
    const czesci = ['<a href="index.html">Strona główna</a>']
      .concat(s.map((k) => `<a href="lista.html?kat=${encodeURIComponent(k.id)}">${esc(k.nazwa)}</a>`))
      .concat([`<span aria-current="page">${esc(p.nazwa)}</span>`]);
    $('[data-crumbs]').innerHTML = czesci.join('<span class="sep" aria-hidden="true">/</span>');
  }

  function gotoweZdjecie() {
    const img = $('[data-stage-img]');
    if (!img || !img.getAttribute('src') || (img.complete && img.naturalWidth)) return Promise.resolve();
    return new Promise((r) => {
      img.addEventListener('load', r, { once: true });
      img.addEventListener('error', r, { once: true });
      setTimeout(r, 1500);
    });
  }

  /* ---------------------------------------------------------
     Galeria: przesuwanie, miniatury, klawiatura, powiększenie
     --------------------------------------------------------- */
  function galeria(p) {
    const lista = p.zdjecia && p.zdjecia.length ? p.zdjecia : (p.zdjecie ? [p.zdjecie] : []);
    stan.zdjecia = lista;
    const wiele = lista.length > 1;
    const thumbs = $('[data-thumbs]');
    thumbs.innerHTML = wiele ? lista.map((z, i) =>
      `<button class="pp__thumb" type="button" role="tab" aria-selected="${i === 0}" aria-label="Zdjęcie ${i + 1} z ${lista.length}" data-i="${i}"><img src="${zdj(z, '220_0')}" alt="" width="220" height="220" loading="${i < 7 ? 'eager' : 'lazy'}" decoding="async" draggable="false"></button>`
    ).join('') : '';
    thumbs.hidden = !wiele;
    $('[data-count]').hidden = !wiele;
    $('[data-arrows]').hidden = !wiele;
    $('[data-count-all]').textContent = pad2(lista.length);

    const odznaki = [];
    if (!p.dostepny) odznaki.push('<span class="badge badge--out">Niedostępny</span>');
    else if (p.rabat > 0 && p.cenaRegularna) odznaki.push(`<span class="badge">-${p.rabat}%</span>`);
    if (p.nowosc) odznaki.push('<span class="badge badge--new">Nowość</span>');
    $('[data-badges]').innerHTML = odznaki.join('');

    const img = $('[data-stage-img]');
    img.alt = p.nazwa;
    if (!lista.length) { img.removeAttribute('src'); return; }
    const duze = zdj(lista[0], '1000_1000');
    if (!img.getAttribute('src')) {
      img.src = duze;
    } else if (img.src !== duze) {
      // podgląd z kafelka -> ostre zdjęcie, gdy już się wczyta (i po przelocie)
      const ostre = new Image();
      ostre.src = duze;
      Promise.all([ostre.decode ? ostre.decode().catch(() => {}) : Promise.resolve(), koniecPrzejscia()]).then(() => {
        if (stan.i === 0 && img.isConnected) img.src = duze;
      });
    }

    thumbs.addEventListener('click', (e) => {
      const b = e.target.closest('.pp__thumb');
      if (b) ustaw(+b.dataset.i);
    });
    $('[data-prev]').addEventListener('click', () => ustaw(stan.i - 1, -1));
    $('[data-next]').addEventListener('click', () => ustaw(stan.i + 1, 1));
    $('[data-stage]').addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); ustaw(stan.i + 1, 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); ustaw(stan.i - 1, -1); }
    });
    thumbs.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      const k = e.key === 'ArrowRight' ? 1 : -1;
      ustaw(stan.i + k, k);
      const t = thumbs.children[stan.i];
      if (t) t.focus({ preventScroll: true });
    });

    // przesunięcie palcem albo myszką po zdjęciu; zwykłe kliknięcie = powiększenie
    const frame = $('[data-frame]');
    let sx = null, sy = null, przesuniete = false;
    frame.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; przesuniete = false; });
    frame.addEventListener('pointerup', (e) => {
      if (sx == null) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      sx = null;
      if (wiele && Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) {
        przesuniete = true;
        ustaw(stan.i + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
      }
    });
    frame.addEventListener('click', () => {
      if (przesuniete) { przesuniete = false; return; }
      powieksz(stan.i);
    });
    initPowiekszenie();
  }

  function ustaw(i, kier) {
    const n = stan.zdjecia.length;
    if (n < 2) return;
    i = ((i % n) + n) % n;
    if (i === stan.i) return;
    kier = kier || (i > stan.i ? 1 : -1);
    stan.i = i;
    $$('.pp__thumb').forEach((t, k) => t.setAttribute('aria-selected', String(k === i)));
    przewinMiniatury(i);
    licznik(i);
    dociagnij(i + kier);

    const frame = $('[data-frame]');
    const nowe = document.createElement('img');
    nowe.className = 'pp__img';
    nowe.alt = stan.p.nazwa;
    nowe.src = zdj(stan.zdjecia[i], '1000_1000');
    const wstaw = () => {
      if (stan.i !== i) return; // szybkie klikanie – liczy się ostatnie zdjęcie
      const stare = $$('.pp__img', frame);
      frame.insertBefore(nowe, $('.pp__glare', frame));
      if (!ANIM) { stare.forEach((el) => el.remove()); return; }
      stare.forEach((el) => gsap.to(el, { scale: .9, xPercent: -8 * kier, opacity: 0, duration: .8, ease: 'expo.out', onComplete: () => el.remove() }));
      gsap.fromTo(nowe, { clipPath: kier > 0 ? 'inset(0% 0% 0% 100%)' : 'inset(0% 100% 0% 0%)', scale: 1.14 },
        { clipPath: 'inset(0% 0% 0% 0%)', scale: 1, duration: .9, ease: 'expo.out', clearProps: 'clipPath,transform' });
    };
    (nowe.decode ? nowe.decode() : Promise.resolve()).catch(() => {}).then(wstaw);
  }

  // następne zdjęcie wczytane zawczasu – przewijanie galerii bez czekania
  function dociagnij(i) {
    const n = stan.zdjecia.length;
    if (n < 2) return;
    const k = ((i % n) + n) % n;
    const im = new Image();
    im.src = zdj(stan.zdjecia[k], '1000_1000');
  }

  function przewinMiniatury(i) {
    const box = $('[data-thumbs]'), t = box.children[i];
    if (!t) return;
    box.scrollTo({ left: t.offsetLeft - box.clientWidth / 2 + t.offsetWidth / 2, behavior: RM ? 'auto' : 'smooth' });
  }

  function licznik(i) {
    const b = $('[data-count-now]');
    b.textContent = pad2(i + 1);
    if (ANIM) gsap.fromTo(b, { yPercent: 70, opacity: 0 }, { yPercent: 0, opacity: 1, duration: .55, ease: 'expo.out' });
  }

  // powiększenie na cały ekran
  let lbOtwarte = false, lbFocus = null;
  function initPowiekszenie() {
    const lb = $('[data-lightbox]');
    $$('[data-lb-close]', lb).forEach((b) => b.addEventListener('click', zamknijPowiekszenie));
    $('[data-lb-prev]', lb).addEventListener('click', () => lbUstaw(stan.lb - 1, -1));
    $('[data-lb-next]', lb).addEventListener('click', () => lbUstaw(stan.lb + 1, 1));
    document.addEventListener('keydown', (e) => {
      if (!lbOtwarte) return;
      if (e.key === 'Escape') { e.stopPropagation(); zamknijPowiekszenie(); }
      else if (e.key === 'ArrowRight') lbUstaw(stan.lb + 1, 1);
      else if (e.key === 'ArrowLeft') lbUstaw(stan.lb - 1, -1);
    }, true);
    let sx = null;
    const fig = $('.lightbox__fig', lb);
    fig.addEventListener('pointerdown', (e) => { sx = e.clientX; });
    fig.addEventListener('pointerup', (e) => {
      if (sx == null) return;
      const dx = e.clientX - sx;
      sx = null;
      if (Math.abs(dx) > 45) lbUstaw(stan.lb + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
    });
  }
  function powieksz(i) {
    if (!stan.zdjecia.length) return;
    const lb = $('[data-lightbox]');
    lbFocus = document.activeElement;
    lb.hidden = false;
    lbOtwarte = true;
    const wiele = stan.zdjecia.length > 1;
    $('[data-lb-prev]', lb).hidden = !wiele;
    $('[data-lb-next]', lb).hidden = !wiele;
    if (A.lenis) A.lenis.stop();
    lbUstaw(i, 0);
    if (ANIM) {
      gsap.fromTo('.lightbox__backdrop', { opacity: 0 }, { opacity: 1, duration: .4 });
      gsap.fromTo('.lightbox__fig', { scale: .82, y: 40, opacity: 0 }, { scale: 1, y: 0, opacity: 1, duration: .8, ease: 'expo.out' });
      gsap.fromTo('.lightbox__btn, .lightbox__count', { opacity: 0 }, { opacity: 1, duration: .5, delay: .2 });
    }
    $('.lightbox__close', lb).focus();
  }
  function lbUstaw(i, kier) {
    const n = stan.zdjecia.length;
    i = ((i % n) + n) % n;
    stan.lb = i;
    const img = $('[data-lb-img]');
    // najpierw zdjęcie z galerii (już wczytane), potem oryginał w pełnej rozdzielczości
    img.src = zdj(stan.zdjecia[i], '1000_1000');
    img.alt = `${stan.p.nazwa} – zdjęcie ${i + 1} z ${n}`;
    const org = new Image();
    org.src = zdj(stan.zdjecia[i], '0_0');
    (org.decode ? org.decode() : Promise.resolve()).then(() => { if (stan.lb === i && lbOtwarte) img.src = org.src; }).catch(() => {});
    $('[data-lb-count]').textContent = n > 1 ? `${pad2(i + 1)} / ${pad2(n)}` : '';
    if (ANIM && kier) gsap.fromTo(img, { xPercent: 8 * kier, opacity: 0 }, { xPercent: 0, opacity: 1, duration: .6, ease: 'expo.out' });
  }
  function zamknijPowiekszenie() {
    if (!lbOtwarte) return;
    lbOtwarte = false;
    const lb = $('[data-lightbox]');
    const koniec = () => { lb.hidden = true; if (A.lenis) A.lenis.start(); };
    if (stan.lb !== stan.i) ustaw(stan.lb, stan.lb > stan.i ? 1 : -1);
    if (ANIM) {
      gsap.to('.lightbox__fig', { scale: .9, opacity: 0, duration: .35, ease: 'power2.in' });
      gsap.to('.lightbox__backdrop, .lightbox__btn, .lightbox__count', { opacity: 0, duration: .35, onComplete: koniec });
    } else koniec();
    if (lbFocus) lbFocus.focus({ preventScroll: true });
  }

  /* ---------------------------------------------------------
     Informacje i cena
     --------------------------------------------------------- */
  function informacje(p) {
    const promo = p.rabat > 0 && !!p.cenaRegularna;
    const stara = promo ? parsePrice(p.cenaRegularna) : 0;
    const oszczednosc = promo && p.cenaF != null ? stara - p.cenaF : 0;
    const ocena = Number(p.ocena) || 0, opinie = Number(p.opinie) || 0;
    const kat = (p.sciezka || []).slice(-1)[0] || (p.kategoriaId ? { id: p.kategoriaId, nazwa: p.kategoria } : null);

    const fakty = [['Dostępność', `<span class="dot${p.dostepny ? '' : ' dot--off'}"></span>${esc(wielka(p.dostepnosc || (p.dostepny ? 'dostępny' : 'niedostępny')))}`]];
    if (p.wysylka) fakty.push(['Wysyłka', esc(p.wysylka)]);
    if (p.dostawaOd) fakty.push(['Dostawa', parsePrice(p.dostawaOd) === 0 ? 'Gratis' : 'od ' + esc(p.dostawaOd)]);
    if (p.kod) fakty.push(['Kod produktu', esc(p.kod)]);
    else if (p.ean) fakty.push(['EAN', esc(p.ean)]);

    const doCzytania = p.parametry && p.parametry.length >= 3 ? '#parametry' : (p.opis ? '#opis' : '');
    // przy animacji cena startuje od regularnej i „spada” do promocyjnej
    const cenaStart = promo && ANIM && p.cenaF != null && stara > p.cenaF ? p.cenaRegularna : p.cena;

    $('[data-info]').innerHTML = `
      <div class="pp__eyebrow">
        <p class="eyebrow">${esc(p.marka || 'Agroserwis')}${kat ? ` · <a href="lista.html?kat=${encodeURIComponent(kat.id)}">${esc(kat.nazwa)}</a>` : ''}</p>
        ${p.nowosc ? '<span class="pp__new">Nowość</span>' : ''}
      </div>
      <h1 class="pp__title" id="pp-title">${esc(p.nazwa)}</h1>
      ${opinie > 0 ? `<p class="pp__rating"><span class="stars" style="--w:${Math.min(100, ocena / 5 * 100).toFixed(1)}%" aria-hidden="true"><i></i></span><span><b>${ocena.toFixed(2).replace('.', ',')}</b>/5 · ${opinie} ${A.odmiana(opinie, 'opinia', 'opinie', 'opinii')} klientów</span></p>` : ''}
      ${p.opisKrotki ? `<p class="pp__lead">${esc(p.opisKrotki)}</p>` : ''}
      ${doCzytania ? `<a class="pp__readmore" href="${doCzytania}">Parametry i pełny opis <svg><use href="#i-arrow"/></svg></a>` : ''}
      <div class="pp__pricebox">
        <div class="pp__pricerow">
          <strong class="pp__now${promo ? ' is-promo' : ''}" data-now>${esc(cenaStart || 'Cena w sklepie')}</strong>
          ${promo ? `<span class="pp__off" data-off>-${p.rabat}%</span>` : ''}
        </div>
        ${promo ? `<p class="pp__was"><span>Cena regularna: <s>${esc(p.cenaRegularna)}</s></span>${oszczednosc > .009 ? `<span class="pp__save">Oszczędzasz ${fmtPrice(oszczednosc)}</span>` : ''}</p>` : ''}
        ${promo && p.najnizsza ? `<p class="pp__lowest">Najniższa cena z 30 dni przed obniżką: ${esc(p.najnizsza)}</p>` : ''}
        <ul class="pp__facts">${fakty.map(([k, v]) => `<li><small>${k}</small><b>${v}</b></li>`).join('')}</ul>
      </div>
      <div class="pp__ctas">
        <a class="btn btn--dark btn--big${p.dostepny ? ' btn--shine' : ''}" href="${esc(p.link)}" target="_blank" rel="noopener" data-magnet>${p.dostepny ? 'Kup w sklepie' : 'Zobacz w sklepie'} <svg><use href="#i-arrow"/></svg></a>
        <a class="btn btn--glass btn--big" href="tel:+48880109005" data-magnet><svg><use href="#i-phone"/></svg> ${p.dostepny ? '880 109 005' : 'Zapytaj o dostępność'}</a>
      </div>
      <p class="pp__note">Zamówienie złożysz w sklepie agroserwisnysa.pl – przycisk otwiera ten produkt w nowej karcie.</p>
      <ul class="pp__perks">${ATUTY.map(([ikona, tytul, opis]) => `<li><svg><use href="#${ikona}"/></svg><b>${tytul}</b><span>${opis}</span></li>`).join('')}</ul>`;
    $('[data-info]').removeAttribute('aria-busy');
  }

  function cenaSpada() {
    const p = stan.p, el = $('[data-now]');
    if (!el || !p || !p.cenaRegularna || p.cenaF == null) return;
    const od = parsePrice(p.cenaRegularna);
    if (!(p.rabat > 0) || !(od > p.cenaF)) { el.textContent = p.cena; return; }
    const o = { v: od };
    gsap.to(o, {
      v: p.cenaF, duration: 1.8, ease: 'expo.out',
      onUpdate: () => { el.textContent = fmtPrice(o.v); },
      onComplete: () => { el.textContent = p.cena; },
    });
    gsap.from('[data-off]', { scale: 0, rotation: -30, duration: 1, ease: 'back.out(2.4)', delay: .75 });
  }

  /* ---------------------------------------------------------
     Parametry, opis, pasek zakupu, powiązane
     --------------------------------------------------------- */
  function parametry(p) {
    if (!p.parametry || p.parametry.length < 3) return;
    const sec = $('[data-specs]');
    sec.id = 'parametry';
    sec.hidden = false;
    $('[data-specs-list]').innerHTML = p.parametry.map(([k, v], i) =>
      `<div class="spec${/^\d/.test(v) && v.length <= 24 ? ' is-num' : (v.length > 42 ? ' is-long' : '')}"><dt>${esc(k)}</dt><dd>${esc(v)}</dd><span class="spec__n" aria-hidden="true">${pad2(i + 1)}</span></div>`
    ).join('');
  }

  function opis(p) {
    if (!p.opis) return;
    $('[data-desc]').hidden = false;
    const body = $('[data-desc-body]');
    body.innerHTML = p.opis;
    // obrazek, którego nie ma już nawet w sklepie (404) – znika razem z pustym akapitem, bez pustej ramki
    $$('img', body).forEach((im) => {
      im.addEventListener('error', () => {
        const akapit = im.parentElement && im.parentElement.closest('p, figure');
        const sam = akapit && !akapit.textContent.trim() && akapit.querySelectorAll('img').length === 1;
        (sam ? akapit : im).remove();
        A.refresh();
      }, { once: true });
    });
    // filmy z opisu: miniatura, film w okienku na stronie
    $$('.opis__yt', body).forEach((d) => {
      const yt = d.getAttribute('data-yt');
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'opis__yt';
      b.dataset.cursor = 'Odtwórz';
      b.setAttribute('aria-label', 'Odtwórz film o produkcie');
      b.innerHTML = `<img src="https://i.ytimg.com/vi/${encodeURIComponent(yt)}/hqdefault.jpg" alt="" loading="lazy"><span><svg><use href="#i-play"/></svg></span>`;
      b.addEventListener('click', () => A.openModal(yt, true));
      d.replaceWith(b);
    });
    const promo = p.rabat > 0 && p.cenaRegularna;
    const foto = p.zdjecie || (p.zdjecia || [])[0];
    $('[data-desc-side]').innerHTML = `<div class="sidecard">
      ${foto ? `<div class="sidecard__img"><img src="${zdj(foto)}" alt="" loading="lazy" decoding="async"></div>` : ''}
      <div class="sidecard__body">
        <p class="sidecard__name">${esc(p.nazwa)}</p>
        <p class="sidecard__price${promo ? ' is-promo' : ''}">${esc(p.cena || '')}${promo ? `<s>${esc(p.cenaRegularna)}</s>` : ''}</p>
        <a class="btn btn--dark" href="${esc(p.link)}" target="_blank" rel="noopener" data-magnet>${p.dostepny ? 'Kup w sklepie' : 'Zobacz w sklepie'} <svg><use href="#i-arrow"/></svg></a>
        <a class="btn btn--glass" href="tel:+48880109005"><svg><use href="#i-phone"/></svg> 880 109 005</a>
      </div>
    </div>`;
  }

  function pasek(p) {
    const bar = $('[data-buybar]');
    const foto = p.zdjecie || (p.zdjecia || [])[0];
    bar.innerHTML = `${foto ? `<img src="${zdj(foto, '220_0')}" alt="">` : ''}
      <p class="buybar__name">${esc(p.nazwa)}<small>${esc(wielka(p.dostepnosc || ''))}</small></p>
      <span class="buybar__price">${esc(p.cena || '')}</span>
      <a class="btn btn--lime${p.dostepny ? ' btn--shine' : ''}" href="${esc(p.link)}" target="_blank" rel="noopener">${p.dostepny ? 'Kup w sklepie' : 'W sklepie'} <svg><use href="#i-arrow"/></svg></a>`;
    bar.inert = true;
    if (!HAS_GSAP) return;
    ScrollTrigger.create({
      trigger: '.pp__ctas', start: 'bottom top+=70', endTrigger: '.foot', end: 'top bottom',
      onToggle: (self) => {
        bar.classList.toggle('is-on', self.isActive);
        bar.inert = !self.isActive;
        bar.setAttribute('aria-hidden', String(!self.isActive));
      },
    });
  }

  function powiazane(p) {
    if (!p.kategoriaId) return;
    A.api(`/api/lista?kat=${encodeURIComponent(p.kategoriaId)}&max=50`).then((d) => {
      const inne = (d.produkty || []).filter((x) => x.id !== p.id);
      const wybor = inne.filter((x) => x.dostepny).concat(inne.filter((x) => !x.dostepny)).slice(0, 12);
      if (!wybor.length) return;
      const sec = $('[data-related]');
      $('[data-related-list]').innerHTML = wybor.map((x) => A.card(x, { nowosc: x.nowosc })).join('');
      $('[data-related-eyebrow]').textContent = 'Z kategorii: ' + (d.tytul || p.kategoria);
      const all = $('[data-related-all]');
      all.href = 'lista.html?kat=' + encodeURIComponent(p.kategoriaId);
      all.innerHTML = `Cała kategoria (${d.liczba}) <svg><use href="#i-arrow"/></svg>`;
      sec.hidden = false;
      A.enhance(sec);
      A.themes();
      A.revealIn($$('.pcard', sec), { y: 60, rotationY: -18, opacity: 0, transformOrigin: '0% 50%' }, { stagger: .06 });
      A.refresh();
    }).catch(() => { /* bez powiązanych – reszta strony działa */ });
  }

  /* ---------------------------------------------------------
     Animacje
     --------------------------------------------------------- */
  function wejscie() {
    if (!ANIM) return;
    const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
    tl.from('.pp .crumbs > *', { y: 14, opacity: 0, duration: .7, stagger: .025 }, 0);
    if (!przylot()) tl.from('.pp__frame', { scale: .84, rotationY: -16, rotationX: 6, opacity: 0, duration: 1.4 }, 0);
    tl.from('.pp__thumb', { y: 26, opacity: 0, duration: .8, stagger: .03 }, .2)
      .from('.pp__badges > *', { scale: 0, rotation: -25, duration: .8, ease: 'back.out(2.2)', stagger: .08 }, .45)
      .from('.pp__count, .pp__arrows button', { y: 16, opacity: 0, duration: .7, stagger: .05 }, .5)
      .from('.pp__eyebrow > *', { y: 18, opacity: 0, duration: .8, stagger: .06 }, .05)
      .add(A.splitIn($('.pp__title')), .1)
      .from('.pp__rating, .pp__lead, .pp__readmore', { y: 22, opacity: 0, duration: .9, stagger: .07 }, .35)
      .from('.pp__pricebox', { y: 60, rotationX: -22, transformPerspective: 900, transformOrigin: '50% 0%', opacity: 0, duration: 1.2 }, .4)
      .add(cenaSpada, .62)
      .from('.pp__facts li', { y: 24, opacity: 0, duration: .8, stagger: .05 }, .62)
      .from('.pp__ctas > *, .pp__note', { y: 26, opacity: 0, duration: .9, stagger: .07, clearProps: 'transform' }, .7)
      .from('.pp__perks li', { y: 26, opacity: 0, duration: .9, stagger: .06 }, .8)
      .from('.pp__ghost', { xPercent: -10, opacity: 0, duration: 1.8 }, .1);
    A.bezPrzejsc(tl);
  }

  // „1 600 W” liczy się od zera do 1 600; długie numery (kody, EAN) zostają bez liczenia
  function liczOdZera(el, delay) {
    const txt = el.textContent;
    const m = txt.match(/^(\d{1,3}(?:[  ]\d{3})+|\d+)([.,]\d+)?/);
    if (!m) return;
    const cyfry = m[1].replace(/[  ]/g, '');
    if (cyfry.length > 5 || (cyfry.length > 1 && cyfry[0] === '0')) return;
    const val = parseFloat(cyfry + (m[2] ? '.' + m[2].slice(1) : ''));
    if (!(val > 0)) return;
    const dec = m[2] ? m[2].length - 1 : 0;
    const sep = (m[1].match(/[  ]/) || [''])[0];
    const reszta = txt.slice(m[0].length);
    const fmt = (v) => (dec
      ? v.toFixed(dec).replace('.', m[2][0])
      : String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, sep)) + reszta;
    const o = { v: 0 };
    el.textContent = fmt(0);
    gsap.to(o, {
      v: val, duration: 1.4, delay: delay || 0, ease: 'expo.out',
      onUpdate: () => { el.textContent = fmt(o.v); },
      onComplete: () => { el.textContent = txt; },
    });
  }

  function efektyPrzewijania() {
    if (!ANIM) return;
    gsap.to('.pp__ghost', { xPercent: -14, ease: 'none', scrollTrigger: { trigger: '.pp', start: 'top top', end: 'bottom top', scrub: true } });
    A.revealIn('.spec', { y: 70, rotationX: -55, opacity: 0, transformOrigin: '50% 0%' }, { stagger: .05 });
    // liczby w parametrach liczą od zera, gdy kafelek wjedzie – na końcu zostaje dokładny tekst ze sklepu
    $$('.spec.is-num').forEach((s) => {
      const dd = $('dd', s), dt = $('dt', s);
      if (!dd || /kod|ean|model|numer|symbol|\bnr\b|rok/i.test(dt ? dt.textContent : '')) return;
      ScrollTrigger.create({ trigger: s, start: 'top 92%', once: true, onEnter: () => liczOdZera(dd, .2) });
    });
    const body = $('[data-desc-body]');
    if (body) {
      // ramka „Zakupy w Agroserwis Nysa” wjeżdża w całości, jej akapity nie mają już osobnych animacji
      const bloki = $$('p, h3, h4, ul, ol, table, blockquote, .opis__yt', body)
        .filter((el) => !el.parentElement.closest('p, li, td, th, h3, h4, blockquote, .opis__sklep'));
      A.revealIn(bloki, { y: 28, opacity: 0 }, { stagger: .04, duration: .8 });
      A.revealIn($$('img', body).filter((im) => !im.closest('.opis__yt, h3, h4, .opis__sklep')), { y: 40, scale: .96, opacity: 0 }, { duration: 1 });
      A.revealIn($$('.opis__sklep', body), { y: 50, opacity: 0 }, { duration: .9 });
    }
    A.revealIn('.sidecard', { y: 40, opacity: 0 });
  }

  /* ---------------------------------------------------------
     Błąd
     --------------------------------------------------------- */
  function blad(err) {
    html.classList.add('is-error');
    const sec = $('[data-error]');
    sec.hidden = false;
    $('[data-error-text]').textContent = (err && err.message) || 'Nie udało się wczytać produktu.';
    const sklep = $('[data-error-shop]');
    if (id) sklep.href = `${A.SKLEP}/pl/p/x/${id}`;
    else sklep.hidden = true;
    $('[data-retry]').addEventListener('click', () => location.reload());
    document.title = 'Nie udało się wczytać produktu – Agroserwis Nysa';
    A.enhance(sec);
    A.themes();
    A.intro(() => {
      if (ANIM) gsap.from('.pp-error .wrap > *', { y: 40, opacity: 0, duration: 1, ease: 'expo.out', stagger: .07 });
    });
  }
})();
