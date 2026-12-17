/* =========================================================
   Agroserwis Nysa – podpowiedzi w wyszukiwarce (wszystkie strony).
   Pisanie pokazuje pasujące produkty ze sklepu (zdjęcie, cena),
   strzałki wybierają podpowiedź, Enter otwiera listę wszystkich wyników.
   ========================================================= */
(function () {
  'use strict';

  var form = document.querySelector('[data-search-form]');
  var box = document.querySelector('[data-search-results]');
  if (!form || !box) return;
  var input = form.querySelector('input');
  var SKLEP = 'https://agroserwisnysa.pl';
  var POPULARNE = ['agregat', 'kosiarka', 'myjka', 'pilarka', 'nagrzewnica', 'glebogryzarka', 'odkurzacz', 'TAIA'];
  var czas = null, kontrola = null, ostatnie = '', aktywny = -1;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }
  function zdjecie(id) {
    return id ? SKLEP + '/environment/cache/images/productGfx_' + id + '_220_0.webp' : '';
  }
  // pogrubienie wpisanych słów w nazwie produktu
  function podswietl(nazwa, q) {
    var t = esc(nazwa);
    var slowa = q.split(/\s+/).filter(function (w) { return w.length > 1; })
      .map(function (w) { return esc(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); });
    if (!slowa.length) return t;
    return t.replace(new RegExp('(' + slowa.join('|') + ')', 'gi'), '<mark>$1</mark>');
  }
  function linki() { return Array.prototype.slice.call(box.querySelectorAll('a')); }
  function zaznacz(i) {
    var l = linki();
    aktywny = l.length ? (i + l.length) % l.length : -1;
    l.forEach(function (a, k) { a.classList.toggle('is-active', k === aktywny); });
    if (aktywny >= 0) l[aktywny].scrollIntoView({ block: 'nearest' });
  }
  function pokaz(tresc) {
    box.innerHTML = tresc;
    box.hidden = false;
    aktywny = -1;
  }
  function popularne() {
    pokaz('<p class="sres-label">Najczęściej szukane</p><div class="sres-pop">' + POPULARNE.map(function (q) {
      return '<a href="lista.html?q=' + encodeURIComponent(q) + '">' + esc(q) + '</a>';
    }).join('') + '</div>');
  }

  // js/api.js: serwer podglądu albo (w kopii statycznej) wyszukiwanie w przeglądarce;
  // bez api.js – zwykłe zapytanie do serwera podglądu
  function pobierz(adres, sygnal) {
    var opcje = sygnal ? { signal: sygnal } : {};
    if (window.AgroAPI) return window.AgroAPI.get(adres, opcje);
    return fetch(adres, opcje).then(function (r) { return r.ok ? r.json() : Promise.reject(new Error(String(r.status))); });
  }

  function szukaj(q) {
    if (kontrola) kontrola.abort();
    kontrola = window.AbortController ? new AbortController() : null;
    pokaz('<div class="sres-wait" role="status" aria-label="Szukam"><i></i><i></i><i></i></div>');
    pobierz('/api/lista?q=' + encodeURIComponent(q) + '&max=6', kontrola && kontrola.signal)
      .then(function (d) {
        if (q !== ostatnie) return;
        var lista = d.produkty || [];
        if (!lista.length) {
          pokaz('<p class="sres-info">Brak wyników dla <b>„' + esc(q) + '”</b>. Spróbuj krótszej nazwy, samej marki albo rodzaju sprzętu.</p>');
          return;
        }
        pokaz(lista.map(function (p) {
          return '<a class="sres' + (p.dostepny ? '' : ' sres--out') + '" href="produkt.html?id=' + encodeURIComponent(p.id) + '" data-karta>' +
            '<img src="' + esc(zdjecie(p.zdjecie)) + '" alt="" width="64" height="64" decoding="async" data-karta-img>' +
            '<span><span class="sres__name">' + podswietl(p.nazwa, q) + '</span>' +
            '<span class="sres__meta">' + esc(p.marka) + (p.kategoria ? ' · ' + esc(p.kategoria) : '') + (p.dostepny ? '' : ' · niedostępny') + '</span></span>' +
            '<span class="sres__price">' + esc(p.cena || '') + (p.cenaRegularna ? '<s>' + esc(p.cenaRegularna) + '</s>' : '') + '</span></a>';
        }).join('') +
          '<a class="sres-all" href="lista.html?q=' + encodeURIComponent(q) + '"><span>Wszystkie wyniki (' + (d.liczba || lista.length) + ')</span><svg><use href="#i-arrow"/></svg></a>');
      })
      .catch(function (err) {
        if (err && err.name === 'AbortError') return;
        if (q === ostatnie) pokaz('<p class="sres-info">Podpowiedzi są chwilowo niedostępne – Enter pokaże wyniki.</p>');
      });
  }

  input.addEventListener('input', function () {
    var q = input.value.trim();
    ostatnie = q;
    clearTimeout(czas);
    if (q.length < 2) { if (kontrola) kontrola.abort(); popularne(); return; }
    czas = setTimeout(function () { szukaj(q); }, 220);
  });
  input.addEventListener('focus', function () { if (input.value.trim().length < 2) popularne(); });
  input.addEventListener('keydown', function (e) {
    if (box.hidden) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); zaznacz(aktywny + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); zaznacz(aktywny - 1); }
    else if (e.key === 'Enter' && aktywny >= 0) {
      var a = linki()[aktywny];
      if (a) { e.preventDefault(); a.click(); }
    }
  });
})();
