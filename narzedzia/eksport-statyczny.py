# -*- coding: utf-8 -*-
"""
Statyczna kopia strony (np. GitHub Pages) – działa bez naszego serwera (narzedzia/serwer.py).

    python narzedzia/eksport-statyczny.py <katalog_wyjściowy>
    python narzedzia/eksport-statyczny.py --sprawdz-dane      # czy js/dane.js nadaje się na stronę główną

Kopiuje strony, style, skrypty, czcionki i obrazy, a odpowiedzi API serwera podglądu zapisuje jako gotowe
pliki JSON – dokładnie to, co zwracają sklep.lista() i sklep.produkt():
    api/produkt/<id>.json      zamiast /api/produkt/<id>
    api/lista/kat-<id>.json    zamiast /api/lista?kat=<id>&max=600
    api/lista/typ-<typ>.json   zamiast /api/lista?typ=nowosci|promocje|bestsellery&max=600
    api/lista/wszystkie.json   wszystkie produkty + tekst do szukania „s” (wyszukiwarka działa w przeglądarce)
Strony dostają <html data-api="statyczne" data-api-stan="<czas eksportu>">: wtedy js/api.js czyta te pliki.

Kategorie: drzewo kategorii sklepu, DRZEWO z js/podstrona.js, POPULARNE_KAT z js/lista.js, linki lista.html?kat=
ze stron i skryptów, kategorie (z nadrzędnymi) każdego produktu i linki z opisów. Produkty: wszystko z tych list,
z js/dane.js i z linków. Do sklepu idą najwyżej 4 zapytania naraz, chwilowe błędy są ponawiane.
Pomija duże oryginały zdjęć (assets/produkty/*_1500.webp) i zdjęcia z sklep.BLOKADA_ZDJEC – chyba że strona
któregoś z nich używa.

Kod wyjścia 1 (i nic nie zostaje zapisane), gdy wyeksportuje się mniej niż 90% produktów albo kategorii,
mniej niż 50 produktów albo nie uda się któraś lista typ – GitHub Actions nie podmienia wtedy działającej strony.
Nic nie zmyśla: wszystkie dane pochodzą z publicznego API sklepu (narzedzia/sklep.py).
"""
import concurrent.futures as cf
import http.client
import json
import os
import re
import shutil
import sys
import threading
import time
import unicodedata
import urllib.error
import urllib.request
from datetime import datetime

TU = os.path.dirname(os.path.abspath(__file__))
V2 = os.path.dirname(TU)
sys.path.insert(0, TU)  # w GitHub Actions i przy „python -I” katalogu skryptu nie ma w sys.path
import sklep  # noqa: E402

NARAZ = 4               # najwyżej tyle zapytań do sklepu jednocześnie
PROBY = 3               # chwilowy błąd sklepu (429, 5xx, zerwane połączenie): kolejna próba po 3 i 6 s
PROG = 0.9              # mniej wyeksportowanych produktów albo kategorii = błąd, strona zostaje stara
MIN_PRODUKTOW = 50      # sklep ma ok. 350 produktów – mniej niż 50 to na pewno awaria, a nie prawdziwy stan
MAKS = 600              # produktów na liście – tyle, ile podaje serwer podglądu (max=600)
TYPY = ('bestsellery', 'promocje', 'nowosci')   # ta kolejność list = kolejność produktów w wszystkie.json
STRONY = ('index.html', 'produkt.html', 'lista.html')
KATALOGI = ('css', 'js', 'vendor', 'fonts', 'assets')
POMIN = {'__pycache__', 'Thumbs.db', 'desktop.ini'}
POLA_KARTY = tuple(sklep.karta({}))     # pola kafelka (id, nazwa, marka, …) – jak w listach

_naraz = threading.BoundedSemaphore(NARAZ)
_zamek = threading.Lock()
_odpowiedzi = {}        # adres -> Future: każdy adres sklepu pobierany raz na cały eksport
statystyka = {'zapytania': 0, 'ponowienia': 0}


# ---------------------------------------------------------------- zapytania do sklepu
def _pobierz(url):
    for proba in range(1, PROBY + 1):
        try:
            with _zamek:
                statystyka['zapytania'] += 1
            with _naraz:
                req = urllib.request.Request(url, headers=sklep.UA)
                with urllib.request.urlopen(req, timeout=30) as r:
                    tresc = r.read()
            return json.loads(tresc.decode('utf-8'))
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503, 504) or proba == PROBY:
                raise
        except (OSError, http.client.HTTPException, ValueError):
            if proba == PROBY:
                raise
        with _zamek:
            statystyka['ponowienia'] += 1
        time.sleep(3 * proba)


def pobierz_json(url, ttl=None):
    """Zamiast sklep.pobierz_json: limit zapytań naraz, ponowienia i pamięć na cały eksport (bez wygasania)."""
    with _zamek:
        f = _odpowiedzi.get(url)
        moje = f is None
        if moje:
            f = _odpowiedzi[url] = cf.Future()
    if moje:
        try:
            f.set_result(_pobierz(url))
        except Exception as e:
            f.set_exception(e)
    return f.result()


def opis_bledu(e):
    if isinstance(e, urllib.error.HTTPError):
        return f'HTTP {e.code}'
    if isinstance(e, urllib.error.URLError):
        return f'sieć: {e.reason}'
    return f'{type(e).__name__}: {e}'


# ---------------------------------------------------------------- pliki strony
def czytaj(sciezka):
    with open(sciezka, encoding='utf-8', newline='') as f:
        return f.read()


def zapisz(sciezka, tresc):
    os.makedirs(os.path.dirname(sciezka), exist_ok=True)
    with open(sciezka, 'w', encoding='utf-8', newline='') as f:
        f.write(tresc)


def zapisz_json(sciezka, dane):
    zapisz(sciezka, json.dumps(dane, ensure_ascii=False, separators=(',', ':')))


def pliki_tekstowe():
    """Strony, skrypty i style – tu szukamy linków do podstron i użytych zdjęć."""
    out = [os.path.join(V2, s) for s in STRONY]
    for kat, kon in (('js', '.js'), ('css', '.css')):
        k = os.path.join(V2, kat)
        if os.path.isdir(k):
            out += [os.path.join(k, n) for n in sorted(os.listdir(k)) if n.endswith(kon)]
    return [p for p in out if os.path.isfile(p)]


def odnosniki(tekst):
    """Linki do naszych podstron: (kategorie, produkty)."""
    return re.findall(r'lista\.html\?kat=(\d+)', tekst), re.findall(r'produkt\.html\?id=(\d+)', tekst)


def kategorie_ze_skryptow():
    """Kategorie wpisane w skryptach liczbami: DRZEWO (js/podstrona.js) i POPULARNE_KAT (js/lista.js)."""
    out = []
    for plik, stala in (('podstrona.js', 'DRZEWO'), ('lista.js', 'POPULARNE_KAT')):
        try:
            s = czytaj(os.path.join(V2, 'js', plik))
        except OSError:
            continue
        m = re.search(r'\b%s\s*=\s*\[(.*?)\];' % stala, s, re.S)
        if not m:
            print(f'  uwaga: nie ma {stala} w js/{plik}')
            continue
        out += [a or b for a, b in re.findall(r'\bid:\s*(\d+)|\[(\d+),\s*[\'"]', m.group(1))]
    return out


def dane_strony_glownej():
    """js/dane.js (aktualizuj-dane.py) -> słownik albo None."""
    try:
        s = czytaj(os.path.join(V2, 'js', 'dane.js'))
        m = re.search(r'window\.ASN_DANE\s*=\s*', s)
        return json.loads(s[m.end():].strip().rstrip(';'))
    except (OSError, ValueError, AttributeError):
        return None


def produkty_z_danych(d):
    if not isinstance(d, dict):
        return []
    lista = [d.get('produktDnia')] + list(d.get('bestsellery') or []) + list(d.get('nowosci') or [])
    return [p for p in lista if isinstance(p, dict)]


def sprawdz_dane():
    """Czy js/dane.js po aktualizuj-dane.py nadaje się na stronę główną (CI: inaczej zostaje wersja z repo)."""
    d = dane_strony_glownej()
    bledy = []
    if d is None:
        bledy.append('js/dane.js nie daje się odczytać')
    else:
        pd = d.get('produktDnia')
        if not (isinstance(pd, dict) and pd.get('id') and pd.get('nazwa') and pd.get('zdjecia')):
            bledy.append('brak produktu dnia (id, nazwa, zdjęcia)')
        if not d.get('bestsellery'):
            bledy.append('brak bestsellerów')
        for p in produkty_z_danych(d):
            if not (str(p.get('id', '')).isdigit() and p.get('nazwa')):
                bledy.append(f'produkt bez id albo nazwy: {str(p)[:80]}')
        for a in sorted(set(re.findall(r'assets/[\w./-]+', czytaj(os.path.join(V2, 'js', 'dane.js'))))):
            if not os.path.isfile(os.path.join(V2, a)):
                bledy.append(f'brak pliku {a}')
    if bledy:
        print('js/dane.js NIE nadaje się na stronę:\n  ' + '\n  '.join(bledy))
        return 1
    print(f'js/dane.js w porządku: produkt dnia {d["produktDnia"]["id"]}, bestsellery {len(d["bestsellery"])}, '
          f'nowości {len(d.get("nowosci") or [])} (stan na {d.get("aktualizacja")})')
    return 0


def normuj(s):
    """Tekst do szukania – tak samo jak normuj() w js/api.js: małe litery, bez polskich znaków, pojedyncze spacje."""
    s = unicodedata.normalize('NFD', str(s or '').lower())
    s = re.sub('[̀-ͯ]', '', s).replace('ł', 'l')
    return re.sub(r'\s+', ' ', s).strip()


def teraz():
    try:
        from zoneinfo import ZoneInfo
        return datetime.now(ZoneInfo('Europe/Warsaw'))
    except Exception:  # Windows bez bazy stref czasowych – czas tego komputera
        return datetime.now()


# ---------------------------------------------------------------- dane ze sklepu
def zbierz():
    wyniki = {'typ': {}, 'kat': {}, 'prod': {}}
    bledy = {'typ': {}, 'kat': {}, 'prod': {}}
    wymagane = {'kat': set(), 'prod': set()}     # z drzewa, stron, skryptów, list i produktów
    z_opisow = {'kat': set(), 'prod': set()}     # tylko z linków w opisach – mogą prowadzić do usuniętych
    kolejnosc_kat = []                           # drzewo sklepu, potem kategorie znalezione po drodze
    zlecone = set()
    w_toku = {}
    ex = cf.ThreadPoolExecutor(NARAZ * 2)        # wątki czekają głównie na semafor – zapytań i tak najwyżej NARAZ

    def zlec(rodzaj, id_):
        if (rodzaj, id_) in zlecone:
            return
        zlecone.add((rodzaj, id_))
        if rodzaj == 'typ':
            f = ex.submit(sklep.lista, typ=id_, maks=MAKS)
        elif rodzaj == 'kat':
            f = ex.submit(sklep.lista, kat=id_, maks=MAKS)
        else:
            f = ex.submit(sklep.produkt, id_)
        w_toku[f] = (rodzaj, id_)

    def dodaj(rodzaj, id_, wymagany=True):
        id_ = str(id_ if id_ is not None else '').strip()
        if not id_.isdigit() or int(id_) == 0:
            return
        id_ = str(int(id_))
        (wymagane if wymagany else z_opisow)[rodzaj].add(id_)
        if rodzaj == 'kat' and id_ not in kolejnosc_kat:
            kolejnosc_kat.append(id_)
        zlec(rodzaj, id_)

    def z_opisu(html):
        kat, prod = odnosniki(html or '')
        for k in kat:
            dodaj('kat', k, False)
        for p in prod:
            dodaj('prod', p, False)

    # 1. drzewo kategorii sklepu (wszystkie kategorie), potem kategorie i produkty ze stron i skryptów
    try:
        def po_drzewie(galezie):
            for g in galezie or []:
                dodaj('kat', g.get('id'))
                po_drzewie(g.get('children'))
        po_drzewie(pobierz_json(f'{sklep.API}/categories/tree'))
    except Exception as e:
        print(f'  UWAGA: drzewo kategorii sklepu niedostępne ({opis_bledu(e)}) – kategorie tylko ze strony i produktów')
    for t in TYPY:
        zlec('typ', t)
    for k in kategorie_ze_skryptow():
        dodaj('kat', k)
    for plik in pliki_tekstowe():
        kat, prod = odnosniki(czytaj(plik))
        for k in kat:
            dodaj('kat', k)
        for p in prod:
            dodaj('prod', p)
    for p in produkty_z_danych(dane_strony_glownej()):
        dodaj('prod', p.get('id'))

    # 2. listy i produkty, aż przestaną się pojawiać nowe (kategorie produktów, linki z opisów)
    gotowych = 0
    while w_toku:
        gotowe, _ = cf.wait(list(w_toku), return_when=cf.FIRST_COMPLETED)
        for f in gotowe:
            rodzaj, id_ = w_toku.pop(f)
            gotowych += 1
            if gotowych % 100 == 0:
                print(f'  … {gotowych} gotowe, w kolejce {len(w_toku)}', flush=True)
            try:
                d = f.result()
            except Exception as e:
                bledy[rodzaj][id_] = opis_bledu(e)
                continue
            wyniki[rodzaj][id_] = d
            if rodzaj in ('typ', 'kat'):
                for p in d.get('produkty') or []:
                    dodaj('prod', p.get('id'))
            if rodzaj == 'kat':
                for s in d.get('sciezka') or []:
                    dodaj('kat', s.get('id'))
                if d.get('rodzic'):
                    dodaj('kat', d['rodzic'].get('id'))
                z_opisu(d.get('opis'))
            if rodzaj == 'prod':
                dodaj('kat', d.get('kategoriaId'))
                for s in d.get('sciezka') or []:
                    dodaj('kat', s.get('id'))
                z_opisu(d.get('opis'))
    ex.shutdown()
    return wyniki, bledy, wymagane, z_opisow, kolejnosc_kat


def spis(wyniki, kolejnosc_kat):
    """api/lista/wszystkie.json: kafelki wszystkich produktów + „s” (nazwa, marka, kategoria, kod, EAN).
    Kolejność: bestsellery, promocje, nowości, potem kategorie jak w drzewie sklepu (części na końcu)."""
    karty = {}
    for d in [wyniki['typ'].get(t) for t in TYPY] + [wyniki['kat'].get(k) for k in kolejnosc_kat]:
        for p in (d or {}).get('produkty') or []:
            karty.setdefault(str(p.get('id')), p)
    for pid in sorted(wyniki['prod'], key=int):           # produkty spoza list (js/dane.js, linki)
        if pid not in karty:
            karty[pid] = {k: wyniki['prod'][pid].get(k) for k in POLA_KARTY}
    out = []
    for pid, k in karty.items():
        p = wyniki['prod'].get(pid) or {}
        karta = dict(k)
        karta['s'] = normuj(' '.join(str(x or '') for x in (k.get('nazwa'), k.get('marka'), k.get('kategoria'),
                                                             p.get('kod'), p.get('ean'))))
        out.append(karta)
    return out


# ---------------------------------------------------------------- kopia strony
def katalog_wyjsciowy(cel):
    cel = os.path.abspath(cel)
    c, v = os.path.normcase(cel), os.path.normcase(os.path.abspath(V2))
    if c == v or v.startswith(c.rstrip(os.sep) + os.sep):
        sys.exit('Katalog wyjściowy nie może być katalogiem strony ani katalogiem nad nim')
    if any(c.startswith(os.path.normcase(os.path.join(V2, k)) + os.sep) for k in KATALOGI + ('narzedzia',)):
        sys.exit('Katalog wyjściowy nie może leżeć w katalogu kopiowanym na stronę')
    if os.path.exists(cel) and os.listdir(cel):
        if not (os.path.isfile(os.path.join(cel, '.nojekyll'))
                and os.path.isfile(os.path.join(cel, 'api', 'lista', 'wszystkie.json'))):
            sys.exit(f'{cel} nie jest pusty i nie wygląda na poprzedni eksport – nie usuwam go')
    return cel


def kopiuj_strone(cel, stan):
    uzyte = set()
    for p in pliki_tekstowe():
        uzyte |= set(re.findall(r'assets/produkty/([\w.-]+)', czytaj(p)))
    pominiete = []

    def ignoruj(katalog, nazwy):
        rel = os.path.relpath(katalog, V2).replace(os.sep, '/')
        out = set()
        for n in nazwy:
            if n in POMIN or n.startswith('.') or n.endswith('.pyc'):
                out.add(n)
            elif rel == 'assets/produkty' and n not in uzyte:
                m = re.fullmatch(r'(\d+)_(\d+)\.webp', n)
                if m and (m.group(2) == '1500' or m.group(1) in sklep.BLOKADA_ZDJEC):
                    out.add(n)
                    pominiete.append(n)
        return out

    for k in KATALOGI:
        shutil.copytree(os.path.join(V2, k), os.path.join(cel, k), ignore=ignoruj)
    for s in STRONY:
        t = czytaj(os.path.join(V2, s))
        m = re.search(r'<html\b[^>]*>', t)
        if not m:
            sys.exit(f'{s}: brak znacznika <html> – nie da się włączyć trybu statycznego')
        tag = re.sub(r'\s+data-api(?:-stan)?="[^"]*"', '', m.group(0))
        tag = tag[:-1].rstrip() + f' data-api="statyczne" data-api-stan="{stan}">'
        zapisz(os.path.join(cel, s), t[:m.start()] + tag + t[m.end():])
    zapisz(os.path.join(cel, '.nojekyll'), '')
    # robots.txt działa tylko w katalogu głównym domeny – noindex w <head> stron zostaje główną ochroną
    zapisz(os.path.join(cel, 'robots.txt'), 'User-agent: *\nDisallow: /\n')
    return pominiete


def rozmiar(katalog):
    n = b = 0
    for r, _, pliki in os.walk(katalog):
        for p in pliki:
            n += 1
            b += os.path.getsize(os.path.join(r, p))
    return n, b


def mb(b):
    return f'{b / 1048576:.1f} MB'


# ---------------------------------------------------------------- start
def main():
    sys.stdout.reconfigure(encoding='utf-8')
    sys.stderr.reconfigure(encoding='utf-8')
    if sys.argv[1:] == ['--sprawdz-dane']:
        sys.exit(sprawdz_dane())
    if len(sys.argv) != 2 or sys.argv[1].startswith('-'):
        sys.exit(__doc__)
    cel = katalog_wyjsciowy(sys.argv[1])
    sklep.pobierz_json = pobierz_json           # sklep.lista/produkt/sciezka pytają sklep przez nasz limit
    t0 = time.time()
    stan = teraz().strftime('%d.%m.%Y %H:%M')
    print(f'Eksport danych ze sklepu {sklep.SKLEP} (stan na {stan}) …', flush=True)

    wyniki, bledy, wymagane, z_opisow, kolejnosc_kat = zbierz()

    problemy = []
    udzialy = {}
    for rodzaj, nazwa in (('prod', 'produktów'), ('kat', 'kategorii')):
        w = wymagane[rodzaj]
        ok = sum(1 for i in w if i in wyniki[rodzaj])
        udzialy[rodzaj] = (ok, len(w))
        if not w or ok < PROG * len(w):
            problemy.append(f'wyeksportowano {ok} z {len(w)} {nazwa} (potrzeba co najmniej {PROG:.0%})')
    if udzialy['prod'][0] < MIN_PRODUKTOW:
        problemy.append(f'tylko {udzialy["prod"][0]} produktów (spodziewane ok. 350, minimum {MIN_PRODUKTOW})')
    for t in TYPY:
        if t not in wyniki['typ']:
            problemy.append(f'lista typ={t}: {bledy["typ"].get(t, "brak")}')
    for rodzaj, nazwa in (('prod', 'produkty'), ('kat', 'kategorie')):
        zle = sorted((i for i in bledy[rodzaj] if i in wymagane[rodzaj]), key=int)
        if zle:
            print(f'  nieudane {nazwa} ({len(zle)}): ' + ', '.join(f'{i} ({bledy[rodzaj][i]})' for i in zle[:15])
                  + (' …' if len(zle) > 15 else ''))
    if problemy:
        print('BŁĄD – nic nie zapisano, strona zostaje bez zmian:\n  ' + '\n  '.join(problemy))
        sys.exit(1)

    # 3. zapis: najpierw cała strona, potem dane
    if os.path.exists(cel):
        shutil.rmtree(cel)
    os.makedirs(cel)
    pominiete = kopiuj_strone(cel, stan)
    api = os.path.join(cel, 'api')
    for t, d in wyniki['typ'].items():
        zapisz_json(os.path.join(api, 'lista', f'typ-{t}.json'), d)
    for k, d in wyniki['kat'].items():
        zapisz_json(os.path.join(api, 'lista', f'kat-{k}.json'), d)
    for p, d in wyniki['prod'].items():
        zapisz_json(os.path.join(api, 'produkt', f'{p}.json'), d)
    wszystkie = spis(wyniki, kolejnosc_kat)
    zapisz_json(os.path.join(api, 'lista', 'wszystkie.json'), {'produkty': wszystkie})

    martwe = {r: sorted(z_opisow[r] - wymagane[r] - set(wyniki[r]), key=int) for r in ('prod', 'kat')}
    n_api, b_api = rozmiar(api)
    n_all, b_all = rozmiar(cel)
    print(f'Gotowe w {time.time() - t0:.0f} s -> {cel}')
    print(f'  produkty:  {udzialy["prod"][0]} z {udzialy["prod"][1]}'
          f' (+ {len(set(wyniki["prod"]) - wymagane["prod"])} z linków w opisach) · w wyszukiwarce {len(wszystkie)}')
    print(f'  kategorie: {udzialy["kat"][0]} z {udzialy["kat"][1]}'
          f' (+ {len(set(wyniki["kat"]) - wymagane["kat"])} z linków w opisach)')
    print('  listy:     ' + ' · '.join(f'{t} {len(wyniki["typ"][t].get("produkty") or [])}' for t in TYPY))
    if martwe['prod'] or martwe['kat']:
        print(f'  martwe linki w opisach (sklep ich nie ma): produkty {martwe["prod"] or "-"}, kategorie {martwe["kat"] or "-"}')
    print(f'  zapytania do sklepu: {statystyka["zapytania"]} (ponowienia: {statystyka["ponowienia"]})')
    print(f'  pominięte zdjęcia: {len(pominiete)} (oryginały 1500 px i zablokowane)')
    print(f'  rozmiar: dane {mb(b_api)} ({n_api} plików), cała strona {mb(b_all)} ({n_all} plików)')


if __name__ == '__main__':
    main()
