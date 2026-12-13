# Server per provare l'app sul PC (http://localhost:8770).
# Come "python -m http.server", ma dice al browser di non tenere copie vecchie dei file:
# così dopo una modifica basta ricaricare la pagina.
# Uso: python strumenti/servi.py [porta]
import functools
import http.server
import os
import sys


class SenzaCopie(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      '.webmanifest': 'application/manifest+json', '.mjs': 'text/javascript', '.js': 'text/javascript'}

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


porta = int(sys.argv[1]) if len(sys.argv) > 1 else 8770
cartella = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
print(f'Spiccioli su http://localhost:{porta}/  (cartella {cartella})', flush=True)
http.server.ThreadingHTTPServer(('127.0.0.1', porta), functools.partial(SenzaCopie, directory=cartella)).serve_forever()
