/* =========================================================
   Agroserwis Nysa – przejścia między stronami podglądu (wszystkie strony).
   - kliknięty kafelek produktu: jego zdjęcie „przelatuje” na kartę produktu
     (View Transitions w Edge/Chrome/Safari; inne przeglądarki po prostu otwierają stronę),
   - po najechaniu na produkt albo kategorię serwer podglądu z wyprzedzeniem
     pobiera dane ze sklepu, więc kolejna strona otwiera się od razu
     (w kopii statycznej przeglądarka pobiera wcześniej plik z danymi – js/api.js).
   ========================================================= */
(function () {
  'use strict';

  var NAZWA = 'pfoto';
  var oznaczony = null;
  var pobrane = {};
  var czasomierz = null;

  function idProduktu(href) {
    var m = /(?:^|\/)produkt\.html\?(?:[^#]*&)?id=(\d+)/.exec(href || '');
    return m ? m[1] : null;
  }

  // adres danych strony, do której prowadzi link: /api/… serwera podglądu albo plik JSON kopii statycznej
  function adresDanych(a) {
    var url = adresApi(a);
    return url && window.AgroAPI ? window.AgroAPI.adres(url) : url;
  }

  function adresApi(a) {
    var href = a.getAttribute('href') || '';
    var id = idProduktu(href);
    if (id) return '/api/produkt/' + id;
    var m = /(?:^|\/)lista\.html\?([^#]*)/.exec(href);
    if (!m) return null;
    var p = new URLSearchParams(m[1]);
    if (p.get('kat')) return '/api/lista?kat=' + encodeURIComponent(p.get('kat')) + '&max=600';
    if (p.get('q')) return '/api/lista?q=' + encodeURIComponent(p.get('q').trim()) + '&max=600';
    if (p.get('typ')) return '/api/lista?typ=' + encodeURIComponent(p.get('typ')) + '&max=600';
    return null;
  }

  function rozgrzej(url) {
    if (!url || pobrane[url] || location.protocol === 'file:') return;
    pobrane[url] = 1;
    try { fetch(url, { credentials: 'same-origin' }).catch(function () { delete pobrane[url]; }); } catch (e) { /* nic */ }
  }

  function wyczysc() {
    if (oznaczony) { oznaczony.style.viewTransitionName = ''; oznaczony = null; }
  }

  // kliknięcie produktu: dane kafelka do podglądu karty + nazwa przejścia na zdjęciu
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || (a.target && a.target !== '_self')) return;
    wyczysc();
    var id = idProduktu(a.getAttribute('href'));
    if (!id) return;
    var karta = a.closest('.pcard, [data-karta]');
    var img = null, morf = true;
    if (karta) {
      img = karta.matches('[data-karta]') ? karta.querySelector('[data-karta-img]') : karta.querySelector('.pcard__media img');
    } else if (a.hasAttribute('data-deal-link')) {
      // „Produkt dnia” na stronie głównej: zdjęcie obraca się w 3D, więc bez przelotu – tylko podgląd na karcie
      img = document.querySelector('[data-deal-card] img');
      morf = false;
    }
    var nazwa = '';
    var naz = karta && karta.querySelector('.pcard__name, .sres__name');
    if (naz) nazwa = naz.textContent.trim();
    if (morf && img && img.complete && img.naturalWidth) {
      img.style.viewTransitionName = NAZWA;
      oznaczony = img;
    }
    try {
      sessionStorage.setItem('asn-karta', JSON.stringify({ id: id, img: img ? (img.currentSrc || img.src) : '', nazwa: nazwa }));
    } catch (err) { /* tryb prywatny – bez podglądu */ }
  });

  // dane z wyprzedzeniem: myszka (po krótkiej chwili), dotyk i klawiatura od razu
  document.addEventListener('pointerover', function (e) {
    if (e.pointerType !== 'mouse') return;
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var url = adresDanych(a);
    if (!url || pobrane[url]) return;
    clearTimeout(czasomierz);
    czasomierz = setTimeout(function () { rozgrzej(url); }, 80);
  }, { passive: true });
  document.addEventListener('touchstart', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (a) rozgrzej(adresDanych(a));
  }, { passive: true });
  document.addEventListener('focusin', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (a) rozgrzej(adresDanych(a));
  });

  // powrót przyciskiem „Wstecz” (strona z pamięci przeglądarki) – zdejmij starą nazwę przejścia
  window.addEventListener('pageshow', function (e) { if (e.persisted) wyczysc(); });
})();
