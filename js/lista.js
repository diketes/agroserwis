/* =========================================================
   Agroserwis Nysa – lista produktów (lista.html):
   ?kat=<id> kategoria · ?q=<fraza> wyszukiwarka · ?typ=nowosci|promocje|bestsellery
   Dane: /api/lista (serwer podglądu czyta je ze sklepu). Sortowanie i filtry działają od razu, bez przeładowania.
   ========================================================= */
(function () {
  'use strict';

  const A = window.ASN;
  if (!A) return;
  const { $, $$, esc, RM, HAS_GSAP } = A;
  const ANIM = HAS_GSAP && !RM;
  const par = new URLSearchParams(location.search);
  const kat = (par.get('kat') || '').replace(/\D/g, '');
  const q = (par.get('q') || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  const TYPY = { nowosci: 'Nowości', promocje: 'Promocje', bestsellery: 'Bestsellery' };
  const typ = TYPY[par.get('typ')] ? par.get('typ') : '';
  const tryb = kat ? 'kategoria' : (q ? 'szukaj' : (typ ? 'typ' : 'start'));
  const NA_STRONE = 24;
  const POPULARNE_KAT = [[126, 'Kosiarki'], [348, 'Agregaty'], [166, 'Myjki ciśnieniowe'], [157, 'Piły łańcuchowe'], [223, 'Nagrzewnice'], [107, 'Glebogryzarki'], [158, 'Odkurzacze'], [211, 'Frytkownice Air Fryer']];
  const POPULARNE_FRAZY = ['agregat', 'kosiarka', 'myjka', 'pilarka', 'nagrzewnica', 'TAIA', 'VENOM'];

  const stan = { d: null, wszystkie: [], wynik: [], ile: NA_STRONE, sort: 'polecane', dostepne: false, promocje: false, marka: '' };
  const grid = $('[data-pl-grid]');

  /* ---------------------------------------------------------
     Start: nagłówek od razu, produkty po wczytaniu
     --------------------------------------------------------- */
  $('[data-pl-eyebrow]').textContent = { kategoria: 'Kategoria', szukaj: 'Wyniki wyszukiwania', typ: 'Wybrane przez sklep', start: 'Wyszukiwarka' }[tryb];
  $('[data-pl-title]').textContent = '';
  if (tryb === 'szukaj' || tryb === 'start') {
    const f = $('[data-pl-search]');
    f.hidden = false;
    $('input', f).value = q;
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = $('input', f).value.trim();
      if (v) location.href = 'lista.html?q=' + encodeURIComponent(v);
    });
  }

  let adres = '';
  if (tryb === 'kategoria') adres = `/api/lista?kat=${kat}&max=600`;
  else if (tryb === 'szukaj') adres = `/api/lista?q=${encodeURIComponent(q)}&max=600`;
  else if (tryb === 'typ') adres = `/api/lista?typ=${typ}&max=600`;

  if (adres) {
    szkielet();
    A.wait(A.api(adres).then(
      (d) => A.started.then(() => { try { pokaz(d); } catch (err) { console.error('[agroserwis] lista', err); blad(new Error('Nie udało się wyświetlić produktów.')); } }),
      (err) => A.started.then(() => blad(err))
    ));
  } else {
    A.started.then(startowa);
  }

  function szkielet() {
    grid.innerHTML = Array.from({ length: 8 }, () =>
      '<div class="pcard pcard--skel" aria-hidden="true"><div class="pcard__media"></div><div class="pcard__body"><i></i><i></i><i></i><i></i></div></div>').join('');
  }

  function pokaz(d) {
    stan.d = d;
    stan.wszystkie = (d.produkty || []).map((p, i) => Object.assign({ _i: i }, p));
    const tytul = tryb === 'kategoria' ? (d.tytul || 'Kategoria') : (tryb === 'szukaj' ? q : TYPY[typ]);
    document.title = (tryb === 'szukaj' ? `Szukasz: ${q}` : tytul) + ' – Agroserwis Nysa';

    const h1 = $('[data-pl-title]');
    if (tryb === 'szukaj') h1.innerHTML = `<q>${esc(q)}</q>`;
    else h1.textContent = tytul;
    h1.classList.toggle('is-long', tytul.length > 16);
    $('[data-pl-ghost]').textContent = tytul;

    okruszki(d, tytul);
    $('[data-pl-count]').textContent = String(d.liczba || 0);
    $('[data-pl-count-label]').textContent = A.odmiana(d.liczba || 0, 'produkt', 'produkty', 'produktów') +
      (d.liczba > stan.wszystkie.length ? ` · pokazujemy ${stan.wszystkie.length} najtrafniejszych` : '');
    chipy(d);
    marki();
    wachlarz();
    oKategorii(d);
    rysuj(false);
    A.enhance(document);
    A.themes();
    A.refresh();
    A.intro(wejscie);
  }

  function okruszki(d, tytul) {
    const czesci = ['<a href="index.html">Strona główna</a>'];
    if (tryb === 'kategoria') {
      (d.sciezka || []).slice(0, -1).forEach((k) => czesci.push(`<a href="lista.html?kat=${encodeURIComponent(k.id)}">${esc(k.nazwa)}</a>`));
      czesci.push(`<span aria-current="page">${esc(tytul)}</span>`);
    } else if (tryb === 'szukaj') {
      czesci.push(`<span aria-current="page">Wyszukiwanie: ${esc(q)}</span>`);
    } else {
      czesci.push(`<span aria-current="page">${esc(tytul)}</span>`);
    }
    $('[data-crumbs]').innerHTML = czesci.join('<span class="sep" aria-hidden="true">/</span>');
  }

  // szybkie przejścia: podkategorie, sąsiednie kategorie albo popularne wyszukiwania
  function chipy(d) {
    const box = $('[data-pl-chips]');
    const link = (id, nazwa, biezaca, gora) =>
      `<a href="lista.html?kat=${id}"${biezaca ? ' aria-current="page"' : ''}${gora ? ' class="is-up"' : ''}>${gora ? '← ' : ''}${esc(nazwa)}</a>`;
    let html = '';
    if (tryb === 'kategoria') {
      const id = String(d.id || kat);
      const dzial = A.DRZEWO.find((x) => String(x.id) === id);
      const rodzicDzial = A.DRZEWO.find((x) => x.dzieci.some(([i]) => String(i) === id));
      if (dzial) html = dzial.dzieci.map(([i, n]) => link(i, n)).join('');
      else if (rodzicDzial) html = link(rodzicDzial.id, rodzicDzial.nazwa, false, true) + rodzicDzial.dzieci.map(([i, n]) => link(i, n, String(i) === id)).join('');
      else if (d.rodzic) html = link(d.rodzic.id, d.rodzic.nazwa, false, true);
    } else if (tryb === 'szukaj') {
      html = POPULARNE_FRAZY.filter((f) => f.toLowerCase() !== q.toLowerCase())
        .map((f) => `<a href="lista.html?q=${encodeURIComponent(f)}">${esc(f)}</a>`).join('');
    } else {
      html = Object.keys(TYPY).map((t) => `<a href="lista.html?typ=${t}"${t === typ ? ' aria-current="page"' : ''}>${TYPY[t]}</a>`).join('') +
        A.DRZEWO.map((x) => link(x.id, x.nazwa)).join('');
    }
    box.innerHTML = html;
    box.hidden = !html;
  }

  /* ---------------------------------------------------------
     Wachlarz trzech zdjęć w 3D (podąża za myszką)
     --------------------------------------------------------- */
  const UKLAD = [
    { x: 0, y: -4, z: 70, ry: -6, r: -2 },
    { x: -58, y: 8, z: -40, ry: 26, r: -9 },
    { x: 58, y: 12, z: -80, ry: -26, r: 8 },
  ];
  function wachlarz() {
    const fan = $('[data-pl-fan]');
    const wybor = stan.wszystkie.filter((p) => p.zdjecie && p.dostepny).concat(stan.wszystkie.filter((p) => p.zdjecie && !p.dostepny)).slice(0, 3);
    if (!wybor.length) { fan.innerHTML = ''; return; }
    // kolejność w DOM: tylne najpierw, przednie na końcu
    const karty = wybor.map((p, i) => ({ p, i })).reverse();
    fan.innerHTML = '<div class="pl-fan__in">' + karty.map(({ p, i }) =>
      `<a class="pl-fan__card" href="produkt.html?id=${encodeURIComponent(p.id)}" data-karta data-fan="${i}" tabindex="-1"><img src="${A.zdj(p.zdjecie)}" alt="" data-karta-img draggable="false"></a>`
    ).join('') + '</div>';
    if (!ANIM) {
      $$('.pl-fan__card', fan).forEach((c) => {
        const u = UKLAD[+c.dataset.fan];
        c.style.transform = `translate(-50%, -50%) translate(${u.x}%, ${u.y}%) rotate(${u.r}deg)`;
      });
      return;
    }
    $$('.pl-fan__card', fan).forEach((c) => {
      const u = UKLAD[+c.dataset.fan];
      gsap.set(c, { xPercent: -50 + u.x, yPercent: -50 + u.y, z: u.z, rotationY: u.ry, rotation: u.r });
    });
  }
  function wachlarzWejscie() {
    const karty = $$('.pl-fan__card');
    if (!karty.length || !ANIM) return;
    karty.slice().reverse().forEach((c, k) => {
      const u = UKLAD[+c.dataset.fan];
      gsap.fromTo(c, { yPercent: 60 + u.y, rotationX: -60, rotationY: 0, rotation: 0, z: -300, opacity: 0 },
        { yPercent: -50 + u.y, rotationX: 0, rotationY: u.ry, rotation: u.r, z: u.z, opacity: 1, duration: 1.5, ease: 'expo.out', delay: .15 + k * .12 });
      gsap.to(c, { y: k % 2 ? 10 : -10, duration: 2.6 + k * .4, ease: 'sine.inOut', repeat: -1, yoyo: true, delay: 1.6 });
    });
    const scena = $('.pl-fan__in');
    if (!A.FINE || !scena) return;
    const ry = gsap.quickTo(scena, 'rotationY', { duration: .9, ease: 'power3' });
    const rx = gsap.quickTo(scena, 'rotationX', { duration: .9, ease: 'power3' });
    $('.pl-hero').addEventListener('pointermove', (e) => {
      ry((e.clientX / window.innerWidth - .5) * 22);
      rx((.5 - e.clientY / window.innerHeight) * 12);
    });
    $('.pl-hero').addEventListener('pointerleave', () => { ry(0); rx(0); });
  }

  /* ---------------------------------------------------------
     Sortowanie, filtry, siatka
     --------------------------------------------------------- */
  function marki() {
    const licz = {};
    stan.wszystkie.forEach((p) => { if (p.marka) licz[p.marka] = (licz[p.marka] || 0) + 1; });
    const lista = Object.keys(licz).sort((a, b) => licz[b] - licz[a]);
    const box = $('[data-pl-brands]');
    if (lista.length < 2) { box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = '<button type="button" data-marka="" aria-pressed="true">Wszystkie marki</button>' +
      lista.map((m) => `<button type="button" data-marka="${esc(m)}" aria-pressed="false">${esc(m)}<small>${licz[m]}</small></button>`).join('');
  }

  function przefiltruj() {
    let w = stan.wszystkie.filter((p) =>
      (!stan.dostepne || p.dostepny) && (!stan.promocje || p.rabat > 0) && (!stan.marka || p.marka === stan.marka));
    const cena = (p) => (p.cenaF == null ? Infinity : p.cenaF);
    if (stan.sort === 'cena-rosnaco') w = w.slice().sort((a, b) => cena(a) - cena(b) || a._i - b._i);
    else if (stan.sort === 'cena-malejaco') w = w.slice().sort((a, b) => (b.cenaF == null ? -1 : b.cenaF) - (a.cenaF == null ? -1 : a.cenaF) || a._i - b._i);
    else if (stan.sort === 'rabat') w = w.slice().sort((a, b) => (b.rabat || 0) - (a.rabat || 0) || a._i - b._i);
    else if (stan.sort === 'nazwa') w = w.slice().sort((a, b) => a.nazwa.localeCompare(b.nazwa, 'pl'));
    return w;
  }

  function kafelki(lista) {
    return lista.map((p) => A.card(p, { nowosc: typ === 'nowosci' || p.nowosc })).join('');
  }

  function rysuj(animuj) {
    stan.wynik = przefiltruj();
    const widoczne = stan.wynik.slice(0, stan.ile);
    grid.innerHTML = kafelki(widoczne);
    przyciskWiecej();
    pusto();
    $('[data-pl-status]').textContent = `${stan.wynik.length} ${A.odmiana(stan.wynik.length, 'produkt', 'produkty', 'produktów')}`;
    A.enhance(grid);
    const karty = $$('.pcard', grid);
    if (ANIM && animuj) {
      gsap.fromTo(karty.slice(0, 12), { y: 40, opacity: 0, scale: .97 }, { y: 0, opacity: 1, scale: 1, duration: .8, ease: 'expo.out', stagger: .035, clearProps: 'transform,opacity' });
    } else {
      A.revealIn(karty, { y: 70, rotationX: -24, opacity: 0, transformOrigin: '50% 0%' }, { stagger: .06 });
    }
    A.refresh();
  }

  function przyciskWiecej() {
    const b = $('[data-pl-more]');
    const zostalo = stan.wynik.length - stan.ile;
    b.hidden = zostalo <= 0;
    if (zostalo > 0) b.innerHTML = `Pokaż więcej <small>(${Math.min(NA_STRONE, zostalo)} z ${zostalo})</small>`;
  }

  function pusto() {
    const box = $('[data-pl-empty]');
    const brak = !stan.wynik.length;
    box.hidden = !brak;
    if (!brak) return;
    const filtry = stan.dostepne || stan.promocje || stan.marka;
    const ctas = $('[data-pl-empty-ctas]');
    if (filtry) {
      $('[data-pl-empty-title]').textContent = 'Brak produktów dla wybranych filtrów';
      $('[data-pl-empty-text]').textContent = 'Wyłącz część filtrów, a lista od razu się uzupełni.';
      ctas.innerHTML = '<button class="btn btn--dark btn--big" type="button" data-pl-clear data-magnet>Wyczyść filtry</button>';
    } else {
      $('[data-pl-empty-title]').textContent = tryb === 'szukaj' ? `Nic nie znaleźliśmy dla „${q}”` : 'Brak produktów w tej kategorii';
      $('[data-pl-empty-text]').textContent = tryb === 'szukaj'
        ? 'Sprawdź pisownię albo wpisz krótszą frazę – samą markę lub rodzaj sprzętu. Możesz też zadzwonić: 880 109 005.'
        : 'Zajrzyj do innych kategorii albo zadzwoń: 880 109 005 – doradzimy.';
      ctas.innerHTML = POPULARNE_KAT.map(([i, n]) => `<a class="chip" href="lista.html?kat=${i}">${esc(n)}</a>`).join('');
    }
    A.enhance(box);
  }

  function przewinDoListy() {
    const top = $('.pl').getBoundingClientRect().top;
    if (top < 0) A.scrollTo($('.pl'), -20);
  }

  function initPasek() {
    $('[data-pl-sort]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-sort]');
      if (!b || b.dataset.sort === stan.sort) return;
      stan.sort = b.dataset.sort;
      $$('[data-sort]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      stan.ile = NA_STRONE;
      przewinDoListy();
      rysuj(true);
    });
    $$('[data-filter]').forEach((b) => b.addEventListener('click', () => {
      const k = b.dataset.filter;
      stan[k] = !stan[k];
      b.setAttribute('aria-pressed', String(stan[k]));
      stan.ile = NA_STRONE;
      przewinDoListy();
      rysuj(true);
    }));
    $('[data-pl-brands]').addEventListener('click', (e) => {
      const b = e.target.closest('[data-marka]');
      if (!b) return;
      stan.marka = b.dataset.marka;
      $$('[data-marka]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      stan.ile = NA_STRONE;
      przewinDoListy();
      rysuj(true);
    });
    $('[data-pl-more]').addEventListener('click', () => {
      const od = stan.ile;
      stan.ile += NA_STRONE;
      const nowe = stan.wynik.slice(od, stan.ile);
      grid.insertAdjacentHTML('beforeend', kafelki(nowe));
      przyciskWiecej();
      const karty = $$('.pcard', grid).slice(od);
      A.enhance(grid);
      if (ANIM) gsap.fromTo(karty, { y: 60, opacity: 0, rotationX: -20, transformOrigin: '50% 0%' }, { y: 0, opacity: 1, rotationX: 0, duration: 1, ease: 'expo.out', stagger: .04, clearProps: 'transform,opacity' });
      A.refresh();
    });
    $('[data-pl-empty]').addEventListener('click', (e) => {
      if (!e.target.closest('[data-pl-clear]')) return;
      stan.dostepne = stan.promocje = false;
      stan.marka = '';
      $$('[data-filter]').forEach((x) => x.setAttribute('aria-pressed', 'false'));
      $$('[data-marka]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.marka === '')));
      rysuj(true);
    });
  }
  initPasek();

  /* ---------------------------------------------------------
     O kategorii (tekst ze sklepu, zwinięty)
     --------------------------------------------------------- */
  function oKategorii(d) {
    const sec = $('[data-pl-about]');
    const tekst = (d.opis || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (tryb !== 'kategoria' || tekst.length < 120) return;
    sec.hidden = false;
    $('[data-pl-about-title]').textContent = 'O kategorii ' + (d.tytul || '').toLowerCase();
    const body = $('[data-pl-about-body]');
    body.innerHTML = d.opis;
    const wiecej = $('[data-pl-about-more]');
    requestAnimationFrame(() => {
      if (body.scrollHeight > body.clientHeight + 40) {
        wiecej.hidden = false;
        wiecej.addEventListener('click', () => {
          body.classList.add('is-open');
          wiecej.hidden = true;
          A.refresh();
        });
      } else {
        body.classList.add('is-open');
      }
    });
  }

  /* ---------------------------------------------------------
     Wejście, strona startowa, błąd
     --------------------------------------------------------- */
  function wejscie() {
    if (!ANIM) return;
    const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
    tl.from('.pl-hero .crumbs > *', { y: 14, opacity: 0, duration: .7, stagger: .03 }, 0)
      .from('[data-pl-eyebrow]', { y: 18, opacity: 0, duration: .8 }, .05)
      .add(A.splitIn($('[data-pl-title]')), .08)
      .from('[data-pl-countbox]', { y: 24, opacity: 0, duration: .9 }, .35)
      .add(licznik, .38)
      .from('.pl-search:not([hidden])', { y: 24, opacity: 0, duration: .9 }, .4)
      .from('.pl-chips a', { y: 18, opacity: 0, scale: .9, duration: .7, stagger: .025 }, .45)
      .from('.pl-hero__ghost span', { xPercent: 10, opacity: 0, duration: 1.8 }, 0)
      .add(wachlarzWejscie, .15)
      .from('.pl-bar', { y: 30, opacity: 0, duration: .9 }, .5);
    A.bezPrzejsc(tl);
    gsap.to('.pl-hero__ghost span', { xPercent: -16, ease: 'none', scrollTrigger: { trigger: '.pl-hero', start: 'top top', end: 'bottom top', scrub: true } });
    gsap.to('.pl-hero__grid', { y: -70, opacity: .35, ease: 'none', scrollTrigger: { trigger: '.pl-hero', start: 'top top', end: 'bottom top', scrub: true } });
  }

  function licznik() {
    const el = $('[data-pl-count]');
    const n = (stan.d && stan.d.liczba) || 0;
    const o = { v: 0 };
    gsap.to(o, { v: n, duration: 1.5, ease: 'expo.out', onUpdate: () => { el.textContent = String(Math.round(o.v)); } });
  }

  // lista.html bez parametrów: wyszukiwarka + działy
  function startowa() {
    document.title = 'Szukaj produktów – Agroserwis Nysa';
    $('[data-pl-title]').textContent = 'Czego szukasz?';
    $('[data-pl-ghost]').textContent = 'Szukaj';
    $('[data-pl-countbox]').hidden = true;
    $('[data-crumbs]').innerHTML = '<a href="index.html">Strona główna</a><span class="sep" aria-hidden="true">/</span><span aria-current="page">Wyszukiwarka</span>';
    chipy({});
    $('[data-pl-bar]').hidden = true;
    grid.innerHTML = '';
    const box = $('[data-pl-empty]');
    box.hidden = false;
    $('.pl-empty__big', box).hidden = true;
    $('[data-pl-empty-title]').textContent = 'Popularne kategorie';
    $('[data-pl-empty-text]').textContent = 'Wpisz nazwę, markę albo model w polu powyżej – albo zacznij od jednej z kategorii.';
    $('[data-pl-empty-ctas]').innerHTML = POPULARNE_KAT.map(([i, n]) => `<a class="chip" href="lista.html?kat=${i}">${esc(n)}</a>`).join('');
    A.enhance(document);
    A.themes();
    A.intro(wejscie);
  }

  function blad(err) {
    grid.innerHTML = '';
    $('[data-pl-bar]').hidden = true;
    $('[data-pl-countbox]').hidden = true;
    $('[data-pl-title]').textContent = tryb === 'szukaj' ? q : (TYPY[typ] || 'Produkty');
    const box = $('[data-pl-error]');
    box.hidden = false;
    $('[data-pl-error-text]').textContent = (err && err.message) || 'Spróbuj ponownie za chwilę.';
    const sklep = $('[data-pl-shop]');
    sklep.href = tryb === 'kategoria' ? `${A.SKLEP}/pl/c/x/${kat}`
      : (tryb === 'szukaj' ? `${A.SKLEP}/pl/searchquery/${encodeURIComponent(q)}/1/full/5` : `${A.SKLEP}/pl/${typ === 'nowosci' ? 'new' : typ === 'promocje' ? 'promotions' : 'bestsellers'}`);
    $('[data-pl-retry]').addEventListener('click', () => location.reload());
    A.enhance(document);
    A.themes();
    A.intro(wejscie);
  }
})();
