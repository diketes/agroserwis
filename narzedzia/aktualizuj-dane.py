# -*- coding: utf-8 -*-
"""
Odświeża js/dane.js na podstawie ŻYWEJ strony https://agroserwisnysa.pl/
(produkt dnia, bestsellery, nowości: nazwy, opisy, ceny, najniższe ceny z 30 dni,
linki, dostępność) i dociąga brakujące zdjęcia produktów do assets/produkty/.

Uruchomienie (z katalogu v2):
    python -I narzedzia/aktualizuj-dane.py

Nic nie zmyśla: każda wartość pochodzi z kodu strony sklepu.
Zdjęcia są pobierane bez zmian (500 px do kart, 1500 px do produktu dnia;
jeśli jest Pillow, dodatkowo lżejsza kopia 1000 px).
"""
import html as H
import json
import os
import re
import sys
import urllib.parse
import urllib.request
from datetime import datetime

SKLEP = 'https://agroserwisnysa.pl'
UA = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
                    '(KHTML, like Gecko) Chrome/131.0 Safari/537.36'}
TU = os.path.dirname(os.path.abspath(__file__))
V2 = os.path.dirname(TU)
PRODUKTY = os.path.join(V2, 'assets', 'produkty')
sys.path.insert(0, TU)
from sklep import API, BLOKADA_ZDJEC, NIE_NA_KAFELEK, karta, pobierz_json  # noqa: E402

# Kroki opowieści „Produkt dnia” pisane ręcznie – tylko fakty z opisu produktu.
# Dla innego produktu dnia kroki powstają automatycznie ze zdań opisu.
KROKI_RECZNE = {
    '2018': [
        {'tytul': '8300 W', 'pod': 'mocy maksymalnej',
         'tekst': '8000 W mocy ciągłej i 8300 W mocy maksymalnej. Zasili odpowiednio dobrane '
                  'elektronarzędzia na budowie, pompę na działce lub lodówkę i oświetlenie '
                  'podczas awarii sieci.'},
        {'tytul': '2 gniazda', 'pod': '230 V: 16 A i 32 A',
         'tekst': 'Do dyspozycji masz dwa gniazda 230 V: 16 A i 32 A, a regulator AVR ogranicza '
                  'wahania napięcia.'},
        {'tytul': '45 l', 'pod': 'zbiornik paliwa',
         'tekst': 'Zbiornik 45 l pozwala na pracę przez około 8,8 godziny na jednym tankowaniu, '
                  'zależnie od obciążenia.'},
        {'tytul': 'Rozruch', 'pod': 'elektryczny i ręczny',
         'tekst': 'Rozruch elektryczny i ręczny zapewnia wygodne uruchamianie urządzenia.'},
    ],
    '2008': [
        {'tytul': '30 kW', 'pod': 'mocy grzewczej',
         'tekst': 'Nagrzewnica gazowa VENOM VN3000G o mocy 30 kW (102 360 BTU/h) z automatycznym '
                  'zapłonem i cyfrową regulacją temperatury.'},
        {'tytul': '650 m³/h', 'pod': 'przepływu powietrza',
         'tekst': 'Wydajny nadmuch 650 m³/h szybko dostarcza ciepło do odpowiednio wentylowanych '
                  'warsztatów, hal, magazynów i przestrzeni budowlanych.'},
        {'tytul': 'LPG', 'pod': 'propan-butan',
         'tekst': 'Zasilanie gazem LPG (propan-butan): zużycie 2,18 kg/h przy ciśnieniu zasilania 700 mbar.'},
        {'tytul': '80 W', 'pod': 'poboru prądu',
         'tekst': 'Niski pobór prądu 80 W, wygodna obsługa i zabezpieczenie przed przegrzaniem (110°C) '
                  'z przyciskiem RESET.'},
    ],
}
NAPIS_RECZNY = {'2018': '8300 W', '2008': '30 kW'}


def pobierz(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=40) as r:
        return r.read()


def tekst(s):
    s = re.sub(r'</?(?:strong|b|em|i|span|a|u)\b[^>]*>', '', s or '')
    s = re.sub(r'<[^>]+>', ' ', s)
    s = re.sub(r'\s+', ' ', H.unescape(s)).strip()
    return re.sub(r'\s+([.,;:!?])', r'\1', s)


def liczba(cena):
    if not cena:
        return None
    s = cena.replace('zł', '').replace('\xa0', '').replace(' ', '').replace(',', '.')
    try:
        return float(s)
    except ValueError:
        return None


def zdjecie(src, rozmiar):
    """src = /environment/cache/images/productGfx_X_500_500[/nazwa].webp"""
    gfx = src.split('productGfx_')[1].split('_')[0]
    cel = os.path.join(PRODUKTY, f'{gfx}_{rozmiar}.webp')
    if not os.path.exists(cel) or os.path.getsize(cel) == 0:
        url = SKLEP + urllib.parse.quote(src.replace('_500_500', f'_{rozmiar}_{rozmiar}'), safe='/%')
        open(cel, 'wb').write(pobierz(url))
    return gfx


def lzejsza_kopia(gfx):
    zrodlo = os.path.join(PRODUKTY, f'{gfx}_1500.webp')
    cel = os.path.join(PRODUKTY, f'{gfx}_1000.webp')
    if os.path.exists(cel):
        return f'assets/produkty/{gfx}_1000.webp'
    try:
        from PIL import Image  # opcjonalnie
        Image.open(zrodlo).convert('RGB').resize((1000, 1000), Image.LANCZOS).save(cel, quality=86, method=6)
        return f'assets/produkty/{gfx}_1000.webp'
    except Exception:
        return f'assets/produkty/{gfx}_1500.webp'


def nr_zdjecia(src):
    return src.split('productGfx_')[1].split('_')[0]


def zdjecia_kafla(k):
    """Dwa zdjęcia kafelka (drugie widać po najechaniu): bez zablokowanych (np. z Mercedesem)
    i bez zdjęć z autem na pierwszym planie – brakujące bierzemy z galerii produktu w sklepie."""
    srcs = [s for s in k['imgs'] if nr_zdjecia(s) not in BLOKADA_ZDJEC]
    if len(srcs) > 1 and nr_zdjecia(srcs[1]) in NIE_NA_KAFELEK:
        srcs = srcs[:1]
    if len(srcs) < 2 and k.get('id'):
        try:
            galeria = [str(i) for i in (pobierz_json(f'{API}/products/PLN/{int(k["id"])}').get('images') or [])]
        except Exception:
            galeria = []
        uzyte = {nr_zdjecia(s) for s in srcs}
        for g in galeria:
            if len(srcs) >= 2:
                break
            if g in uzyte or g in BLOKADA_ZDJEC or (srcs and g in NIE_NA_KAFELEK):
                continue
            srcs.append(f'/environment/cache/images/productGfx_{g}_500_500.webp')
            uzyte.add(g)
    return srcs


def kroki_z_opisu(opis):
    zdania = [z.strip() for z in re.split(r'(?<=[.!?])\s+', opis) if len(z.strip()) > 20][:4]
    kroki = []
    for z in zdania:
        m = re.search(r'(\d+(?:[.,]\d+)?\s?(?:W|kW|V|l|L|cm|mm|cc|m3/h|m³/h|h|godz\w*))\b', z)
        tytul = m.group(1) if m else ' '.join(z.split()[:2])
        kroki.append({'tytul': tytul, 'pod': '', 'tekst': z})
    return kroki


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    os.makedirs(PRODUKTY, exist_ok=True)
    strona = pobierz(SKLEP + '/').decode('utf-8')
    kafle = []
    for m in re.finditer(r'<product-tile\b(.*?)>(.*?)</product-tile>', strona, re.S):
        a = dict(re.findall(r'([\w-]+)="([^"]*)"', m.group(1)))
        b = m.group(2)
        imgs = re.findall(r'<source\s+srcset="([^" ]+)', b)
        href = re.search(r'href="(/pl/p/[^"]+)"', b)
        promo = re.search(r'js__special-offer-price-value">([^<]+)<', b)
        cena = re.search(r'product-tile__price.*?price__value[^>]*>([^<]+)<', b, re.S)
        reg = re.search(r'product-tile__regular-price.*?price__value[^>]*>([^<]+)<', b, re.S)
        low = re.search(r'product-tile__lowest-price.*?price__value[^>]*>([^<]+)<', b, re.S)
        opis = re.search(r'product-tile__short-description">(.*?)</div>', b, re.S)
        stan = a.get('data-basestock')
        kafle.append({
            'lista': a.get('list', ''),
            'id': a.get('product-id'),
            'nazwa': re.sub(r'\s+', ' ', H.unescape(a.get('name', ''))).strip(),
            'marka': a.get('producer', ''),
            'kategoria': H.unescape(a.get('category', '')),
            'cena': tekst((promo or cena).group(1)) if (promo or cena) else None,
            'cenaRegularna': tekst(reg.group(1)) if reg else None,
            'najnizsza': tekst(low.group(1)) if low else None,
            'link': SKLEP + href.group(1) if href else SKLEP,
            'imgs': imgs[:2],
            'dostepny': not (stan is not None and stan.strip() == '0'),
            'opis': tekst(opis.group(1)) if opis else '',
        })

    def produkt(k, duze=False):
        k['imgs'] = zdjecia_kafla(k)
        gfx = [zdjecie(s, '500') for s in k['imgs']]
        p = {kk: k[kk] for kk in ('id', 'nazwa', 'marka', 'kategoria', 'cena', 'cenaRegularna',
                                  'najnizsza', 'link', 'dostepny', 'opis')}
        p['zdjecia'] = [f'assets/produkty/{g}_500.webp' for g in gfx]
        n, r = liczba(k['cena']), liczba(k['cenaRegularna'])
        p['rabat'] = round((1 - n / r) * 100) if n and r and r > n else 0
        # ceny jak na karcie produktu (API sklepu) – kafelki strony głównej sklepu potrafią pominąć cenę regularną
        try:
            a = karta(pobierz_json(f'{API}/products/PLN/{int(k["id"])}'))
            if a.get('cena'):
                for pole in ('cena', 'cenaRegularna', 'najnizsza', 'dostepny', 'rabat'):
                    p[pole] = a[pole]
        except Exception as e:
            print(f'  {k["id"]}: ceny z kafelka strony głównej ({e})')
        if duze:
            for s in k['imgs']:
                zdjecie(s, '1500')
            p['zdjeciaDuze'] = [lzejsza_kopia(g) for g in gfx]
        return p

    dnia = [k for k in kafle if 'hit-dnia' in k['lista']]
    best = [k for k in kafle if 'bestseller' in k['lista']]
    nowe = [k for k in kafle if 'nowosci' in k['lista']]

    dane = {'aktualizacja': datetime.now().strftime('%d.%m.%Y %H:%M'), 'sklep': SKLEP}
    if dnia:
        p = produkt(dnia[0], duze=True)
        ocena = re.search(r'Ocena ([\d.,]+) na 5, liczba opinii: (\d+)', strona)
        p['ocena'] = ocena.group(1) if ocena else None
        p['opinie'] = ocena.group(2) if ocena else None
        p['kroki'] = KROKI_RECZNE.get(p['id']) or kroki_z_opisu(p['opis'])
        p['napis'] = NAPIS_RECZNY.get(p['id']) or p['kroki'][0]['tytul']
        dane['produktDnia'] = p
    dane['bestsellery'] = [produkt(k) for k in best]
    dane['nowosci'] = [produkt(k) for k in nowe]

    js = ('/* Wygenerowane przez narzedzia/aktualizuj-dane.py z https://agroserwisnysa.pl/ '
          f"({dane['aktualizacja']}). Nie edytuj ręcznie – uruchom skrypt ponownie. */\n"
          'window.ASN_DANE = ' + json.dumps(dane, ensure_ascii=False, indent=1) + ';\n')
    open(os.path.join(V2, 'js', 'dane.js'), 'w', encoding='utf-8').write(js)
    print('Produkt dnia:', dane.get('produktDnia', {}).get('nazwa'))
    print('Bestsellery:', len(dane['bestsellery']), '| Nowości:', len(dane['nowosci']))


if __name__ == '__main__':
    main()
