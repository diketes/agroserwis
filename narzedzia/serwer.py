"""Podgląd strony z tego komputera.

python narzedzia\\serwer.py [port] [adres]
  adres 127.0.0.1 (domyślnie) – strona tylko na tym komputerze,
  adres 0.0.0.0 – także dla telefonów i komputerów w domowym Wi-Fi
  (zapora Windows wpuszcza port 5180 tylko z sieci lokalnej – reguła „Agroserwis - podglad strony”).
Wyłącza pamięć podręczną przeglądarki dla stron, skryptów i stylów, więc po każdej zmianie plików
wystarczy odświeżyć stronę. Uruchamia go uruchom.bat; zamknięcie okna zatrzymuje serwer.

Karty produktów, kategorie i wyszukiwarka (produkt.html, lista.html) biorą dane ze sklepu przez:
  /api/produkt/<id>                      – produkt: ceny, zdjęcia, opis, parametry
  /api/lista?kat=<id> | q=<fraza> | typ=nowosci|promocje|bestsellery   [&max=<liczba>]
Sklep nie pozwala przeglądarce czytać tych danych z innej strony, więc pobiera je ten serwer
(narzedzia/sklep.py, z kilkuminutową pamięcią).

HTTPS (serwer w internecie): zmienne AGRO_CERT i AGRO_KLUCZ = ścieżki do fullchain.pem i privkey.pem.
Sygnał HUP wczytuje odnowiony certyfikat bez zatrzymywania strony.
"""
import collections
import functools
import http.server
import json
import os
import re
import signal
import socket
import ssl
import sys
import threading
import time
import urllib.error
import urllib.parse

import sklep

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 5180
ADRES = sys.argv[2] if len(sys.argv) > 2 else '127.0.0.1'
CERT = os.environ.get('AGRO_CERT')
KLUCZ = os.environ.get('AGRO_KLUCZ')
KATALOG = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OBRAZY = ('.webp', '.png', '.jpg', '.jpeg', '.svg', '.woff2', '.ico')

# Na serwerze w internecie: zapytania /api z jednego adresu na minutę (każde może pytać sklep)
LIMIT_API = 240
_zapytania = collections.defaultdict(collections.deque)
_zamek_limitu = threading.Lock()


def za_duzo_zapytan(ip):
    teraz = time.monotonic()
    with _zamek_limitu:
        kolejka = _zapytania[ip]
        while kolejka and teraz - kolejka[0] > 60:
            kolejka.popleft()
        if len(kolejka) >= LIMIT_API:
            return True
        kolejka.append(teraz)
        if len(_zapytania) > 5000:
            for k in [k for k, v in _zapytania.items() if not v or teraz - v[-1] > 60]:
                del _zapytania[k]
        return False


def adres_w_sieci():
    """Adres tego komputera w domowej sieci (karta, przez którą idzie internet)."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(('8.8.8.8', 80))  # UDP: nic nie wysyła, tylko wybiera kartę sieciową
        return s.getsockname()[0]
    except OSError:
        return None
    finally:
        s.close()


class BezPamieci(http.server.SimpleHTTPRequestHandler):
    timeout = 30  # połączenie, które nic nie wysyła, nie trzyma wątku w nieskończoność
    # Windows potrafi mieć w rejestrze złe typy (np. .js jako text/plain) – podajemy je wprost
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.woff2': 'font/woff2',
    }

    def setup(self):
        super().setup()
        self.zly_tls = False
        if isinstance(self.connection, ssl.SSLSocket):
            try:
                self.connection.do_handshake()
            except (ssl.SSLError, OSError):  # zwykłe http://, skanery portów, zerwane połączenia – bez śladu w dzienniku
                self.zly_tls = True

    def handle(self):
        if not self.zly_tls:
            super().handle()

    def log_message(self, fmt, *args):
        if sys.stderr:  # pythonw.exe nie ma konsoli – bez tego każde zapytanie kończy się zerwanym połączeniem
            super().log_message(fmt, *args)

    def list_directory(self, path):
        self.send_error(404)  # bez spisu plików katalogów (np. /assets/) – strona ma własne podstrony
        return None

    def end_headers(self):
        # zdjęcia i czcionki mogą zostać w pamięci przeglądarki (płynne przejście kafelek -> karta produktu)
        sciezka = urllib.parse.urlsplit(self.path).path.lower()
        self.send_header('Cache-Control', 'max-age=600' if sciezka.endswith(OBRAZY) else 'no-store')
        # podgląd nowej strony nie może trafić do wyszukiwarek obok prawdziwego sklepu
        self.send_header('X-Robots-Tag', 'noindex, nofollow')
        super().end_headers()

    def do_GET(self):
        sciezka = urllib.parse.unquote(urllib.parse.urlsplit(self.path).path).lower()
        if self.path.startswith('/api/'):
            self.api()
        elif sciezka == '/robots.txt':
            tresc = b'User-agent: *\nDisallow: /\n'
            self.send_response(200)
            self.send_header('Content-Type', 'text/plain; charset=utf-8')
            self.send_header('Content-Length', str(len(tresc)))
            self.end_headers()
            self.wfile.write(tresc)
        elif sciezka.startswith('/narzedzia') or '/.' in sciezka or sciezka.endswith(('.py', '.bat', '.md')):
            self.send_error(404)
        else:
            super().do_GET()

    def do_HEAD(self):
        sciezka = urllib.parse.unquote(urllib.parse.urlsplit(self.path).path).lower()
        if (self.path.startswith('/api/') or sciezka.startswith('/narzedzia') or '/.' in sciezka
                or sciezka.endswith(('.py', '.bat', '.md'))):
            self.send_error(404)
        else:
            super().do_HEAD()

    def api(self):
        if za_duzo_zapytan(self.client_address[0]):
            self.json(429, {'blad': 'Za dużo zapytań naraz – odczekaj chwilę i odśwież stronę'})
            return
        u = urllib.parse.urlsplit(self.path)
        q = {k: v[0] for k, v in urllib.parse.parse_qs(u.query).items()}
        try:
            m = re.fullmatch(r'/api/produkt/(\d{1,7})', u.path)
            if m:
                dane = sklep.produkt(m.group(1))
            elif u.path == '/api/lista':
                kat = q.get('kat', '')
                if kat and not kat.isdigit():
                    raise ValueError('Zły numer kategorii')
                maks = int(q['max']) if q.get('max', '').isdigit() else 300
                dane = sklep.lista(kat=kat or None, q=q.get('q') or None, typ=q.get('typ'), maks=maks)
            else:
                self.json(404, {'blad': 'Nie ma takiego adresu'})
                return
        except urllib.error.HTTPError as e:
            self.json(404 if e.code == 404 else 502,
                      {'blad': 'Nie ma takiego produktu w sklepie' if e.code == 404 else f'Sklep odpowiedział błędem {e.code}'})
            return
        except json.JSONDecodeError:
            self.json(502, {'blad': 'Sklep zwrócił nieczytelną odpowiedź – spróbuj za chwilę'})
            return
        except ValueError as e:
            self.json(400, {'blad': str(e)})
            return
        except (urllib.error.URLError, OSError):
            self.json(502, {'blad': 'Sklep agroserwisnysa.pl nie odpowiada – sprawdź internet'})
            return
        except Exception as e:  # nieoczekiwany kształt danych sklepu
            self.log_error('API %s: %r', self.path, e)
            self.json(500, {'blad': 'Nie udało się odczytać danych sklepu'})
            return
        self.json(200, dane)

    def json(self, kod, dane):
        tresc = json.dumps(dane, ensure_ascii=False).encode('utf-8')
        self.send_response(kod)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(tresc)))
        self.end_headers()
        self.wfile.write(tresc)


class Serwer(http.server.ThreadingHTTPServer):
    def handle_error(self, request, client_address):
        # przerwane pobieranie (zamknięta karta, słaby zasięg) to nie błąd strony
        if isinstance(sys.exc_info()[1], (ConnectionError, TimeoutError, ssl.SSLError)):
            return
        super().handle_error(request, client_address)


if __name__ == '__main__':
    try:
        serwer = Serwer((ADRES, PORT), functools.partial(BezPamieci, directory=KATALOG))
    except OSError:
        print(f'Port {PORT} jest zajęty – podgląd prawdopodobnie już działa.')
        sys.exit(1)
    if CERT and KLUCZ:
        tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        tls.minimum_version = ssl.TLSVersion.TLSv1_2
        tls.load_cert_chain(CERT, KLUCZ)
        # uzgadnianie TLS w wątku zapytania (z limitem czasu), nie w pętli przyjmującej połączenia
        serwer.socket = tls.wrap_socket(serwer.socket, server_side=True, do_handshake_on_connect=False)
        if hasattr(signal, 'SIGHUP'):
            signal.signal(signal.SIGHUP, lambda *_: tls.load_cert_chain(CERT, KLUCZ))
        print(f'Strona (HTTPS) na porcie {PORT}')
    print(f'Podgląd strony: http://127.0.0.1:{PORT}/  (zamknij to okno, aby zatrzymać)')
    if ADRES != '127.0.0.1':
        siec = adres_w_sieci()
        if siec:
            print(f'W domowym Wi-Fi (telefon, inny komputer): http://{siec}:{PORT}/')
    try:
        serwer.serve_forever()
    except KeyboardInterrupt:
        pass
