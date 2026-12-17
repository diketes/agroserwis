/* =========================================================
   Agroserwis Nysa – skąd strony biorą dane produktów (wszystkie strony): window.AgroAPI.
   - Podgląd (uruchom.bat) i serwer w internecie: zapytania /api/… do narzedzia/serwer.py,
     który czyta dane na żywo ze sklepu (narzedzia/sklep.py).
   - Kopia statyczna, np. GitHub Pages: <html data-api="statyczne"> (wstawia je
     narzedzia/eksport-statyczny.py) – gotowe pliki JSON obok stron, bez naszego serwera:
       /api/produkt/<id>         -> api/produkt/<id>.json
       /api/lista?kat=<id>       -> api/lista/kat-<id>.json
       /api/lista?typ=<typ>      -> api/lista/typ-<typ>.json
       /api/lista?q=<fraza>      -> wyszukiwanie w przeglądarce w api/lista/wszystkie.json
     Adresy plików są względne – strona może leżeć w podkatalogu (np. /agroserwis/).
   AgroAPI.get(sciezka, { signal }) – obietnica z danymi w tym samym kształcie co odpowiedź serwera,
   AgroAPI.adres(sciezka) – adres, który naprawdę zostanie pobrany (rozgrzewanie w js/przejscia.js),
   AgroAPI.stan – w kopii statycznej data i godzina eksportu danych („17.12.2026 06:05”), inaczej ''.
   ========================================================= */
(function () {
  'use strict';

  var html = document.documentElement;
  var STATYCZNE = html.getAttribute('data-api') === 'statyczne';
  var SKLEP = 'https://agroserwisnysa.pl';
  var TYPY = { nowosci: 1, promocje: 1, bestsellery: 1 };
  var WSZYSTKIE = 'api/lista/wszystkie.json';
  var Z_PLIKU = 'Strona otwarta z pliku – uruchom podgląd przez uruchom.bat, wtedy produkty wczytają się ze sklepu.';
  var Z_PLIKU_KOPIA = 'Strona otwarta z pliku – produkty wczytają się, gdy otworzysz ją z serwera (adres http lub https).';
  var BRAK_SIECI = 'Brak połączenia z internetem – sprawdź połączenie i odśwież stronę.';

  function wlasne(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function kopia(o) {
    var w = {};
    for (var k in o) if (wlasne(o, k)) w[k] = o[k];
    return w;
  }
  function przerwane(sygnal) { return !!(sygnal && sygnal.aborted); }
  function bladPrzerwania() {
    try { return new DOMException('Przerwano pobieranie', 'AbortError'); } catch (e) {
      var b = new Error('Przerwano pobieranie');
      b.name = 'AbortError';
      return b;
    }
  }

  /* ---------------------------------------------------------
     Na żywo: serwer podglądu (tak samo jak dawne api() w js/podstrona.js)
     --------------------------------------------------------- */
  function naZywo(sciezka, sygnal) {
    if (location.protocol === 'file:') return Promise.reject(new Error(Z_PLIKU));
    var opcje = { headers: { Accept: 'application/json' } };
    if (sygnal) opcje.signal = sygnal;
    return fetch(sciezka, opcje).then(
      function (r) {
        return r.json().catch(function () {
          if (przerwane(sygnal)) throw bladPrzerwania();
          return {};
        }).then(function (d) {
          if (!r.ok) throw new Error((d && d.blad) || 'Serwer podglądu odpowiedział błędem ' + r.status + '.');
          return d;
        });
      },
      function () {
        if (przerwane(sygnal)) throw bladPrzerwania();
        throw new Error('Brak połączenia z serwerem podglądu – sprawdź, czy działa uruchom.bat.');
      }
    );
  }

  /* ---------------------------------------------------------
     Kopia statyczna: gotowe pliki JSON
     --------------------------------------------------------- */
  // '/api/lista?kat=126&max=600' -> który plik pobrać i ile produktów zostawić (reguły jak w narzedzia/serwer.py)
  function rozbierz(sciezka) {
    var s = String(sciezka == null ? '' : sciezka).split('#')[0];
    var i = s.indexOf('?');
    var droga = i < 0 ? s : s.slice(0, i);
    var par = new URLSearchParams(i < 0 ? '' : s.slice(i + 1));
    var m = /^\/api\/produkt\/(\d{1,7})$/.exec(droga);
    if (m) return { plik: 'api/produkt/' + parseInt(m[1], 10) + '.json', brak: 'Nie ma takiego produktu w sklepie' };
    if (droga !== '/api/lista') return { blad: 'Nie ma takiego adresu' };
    var max = par.get('max') || '';
    var maks = /^\d+$/.test(max) ? parseInt(max, 10) : 0;
    maks = Math.max(1, Math.min(maks || 300, 600));
    var kat = par.get('kat') || '', q = par.get('q') || '', typ = par.get('typ') || '';
    if (kat) {
      if (!/^\d+$/.test(kat)) return { blad: 'Zły numer kategorii' };
      return { plik: 'api/lista/kat-' + parseInt(kat, 10) + '.json', maks: maks, brak: 'Nie ma takiej kategorii w sklepie' };
    }
    if (q) return { plik: WSZYSTKIE, maks: maks, q: q };
    if (wlasne(TYPY, typ)) return { plik: 'api/lista/typ-' + typ + '.json', maks: maks, brak: 'Tej listy produktów nie ma w kopii strony' };
    return { blad: 'Podaj kategorię, frazę albo rodzaj listy' };
  }

  function plik(adres, sygnal, brak) {
    if (location.protocol === 'file:') return Promise.reject(new Error(Z_PLIKU_KOPIA));
    var opcje = { headers: { Accept: 'application/json' } };
    if (sygnal) opcje.signal = sygnal;
    return fetch(adres, opcje).then(
      function (r) {
        if (r.status === 404 && brak) throw new Error(brak);
        if (!r.ok) throw new Error('Nie udało się wczytać danych (błąd ' + r.status + ') – odśwież stronę za chwilę.');
        return r.json().catch(function () {
          if (przerwane(sygnal)) throw bladPrzerwania();
          throw new Error('Nie udało się odczytać danych – odśwież stronę za chwilę.');
        });
      },
      function () {
        if (przerwane(sygnal)) throw bladPrzerwania();
        throw new Error(BRAK_SIECI);
      }
    );
  }

  // lista z pliku -> najwyżej „max” produktów; „liczba” zostaje z pliku (jak na serwerze: liczba w sklepie)
  function przytnij(d, maks) {
    var w = kopia(d || {});
    w.produkty = ((d && d.produkty) || []).slice(0, maks);
    return w;
  }

  /* ---------------------------------------------------------
     Wyszukiwarka w przeglądarce (kopia statyczna)
     --------------------------------------------------------- */
  // małe litery, bez polskich znaków, pojedyncze spacje – pole „s” w wszystkie.json
  // przygotowuje tak samo narzedzia/eksport-statyczny.py (normuj)
  function normuj(s) {
    s = String(s == null ? '' : s).toLowerCase();
    if (s.normalize) s = s.normalize('NFD').replace(/[̀-ͯ]/g, '');
    return s.replace(/ł/g, 'l').replace(/\s+/g, ' ').trim();
  }

  // urllib.parse.quote(q) z sklep.py: litery, cyfry, „_.-~” i „/” zostają, reszta jako %XX (UTF-8)
  function jakPython(s) {
    return encodeURIComponent(s).replace(/%2F/g, '/').replace(/[!'()*]/g, function (c) {
      return '%' + c.charCodeAt(0).toString(16).toUpperCase();
    });
  }

  // spis wszystkich produktów: pobierany raz, potem obietnica czeka w pamięci
  var baza = null;
  function wszystkie() {
    if (!baza) {
      baza = plik(WSZYSTKIE, null, 'Wyszukiwarka jest chwilowo niedostępna').then(function (d) {
        return ((d && d.produkty) || []).map(function (p) {
          var karta = kopia(p);
          delete karta.s;
          return { karta: karta, s: String(p.s || ''), nazwa: normuj(p.nazwa) };
        });
      });
      // po błędzie (np. chwilowy brak sieci) następne wyszukiwanie spróbuje pobrać spis jeszcze raz
      baza.catch(function () { baza = null; });
    }
    return baza;
  }

  // końcówki odmiany (bez polskich znaków), najdłuższe najpierw: „kosiarki”, „kosiarka” -> „kosiark”,
  // „spalinowe” -> „spalinow”. Słowa krótsze niż 5 liter i rdzenie krótsze niż 4 litery zostają bez zmian.
  var KONCOWKI = ['ami', 'ach', 'ego', 'emu', 'owi', 'ych', 'ymi', 'imi', 'iej', 'om', 'ow', 'ej', 'ie', 'a', 'e', 'i', 'o', 'u', 'y'];
  function rdzen(w) {
    if (w.length < 5) return w;
    for (var i = 0; i < KONCOWKI.length; i++) {
      var k = KONCOWKI[i];
      if (w.length - k.length >= 4 && w.slice(-k.length) === k) return w.slice(0, -k.length);
    }
    return w;
  }
  function maWszystkie(s, slowa) {
    for (var i = 0; i < slowa.length; i++) if (s.indexOf(slowa[i]) < 0) return false;
    return true;
  }

  // jak sklep.lista(q=…): pasuje produkt, który ma wszystkie słowa frazy (w nazwie, marce, kategorii,
  // kodzie albo EAN). Kolejność: cała fraza w nazwie, potem reszta z wszystkimi słowami, na końcu
  // produkty z innymi formami tych słów (sklep też je znajduje: „pilarka” -> „do pilarki”) – w kolejności spisu
  function szukaj(qSurowe, maks) {
    var q = String(qSurowe).replace(/\s+/g, ' ').trim().slice(0, 80);
    var fraza = normuj(q);
    var slowa = fraza ? fraza.split(' ') : [];
    var rdzenie = slowa.map(rdzen);
    return wszystkie().then(function (lista) {
      var wNazwie = [], reszta = [], odmiana = [];
      if (slowa.length) {
        lista.forEach(function (p) {
          if (maWszystkie(p.s, slowa)) (p.nazwa.indexOf(fraza) >= 0 ? wNazwie : reszta).push(p);
          else if (maWszystkie(p.s, rdzenie)) odmiana.push(p);
        });
      }
      var wynik = wNazwie.concat(reszta, odmiana);
      return {
        rodzaj: 'szukaj', tytul: q, opis: '', rodzic: null,
        link: SKLEP + '/pl/searchquery/' + jakPython(q) + '/1/full/5',
        liczba: wynik.length,
        produkty: wynik.slice(0, maks).map(function (p) { return kopia(p.karta); }),
      };
    });
  }

  // wspólny spis pobiera się bez przerywania – przerwane zostaje tylko to jedno wyszukiwanie
  function przerwij(obietnica, sygnal) {
    if (!sygnal) return obietnica;
    return new Promise(function (ok, zle) {
      function stop() { zle(bladPrzerwania()); }
      if (sygnal.aborted) stop();
      else sygnal.addEventListener('abort', stop);
      obietnica.then(
        function (v) { sygnal.removeEventListener('abort', stop); ok(v); },
        function (e) { sygnal.removeEventListener('abort', stop); zle(e); }
      );
    });
  }

  function zPlikow(sciezka, sygnal) {
    var z = rozbierz(sciezka);
    if (z.blad) return Promise.reject(new Error(z.blad));
    if (z.q !== undefined) {
      if (location.protocol === 'file:') return Promise.reject(new Error(Z_PLIKU_KOPIA));
      return przerwij(szukaj(z.q, z.maks), sygnal);
    }
    return plik(z.plik, sygnal, z.brak).then(function (d) { return z.maks ? przytnij(d, z.maks) : d; });
  }

  window.AgroAPI = {
    statyczne: STATYCZNE,
    stan: STATYCZNE ? html.getAttribute('data-api-stan') || '' : '',
    adres: function (sciezka) {
      if (!STATYCZNE) return sciezka;
      var z = rozbierz(sciezka);
      return z.blad ? null : z.plik;
    },
    get: function (sciezka, opcje) {
      var sygnal = (opcje && opcje.signal) || null;
      try {
        return STATYCZNE ? zPlikow(sciezka, sygnal) : naZywo(sciezka, sygnal);
      } catch (err) {
        return Promise.reject(err);
      }
    },
  };
})();
