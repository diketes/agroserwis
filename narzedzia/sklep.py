# -*- coding: utf-8 -*-
"""
Dane sklepu agroserwisnysa.pl dla podglądu nowej strony.

Korzysta z publicznego API sklepu (to samo, z którego korzysta sam sklep):
  /webapi/front/pl_PL/products/PLN/<id>                 – produkt (ceny, zdjęcia, opis)
  /webapi/front/pl_PL/categories/<id>                   – kategoria (nazwa, opis, rodzic)
  /webapi/front/pl_PL/categories/<id>/products/PLN      – produkty kategorii (?limit=&page=)
  /webapi/front/pl_PL/products/PLN/search/<fraza>       – wyszukiwarka
  /webapi/front/pl_PL/products/PLN/news|promotions|bestsellers

Nic nie zmyśla: każda wartość pochodzi z odpowiedzi sklepu. Wyniki są trzymane
w pamięci przez kilka minut, żeby nie odpytywać sklepu przy każdym kliknięciu.
Używają go: narzedzia/serwer.py (adresy /api/...) i narzedzia/aktualizuj-dane.py.
"""
import concurrent.futures as cf
import html as H
import json
import re
import threading
import time
import urllib.parse
import urllib.request
from html.parser import HTMLParser

SKLEP = 'https://agroserwisnysa.pl'
API = SKLEP + '/webapi/front/pl_PL'
UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
                    '(KHTML, like Gecko) Chrome/131.0 Safari/537.36',
      'Accept': 'application/json'}

# Zdjęcia, których strona nie pokazuje (16.12.2026: „na jednym zdjęciu przebija się jakiś mercedes”).
# 15209 – myjka 1800W przed Mercedesem klasy E, 18694 – myjka 1600W przed Mercedesem klasy G,
# 18619 – nagrzewnica Webasto, w tle bus (Sprinter).
BLOKADA_ZDJEC = {'15209', '18694', '18619'}
# Zdjęcia z samochodem na pierwszym planie (mycie auta, auto w garażu, agregat w bagażniku) – zostają
# w galerii produktu, ale nie trafiają na kafelek jako drugie zdjęcie (to widać po najechaniu myszką).
NIE_NA_KAFELEK = {'18695', '18697', '18702', '12985', '13012', '13017', '15213', '12989', '12990', '13010',
                  '13011', '13031', '13033', '18628', '18632', '18517', '18552', '18564', '18595', '18686',
                  '17226', '17468', '18057', '17227'}
# Obrazy wklejone w opisy produktów (userdata/public/assets/…), których strona nie pokazuje: markowe auta
# jako tło (Mercedes, supersamochody, wyścigówki). Ścieżka po /assets/, jak w adresie sklepu po zdekodowaniu
# (z wielkością liter i spacjami). Przegląd wszystkich 1359 obrazów z opisów 352 produktów – 16.12.2026.
BLOKADA_OPISU = {
    '0/m1.png',                                                 # 1721: Mercedes klasy E przy agregacie
    '0/54.png',                                                 # 1672: supersamochód w tle
    '1 new 55S/a187168b4b8fb643af5e13315a41.jpg',               # 1718: supersamochód w tle
    '201H/RU.png',                                              # 1604: Honda Civic i Subaru na wyścigach
    '201H/SERWIS.png',                                          # 1604: Mercedes Sprinter
    'new 1600 309 /a53a01f3-52b9-4074-9ea3-3caa08ef3a1d.png',   # 1720: Mercedes klasy G za myjką
}

LISTY = {'nowosci': ('news', 'Nowości'), 'promocje': ('promotions', 'Promocje'),
         'bestsellery': ('bestsellers', 'Bestsellery')}

_pamiec = {}
_zamek = threading.Lock()


def pobierz_json(url, ttl=600):
    teraz = time.time()
    with _zamek:
        z = _pamiec.get(url)
        if z and teraz - z[0] < ttl:
            return z[1]
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=25) as r:
        dane = json.loads(r.read().decode('utf-8'))
    with _zamek:
        _pamiec[url] = (teraz, dane)
        if len(_pamiec) > 800:
            for k in sorted(_pamiec, key=lambda k: _pamiec[k][0])[:200]:
                _pamiec.pop(k, None)
    return dane


def tekst(s):
    s = re.sub(r'<br\s*/?>', ' ', s or '', flags=re.I)
    s = re.sub(r'<[^>]+>', ' ', s)
    s = bez_emotek(H.unescape(s))
    s = re.sub(r'\s+', ' ', s).strip()
    return re.sub(r'\s+([.,;:!?])', r'\1', s)


# Emotki z opisów sklepu (✅ jest w 344 z 352 opisów, do tego ➤ ➡ ⭐ 1️⃣ ❗ …) wyglądają na stronie
# jak naklejki z innego kompletu – zamieniamy je na ikonki w stylu strony (css/podstrony.css, .ik).
# Treść się nie zmienia: znika tylko obrazek emotki, a w jej miejscu stoi ikonka o tym samym znaczeniu.
_VS = '️?'
def _cyfra_w_kolku(m):
    k = ord(m.group(0)[0])
    for poczatek in (0x2776, 0x2780, 0x278A):
        if poczatek <= k <= poczatek + 9:
            return f'<b class="ik-nr">{k - poczatek + 1}</b>'
    return m.group(0)


EMOTKI = [
    (re.compile(r'([0-9#*])️?⃣'), r'<b class="ik-nr">\1</b>'),
    (re.compile('\U0001F51F'), '<b class="ik-nr">10</b>'),
    (re.compile('[❶-➓]️?'), _cyfra_w_kolku),
    (re.compile(f'(?:[✅✓✔☑]|\U0001F5F8){_VS}'), '<i class="ik ik--ok" aria-hidden="true"></i>'),
    (re.compile(f'(?:[➤➡▶►➜➔➢➥➨]|\U0001F449){_VS}'), '<i class="ik ik--dalej" aria-hidden="true"></i>'),
    (re.compile(f'(?:[⭐]|\U0001F31F){_VS}'), '<i class="ik ik--gw" aria-hidden="true"></i>'),
    (re.compile(f'[❗❕‼⚠]{_VS}'), '<i class="ik ik--uwaga" aria-hidden="true"></i>'),
    (re.compile(f'[❌✖❎✗✘]{_VS}'), '<i class="ik ik--nie" role="img" aria-label="nie"></i>'),
    (re.compile(f'[❓❔]{_VS}'), '<i class="ik ik--pyt" aria-hidden="true"></i>'),
    (re.compile(f'⚡{_VS}'), '<i class="ik ik--moc" aria-hidden="true"></i>'),
    (re.compile(f'➕{_VS}'), '<i class="ik ik--plus" aria-hidden="true"></i>'),
    (re.compile(f'⬇{_VS}'), '<i class="ik ik--dol" aria-hidden="true"></i>'),
    (re.compile(f'⬆{_VS}'), '<i class="ik ik--gora" aria-hidden="true"></i>'),
]
# pozostałe obrazkowe emotki (rzadkie: ✂ ❄ …) – bez odpowiednika, więc tylko znikają.
# Bez U+2300–23FF poza emotkami (⌚⌛⏩–⏺): tam są symbole techniczne, np. ⌀ (średnica) i ⎓ (prąd stały).
_RESZTA_EMOTEK = re.compile('[\U0001F000-\U0001FAFF☀-⛿✀-➿⬀-⯿⌚⌛⏩-⏺]️?'
                            '|[️‍⃣]')


def emotki_na_ikony(s):
    for wzor, na in EMOTKI:
        s = wzor.sub(na, s)
    return _RESZTA_EMOTEK.sub('', s)


def bez_emotek(s):
    s = re.sub(r'([0-9#*])️?⃣', r'\1.', s)
    return _RESZTA_EMOTEK.sub('', re.sub('[➤➡▶►\U0001F449]️?', '–', s))


def zdjecie_ok(i):
    return bool(i) and str(i) not in BLOKADA_ZDJEC


def obraz_opisu_ok(src):
    sciezka_ = urllib.parse.unquote(urllib.parse.urlsplit(src).path)
    if '/assets/' not in sciezka_:
        return True
    plik = sciezka_.split('/assets/', 1)[1].lstrip('/')
    return plik not in BLOKADA_OPISU


def karta(x):
    """Produkt z listy albo z karty produktu -> dane kafelka (te same pola co js/dane.js)."""
    cena = x.get('price') or {}
    g = cena.get('gross') or {}
    final, base, promo, inna = g.get('final_float'), g.get('base_float'), g.get('promo_float'), cena.get('other_float')
    stara = stara_f = None
    # przekreślona cena tak jak w kafelkach sklepu: cena bazowa przy promocji albo „cena porównawcza”
    if promo is not None and base and final and base > final + 0.004:
        stara, stara_f = g.get('base'), base
    elif inna and final and inna > final + 0.004:
        stara, stara_f = cena.get('other'), inna
    rabat = round((1 - final / stara_f) * 100) if stara_f and final else 0
    kat = x.get('category') or {}
    img = str(x.get('main_image') or '')
    return {
        'id': str(x.get('id')),
        'nazwa': re.sub(r'\s+', ' ', H.unescape(x.get('name') or '')).strip(),
        'marka': (x.get('producer') or {}).get('name') or '',
        'kategoria': (kat.get('name') or '').strip(),
        'kategoriaId': str(kat.get('id') or ''),
        'cena': g.get('final'),
        'cenaF': final,
        'cenaRegularna': stara,
        'najnizsza': (g.get('historical_lowest_price') or x.get('historical_lowest_price')) if stara else None,
        'rabat': rabat,
        'dostepny': bool(x.get('can_buy')),
        'dostepnosc': ((x.get('availability') or {}).get('name') or '').strip(),
        'nowosc': bool(x.get('newProduct')),
        'ocena': x.get('rate'),
        'opinie': x.get('votes'),
        'zdjecie': img if zdjecie_ok(img) else '',
        'link': x.get('url') or f'{SKLEP}/pl/p/x/{x.get("id")}',
    }


# ---------------------------------------------------------------- opis produktu
ZNACZNIKI = {
    'p': 'p', 'br': 'br', 'strong': 'strong', 'b': 'strong', 'em': 'em', 'i': 'em', 'u': 'u',
    'h1': 'h3', 'h2': 'h3', 'h3': 'h3', 'h4': 'h4', 'h5': 'h4', 'h6': 'h4',
    'ul': 'ul', 'ol': 'ol', 'li': 'li', 'table': 'table', 'thead': 'thead', 'tbody': 'tbody',
    'tr': 'tr', 'td': 'td', 'th': 'th', 'img': 'img', 'a': 'a', 'hr': 'hr', 'blockquote': 'blockquote',
    'figure': 'figure', 'figcaption': 'figcaption', 'div': 'div', 'section': 'div', 'center': 'div',
    'article': 'div', 'sup': 'sup', 'sub': 'sub',
}
WYRZUC_Z_TRESCIA = {'script', 'style', 'noscript', 'form', 'button', 'select', 'textarea', 'svg',
                    'object', 'embed', 'template', 'head', 'title', 'video', 'audio', 'canvas'}
PUSTE = {'br', 'img', 'hr'}


def adres_wewnetrzny(href):
    """Link sklepu -> podstrona podglądu (produkt / kategoria), inne -> pełny adres sklepu."""
    if not href or href.startswith(('#', 'javascript:', 'data:')):
        return None, False
    if href.startswith(('tel:', 'mailto:')):
        return href, False
    pelny = urllib.parse.urljoin(SKLEP + '/', href)
    u = urllib.parse.urlsplit(pelny)
    if u.netloc.endswith('agroserwisnysa.pl'):
        m = re.match(r'^/pl/p/[^/]*/(\d+)', u.path)
        if m:
            return f'produkt.html?id={m.group(1)}', False
        m = re.match(r'^/pl/c/[^/]*/(\d+)', u.path)
        if m:
            return f'lista.html?kat={m.group(1)}', False
    return pelny, True


class Oczyszczacz(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out = []
        self.stos = []
        self.pomin = 0

    def handle_starttag(self, tag, attrs):
        tag = tag.lower()
        if self.pomin:
            if tag in WYRZUC_Z_TRESCIA:
                self.pomin += 1
            return
        if tag in WYRZUC_Z_TRESCIA:
            self.pomin = 1
            return
        a = dict((k.lower(), v or '') for k, v in attrs)
        if tag == 'iframe':
            m = re.search(r'(?:youtube(?:-nocookie)?\.com/(?:embed/|watch\?v=)|youtu\.be/)([\w-]{11})', a.get('src', ''))
            if m:
                self.out.append(f'<div class="opis__yt" data-yt="{m.group(1)}"></div>')
            return
        cel = ZNACZNIKI.get(tag)
        if not cel:
            return
        if cel == 'img':
            src = a.get('src') or a.get('data-src') or ''
            if not src or src.startswith('data:'):
                return
            m = re.search(r'productGfx_(\d+)', src)
            if m and not zdjecie_ok(m.group(1)):
                return
            src = urllib.parse.urljoin(SKLEP + '/', src)
            if not obraz_opisu_ok(src):
                return
            wym = ''
            for k in ('width', 'height'):
                if re.fullmatch(r'\d{1,4}', a.get(k, '')):
                    wym += f' {k}="{a[k]}"'
            self.out.append(f'<img src="{H.escape(src, True)}" alt="{H.escape(a.get("alt", ""), True)}"{wym} loading="lazy" decoding="async">')
            return
        if cel in PUSTE:
            self.out.append(f'<{cel}>')
            return
        atr = ''
        if cel == 'a':
            href, zewn = adres_wewnetrzny(a.get('href', ''))
            if not href:
                self.stos.append(None)
                return
            atr = f' href="{H.escape(href, True)}"' + (' target="_blank" rel="noopener"' if zewn else '')
        elif cel in ('td', 'th'):
            for k in ('colspan', 'rowspan'):
                if re.fullmatch(r'\d{1,2}', a.get(k, '')):
                    atr += f' {k}="{a[k]}"'
        self.out.append(f'<{cel}{atr}>')
        self.stos.append(cel)

    def handle_endtag(self, tag):
        tag = tag.lower()
        if self.pomin:
            if tag in WYRZUC_Z_TRESCIA:
                self.pomin -= 1
            return
        cel = ZNACZNIKI.get(tag)
        if not cel or cel in PUSTE:
            return
        # zamknij do najbliższego pasującego (źle zagnieżdżony HTML ze sklepu)
        for i in range(len(self.stos) - 1, -1, -1):
            if self.stos[i] == cel or (self.stos[i] is None and cel == 'a'):
                for z in reversed(self.stos[i:]):
                    if z:
                        self.out.append(f'</{z}>')
                del self.stos[i:]
                return

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if ZNACZNIKI.get(tag.lower()) not in PUSTE and tag.lower() != 'iframe':
            self.handle_endtag(tag)

    def handle_data(self, data):
        if not self.pomin:
            self.out.append(emotki_na_ikony(H.escape(data, False)))

    def wynik(self):
        for z in reversed(self.stos):
            if z:
                self.out.append(f'</{z}>')
        return ''.join(self.out)


def oczysc_opis(html):
    o = Oczyszczacz()
    o.feed(html or '')
    o.close()
    s = o.wynik().replace('\xa0', ' ')
    # puste akapity i nagłówki (same spacje / <br>) po wyczyszczeniu stylów
    for _ in range(3):
        s = re.sub(r'<(p|h3|h4|div|strong|em|u|li)>(?:\s|<br>)*</\1>', '', s)
    s = re.sub(r'(?:<br>\s*){3,}', '<br><br>', s)
    # ikonka (dawna emotka) na początku linii – akapitu, punktu listy albo linii po <br> – wisi na lewym
    # marginesie, a tekst wszystkich linii równa się do jednej krawędzi (css: .opis .z-ik, .ik--wisi)
    s = re.sub(r'(<(?:p|li)>|<br>)(\s*(?:<(?:strong|em|u)>\s*)*)<(i class="ik|b class="ik-nr)',
               r'\1\2<\3 ik--wisi', s)
    s = re.sub(r'<(p|li)>(?=(?:(?!</\1>).)*?ik--wisi)', r'<\1 class="z-ik">', s, flags=re.S)
    return s.strip()


# ---------------------------------------------------------------- kolejność opisu
# 16.12.2026: „opisy te główne powinny być na początku, a potem te inne mniej główne do aukcji”.
# Opisy w sklepie zaczynają się od tekstów sklepu (infolinia, wysyłka w 24h, PayPo, pakiet serwisowy,
# „polska marka z dostępem do serwisu”…), a opis samego produktu jest dopiero niżej. Strona pokazuje
# najpierw opis produktu, a teksty sklepu – każdy raz – w osobnej ramce „Zakupy w Agroserwis Nysa” na końcu.
# Nic nie dopisuje: przestawia akapity sklepu i pomija tylko ceny i procenty wpisane w opis na sztywno.
_BLOK_TAG = re.compile(r'<(/?)([a-z0-9]+)\b[^>]*?(/?)>')
_W_LINII = {'strong', 'em', 'u', 'i', 'b', 'a', 'span', 'sup', 'sub', 'small', 'mark', 's'}


def _bloki(s):
    """Opis -> bloki najwyższego poziomu (akapit, nagłówek, lista, obraz, <br>, linia luźnego tekstu)."""
    out, depth, start = [], 0, 0
    for m in _BLOK_TAG.finditer(s):
        zam, tag, sam = m.group(1), m.group(2), m.group(3)
        if tag in PUSTE or sam:
            if depth == 0:
                if s[start:m.start()].strip():
                    out.append(s[start:m.start()])
                out.append(s[m.start():m.end()])
                start = m.end()
            continue
        if not zam:
            if depth == 0:
                if s[start:m.start()].strip():
                    out.append(s[start:m.start()])
                start = m.start()
            depth += 1
        else:
            depth = max(0, depth - 1)
            if depth == 0:
                out.append(s[start:m.end()])
                start = m.end()
    if s[start:].strip():
        out.append(s[start:])
    # zwykły <div> (po oczyszczeniu bez atrybutów: dawne section/center/article) to tylko opakowanie;
    # linie tekstu ze środka dostają z powrotem swój <div>, żeby dalej stały w osobnej linii
    plaskie = []
    for b in out:
        m = re.fullmatch(r'\s*<div>(.*)</div>\s*', b, flags=re.S)
        if not m:
            plaskie.append(b)
            continue
        for c in _bloki(m.group(1)):
            plaskie.append(f'<div>{c}</div>' if _w_linii(c) else c)
    # luźny tekst i znaczniki w linii (<strong>…</strong> tekst) aż do <br> to jedna linia, jeden blok
    wynik = []
    for b in plaskie:
        if _w_linii(b) and wynik and _w_linii(wynik[-1]):
            wynik[-1] += b
        else:
            wynik.append(b)
    return wynik


def _w_linii(b):
    m = re.match(r'\s*<([a-z0-9]+)', b)
    return not m or m.group(1) in _W_LINII


def _tekst_bloku(b):
    return re.sub(r'\s+', ' ', H.unescape(re.sub(r'<[^>]+>', ' ', b))).strip()


# teksty sklepu: dostawa, płatności, pakiet serwisowy, firma i marka, dane z aukcji
_SKLEP = [re.compile(x, re.I) for x in (
    r'paypo', r'płacisz dopiero', r'zapłać dopiero', r'odroczon\w* termin\w* płatno', r'wygodne i bezpieczne zakupy',
    r'wysyłk\w* gratis', r'(wysyłk|dostaw)\w* w 24', r'pakiet\w* obsługi posprzedażow', r'opiek\w* serwisow\w* całkowicie',
    r'wartość takiego pakietu', r'^to oznacza:?$', r'dostęp do oryginalnych części', r'wsparcie techniczne w polsce',
    r'napraw pogwarancyjnych', r'nasza firma agroserwis', r'autoryzowan\w* dystrybutor\w* takich marek',
    r'polsk\w* mark\w* (venom|taia)\b.{0,12}(z (pełnym )?dostępem|wsparcie)', r'mark\w* (venom|taia)\s*[-–]\s*polska marka',
    r'(venom|taia) to polska marka premium', r'^zapewniamy wsparcie techniczne',
    r'^(polska marka venom )?wsparcie techniczne, części', r'^stan: nowy\.?$', r'^faktura:',
    r'^(jesienna|zimowa|wiosenna|letnia|świąteczna|sezonowa) promocja', r'^najnowszy model 20\d\d',
    r'^teraz w .{0,45}(promocji|wyprzedaży)',
)]
# ceny wpisane w opis na sztywno (w wielu produktach ta sama, często nieaktualna kwota) – aktualną cenę,
# rabat i najniższą cenę z 30 dni pokazuje ramka ceny na karcie produktu, więc tych zdań nie pokazujemy
_CENY = [re.compile(x, re.I) for x in (
    r'^aktualna promocja cenowa', r'^cena (regularna|promocyjna)\b.{0,80}zł', r'^oszczędzasz\b.{0,40}zł',
    r'^promocja obowiązuje do wyczerpania',
)]
_PROCENT = re.compile(r'[-−–]\s?(\d{1,2})\s?%|(\d{1,2})\s?% taniej', re.I)
_QA = re.compile(r'pytania i odpowiedzi|\bq\s?&\s?a\b|najczęściej zadawane pytania|^faq\b', re.I)
_MAKS_DL = 300   # dłuższy akapit to już opis produktu, nawet jeśli wspomina o serwisie czy dostawie


def _rodzaj_bloku(b, rabat):
    t = _tekst_bloku(b)
    if len(t) < 40 and re.search(r'<img[^>]+src="[^"]*infolinia', b, re.I):
        return 'sklep'
    if not t:
        return 'opis'
    if any(r.search(t) for r in _CENY):
        return 'pomin'
    m = _PROCENT.search(t)
    if m and len(t) < 170 and re.search(r'promocj|wyprzeda|taniej|obniżon', t, re.I):
        # „-50%” w opisie zostaje tylko wtedy, gdy zgadza się z rabatem, który sklep naprawdę teraz daje
        proc = int(m.group(1) or m.group(2))
        return 'sklep' if rabat and abs(proc - rabat) <= 1 else 'pomin'
    if len(t) <= _MAKS_DL and any(r.search(t) for r in _SKLEP):
        return 'sklep'
    return 'opis'


def uloz_opis(opis, rabat=0):
    """Oczyszczony opis -> (opis produktu, ramka z tekstami sklepu albo '')."""
    tresc, sklep, widziane, w_qa = [], [], set(), False
    for b in _bloki(opis):
        t = _tekst_bloku(b)
        if not w_qa and t and len(t) < 80 and _QA.search(t):
            w_qa = True          # pytania i odpowiedzi na końcu opisu zostają w całości tak, jak są
        rodzaj = 'opis' if w_qa else _rodzaj_bloku(b, rabat)
        if rodzaj == 'pomin':
            continue
        if rodzaj == 'sklep':
            klucz = re.sub(r'\W+', '', t.lower()) or re.sub(r'\s+', '', b)
            if klucz not in widziane:
                widziane.add(klucz)
                sklep.append(b)
        else:
            tresc.append(b)
    s = re.sub(r'^(?:\s|<br>)+|(?:\s|<br>)+$', '', ''.join(tresc))
    s = re.sub(r'(?:<br>\s*){2,}', '<br>', s)
    ramka = ''
    if sklep:
        ramka = ('<section class="opis__sklep" aria-label="Zakupy w Agroserwis Nysa">'
                 '<h3 class="opis__sklep-tytul">Zakupy w Agroserwis Nysa</h3>' + ''.join(sklep) + '</section>')
    return s, ramka


def _para(linia):
    m = re.match(r'^([A-ZĄĆĘŁŃÓŚŹŻ0-9][^:]{1,46}?):\s*(.{1,140})$', linia)
    if not m:
        return None
    k, v = m.group(1).strip(), m.group(2).strip()
    if (not v or len(k.split()) > 6 or re.search(r'cena|http|www\.|zł|oszczędz|^faktura|^stan$', k, re.I)
            or re.search(r'\bzł\b|http|www\.', v, re.I)):
        return None
    return [k, v]


_NAGLOWEK_SPEC = re.compile(r'specyfikacj|dane techniczne|parametry techniczne', re.I)


def parametry(opis_html):
    """Tabela parametrów z opisu sklepu: pary „Nazwa: wartość” stojące jedna pod drugą
    (zwykle sekcja SPECYFIKACJA TECHNICZNA). Nic nie dopisuje – tylko przepisuje to, co jest w opisie."""
    s = re.sub(r'<(?:/p|/li|/tr|br|/h3|/h4|/div|/td)>', '\n', opis_html)
    s = re.sub(r'<[^>]+>', ' ', s)
    linie = [re.sub(r'\s+', ' ', H.unescape(x)).strip(' \t•-–►✅➡️') for x in s.split('\n')]
    linie = [l for l in linie if l]
    # ciągi par (przerwa najwyżej 2 innych linii) – wybieramy ten po nagłówku specyfikacji, inaczej najdłuższy;
    # nagłówek („DANE TECHNICZNE: Kosiarka …”) sam nie jest parametrem i zamyka poprzedni ciąg
    ciagi, biezacy, przerwa = [], None, 0
    for i, l in enumerate(linie):
        if _NAGLOWEK_SPEC.search(l):
            if biezacy is not None:
                ciagi.append(biezacy)
            biezacy, przerwa = None, 0
            continue
        p = _para(l)
        if p:
            if biezacy is None:
                biezacy = {'od': i, 'pary': []}
            biezacy['pary'].append(p)
            przerwa = 0
        elif biezacy is not None:
            przerwa += 1
            if przerwa > 2:
                ciagi.append(biezacy)
                biezacy, przerwa = None, 0
    if biezacy is not None:
        ciagi.append(biezacy)
    ciagi = [c for c in ciagi if len(c['pary']) >= 3]
    if not ciagi:
        return []
    naglowek = next((i for i, l in enumerate(linie) if _NAGLOWEK_SPEC.search(l)), None)
    wybrany = None
    if naglowek is not None:
        wybrany = next((c for c in ciagi if c['od'] > naglowek), None)
    wybrany = wybrany or max(ciagi, key=lambda c: len(c['pary']))
    pary, widziane = [], set()
    for k, v in wybrany['pary']:
        if k.lower() in widziane:
            continue
        widziane.add(k.lower())
        pary.append([k, v])
    return pary[:30]


# ---------------------------------------------------------------- zapytania
def produkt(pid):
    pid = int(pid)
    x = pobierz_json(f'{API}/products/PLN/{pid}')
    k = karta(x)
    zdj = [str(i) for i in (x.get('images') or []) if zdjecie_ok(i)]
    if not zdj and k['zdjecie']:
        zdj = [k['zdjecie']]
    if not k['zdjecie'] and zdj:
        k['zdjecie'] = zdj[0]
    tresc, ramka = uloz_opis(oczysc_opis(x.get('description') or ''), k.get('rabat') or 0)
    prod = x.get('producer') or {}
    k.update({
        'zdjecia': zdj,
        'kod': (x.get('code') or '').strip(),
        'ean': (x.get('ean') or '').strip(),
        'wysylka': ((x.get('delivery') or {}).get('name') or '').strip(),
        'dostawaOd': (x.get('lowest_shipping_cost') or {}).get('price'),
        'waga': (x.get('weight') or {}).get('weight'),
        'markaLogo': prod.get('img') or '',
        'opisKrotki': tekst(x.get('shortDescription')),
        'opis': tresc + ramka,
        'parametry': parametry(tresc),
        'sciezka': sciezka(k['kategoriaId']) if k['kategoriaId'] else [],
    })
    return k


def sciezka(kid, glebokosc=5):
    """Kategoria i jej nadrzędne, od działu głównego: [{'id', 'nazwa'}, …]."""
    wynik, kid = [], int(kid)
    for _ in range(glebokosc):
        try:
            c = pobierz_json(f'{API}/categories/{kid}', ttl=3600)
        except Exception:
            break
        wynik.append({'id': str(kid), 'nazwa': ((c.get('translation') or {}).get('name') or '').strip()})
        try:
            kid = int(c.get('parent_id') or 0)
        except (TypeError, ValueError):
            kid = 0
        if not kid:
            break
    return list(reversed(wynik))


def kategoria_info(kid):
    c = pobierz_json(f'{API}/categories/{int(kid)}', ttl=3600)
    t = c.get('translation') or {}
    s = sciezka(kid)
    return {'id': str(kid), 'nazwa': (t.get('name') or '').strip(), 'opis': oczysc_opis(t.get('description') or ''),
            'sciezka': s, 'rodzic': s[-2] if len(s) > 1 else None, 'link': c.get('url') or f'{SKLEP}/pl/c/x/{kid}'}


def _strony(baza, maks):
    zl = '&' if '?' in baza else '?'
    pierwsza = pobierz_json(f'{baza}{zl}limit=50&page=1')
    lista = list(pierwsza.get('list') or [])
    stron = int(pierwsza.get('pages') or 1)
    dalej = [p for p in range(2, stron + 1) if (p - 1) * 50 < maks]
    if dalej:
        with cf.ThreadPoolExecutor(min(6, len(dalej))) as ex:
            for d in ex.map(lambda p: pobierz_json(f'{baza}{zl}limit=50&page={p}'), dalej):
                lista += d.get('list') or []
    return int(pierwsza.get('count') or len(lista)), lista[:maks]


def lista(kat=None, q=None, typ=None, maks=300):
    maks = max(1, min(int(maks or 300), 600))
    wynik = {'rodzaj': '', 'tytul': '', 'opis': '', 'rodzic': None, 'link': SKLEP}
    if kat:
        info = kategoria_info(kat)
        wynik.update(rodzaj='kategoria', tytul=info['nazwa'], opis=info['opis'], rodzic=info['rodzic'],
                     sciezka=info['sciezka'], link=info['link'], id=info['id'])
        baza = f'{API}/categories/{int(kat)}/products/PLN'
    elif q:
        q = re.sub(r'\s+', ' ', q).strip()[:80]
        wynik.update(rodzaj='szukaj', tytul=q, link=f'{SKLEP}/pl/searchquery/{urllib.parse.quote(q)}/1/full/5')
        baza = f'{API}/products/PLN/search/{urllib.parse.quote(q, safe="")}'
    elif typ in LISTY:
        sciezka, nazwa = LISTY[typ]
        wynik.update(rodzaj=typ, tytul=nazwa, link={'nowosci': SKLEP + '/pl/new', 'promocje': SKLEP + '/pl/promotions',
                                                     'bestsellery': SKLEP + '/pl/bestsellers'}[typ])
        baza = f'{API}/products/PLN/{sciezka}'
    else:
        raise ValueError('Podaj kategorię, frazę albo rodzaj listy')
    liczba, surowe = _strony(baza, maks)
    wynik['liczba'] = liczba
    wynik['produkty'] = [karta(x) for x in surowe]
    return wynik
