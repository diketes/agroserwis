# -*- coding: utf-8 -*-
"""
Buduje podstrony produkt.html i lista.html z szablonów (narzedzia/szablony/),
biorąc pasek, nagłówek, menu, wyszukiwarkę i stopkę z index.html – wszędzie wyglądają tak samo.

Przy okazji przepina linki strony głównej ze sklepu na nasze podstrony:
  /pl/c/<nazwa>/<id>           -> lista.html?kat=<id>
  /pl/searchquery/<fraza>/...  -> lista.html?q=<fraza>
  /pl/new, /pl/promotions      -> lista.html?typ=nowosci | promocje
Koszyk, konto, regulamin, kontakt i inne strony informacyjne zostają w sklepie.

Uruchom po każdej zmianie nagłówka albo stopki w index.html:
  python narzedzia\\zbuduj-podstrony.py
"""
import os
import re
import sys
import urllib.parse

V2 = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX = os.path.join(V2, 'index.html')
SZABLONY = os.path.join(V2, 'narzedzia', 'szablony')

START = '''<script>
  /* klasa js; po przejściu z innej strony podglądu bez ekranu ładowania – płynne przejście robi przeglądarka */
  (function (h) {
    h.classList.add('js');
    try { if (document.referrer && new URL(document.referrer).origin === location.origin) h.classList.add('z-wewnatrz'); } catch (e) { /* nic */ }
    setTimeout(function () { h.classList.add('loader-off'); }, 9000);
  })(document.documentElement);
</script>'''

STARY_START = ("<script>document.documentElement.classList.add('js');"
               "setTimeout(function(){document.documentElement.classList.add('loader-off');},9000);</script>")

STARA_PODPOWIEDZ = '<p class="search__hint">Enter przenosi do wyszukiwarki sklepu agroserwisnysa.pl</p>'
NOWA_PODPOWIEDZ = ('<div class="search__results" data-search-results data-lenis-prevent hidden></div>\n'
                   '  <p class="search__hint">Nazwa, marka albo model · Enter pokazuje wszystkie wyniki</p>')


def czytaj(sciezka):
    with open(sciezka, encoding='utf-8', newline='') as f:
        return f.read()


def zapisz(sciezka, tresc):
    with open(sciezka, 'w', encoding='utf-8', newline='') as f:
        f.write(tresc)


def przepnij(s):
    """Linki do kategorii, wyszukiwarki, nowości i promocji sklepu -> nasze podstrony."""
    s = re.sub(r'https://agroserwisnysa\.pl/pl/c/[^"/]+/(\d+)', r'lista.html?kat=\1', s)

    def fraza(m):
        return 'lista.html?q=' + urllib.parse.quote(urllib.parse.unquote(m.group(1)))
    s = re.sub(r'https://agroserwisnysa\.pl/pl/searchquery/([^/"]+)/1/full/5(?:\?url=[^"]*)?', fraza, s)
    s = s.replace('"https://agroserwisnysa.pl/pl/new"', '"lista.html?typ=nowosci"')
    s = s.replace('"https://agroserwisnysa.pl/pl/promotions"', '"lista.html?typ=promocje"')
    return s


def na_podstrone(fragment):
    """Kotwice strony głównej (#kategorie…) -> index.html#kategorie, logo -> index.html."""
    fragment = re.sub(r'(<a\b[^>]*?\bhref=")#start(")', r'\1index.html\2', fragment)
    fragment = re.sub(r'(<a\b[^>]*?\bhref=")#(?!tresc")([\w-]+)(")', r'\1index.html#\2\3', fragment)
    return fragment.replace('Agroserwis Nysa – na górę strony', 'Agroserwis Nysa – strona główna')


def main():
    s = czytaj(INDEX)
    przed = s
    s = przepnij(s)
    s = s.replace(STARY_START, START)
    if STARA_PODPOWIEDZ in s:
        s = s.replace(STARA_PODPOWIEDZ, NOWA_PODPOWIEDZ)
    if 'js/przejscia.js' not in s:
        s = s.replace('<script src="js/app.js" defer></script>',
                      '<script src="js/przejscia.js" defer></script>\n'
                      '<script src="js/szukajka.js" defer></script>\n'
                      '<script src="js/app.js" defer></script>')
    if s != przed:
        zapisz(INDEX, s)
        print('index.html: linki przepięte na podstrony')

    zostaly = sorted(set(re.findall(r'https://agroserwisnysa\.pl/[^"]*', s)))
    print('W sklepie zostają:', ', '.join(u.replace('https://agroserwisnysa.pl', '') for u in zostaly))

    sprite = re.search(r'<svg width="0" height="0".*?</svg>', s, re.S).group(0)
    gora = na_podstrone(s[s.index('<a class="skip"'):s.index('<main id="tresc">')].rstrip())
    dol = na_podstrone(s[s.index('</main>') + len('</main>'):s.index('</body>')].strip())

    for nazwa in ('produkt.html', 'lista.html'):
        t = czytaj(os.path.join(SZABLONY, nazwa))
        for znacznik in ('{{START}}', '{{SPRITE}}', '{{GORA}}', '{{DOL}}'):
            if znacznik not in t:
                sys.exit(f'Szablon {nazwa}: brak {znacznik}')
        out = (t.replace('{{START}}', START).replace('{{SPRITE}}', sprite)
                .replace('{{GORA}}', gora).replace('{{DOL}}', dol))
        out = out.replace('<!DOCTYPE html>', '<!DOCTYPE html>\n<!-- Wygenerowane przez narzedzia/zbuduj-podstrony.py '
                          f'z narzedzia/szablony/{nazwa} i index.html – zmieniaj szablon, nie ten plik. -->', 1)
        zapisz(os.path.join(V2, nazwa), out)
        print(f'{nazwa}: zbudowane')


if __name__ == '__main__':
    main()
