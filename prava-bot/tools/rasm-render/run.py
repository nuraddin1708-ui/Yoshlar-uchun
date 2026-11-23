# Rasmli savollar rasmlarini chizish: python3 tools/rasm-render/run.py [R-001 ...]
# Talab: pip install playwright pillow; Chrome yoki `playwright install chromium`.
import os, sys, shutil, tempfile, threading, functools, http.server
from playwright.sync_api import sync_playwright
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); BOT = os.path.dirname(os.path.dirname(HERE)); WEB = os.path.join(BOT, 'webapp')
site = tempfile.mkdtemp()
for f in ['render.html', 'render.js']: shutil.copy(os.path.join(HERE, f), site)
for f in ['vendor', 'models', 'belgilar.js', 'belgilar']: os.symlink(os.path.join(WEB, f), os.path.join(site, f))
os.symlink(os.environ.get('QJSON', os.path.join(BOT, 'questions.json')), os.path.join(site, 'questions.json'))
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=site))
threading.Thread(target=srv.serve_forever, daemon=True).start()
with sync_playwright() as p:
    exe = shutil.which('google-chrome')
    b = p.chromium.launch(**({'executable_path': exe} if exe else {}), args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 800, 'height': 560})
    pg.goto(f'http://127.0.0.1:{srv.server_port}/render.html'); pg.wait_for_function('window.READY === true')
    for i in sys.argv[1:] or pg.evaluate('window.IDS'):
        pg.evaluate('id => window.renderScene(id)', i); pg.wait_for_timeout(300)
        png = os.path.join(site, i + '.png'); pg.locator('canvas').screenshot(path=png)
        Image.open(png).convert('RGB').resize((800, 560), Image.LANCZOS).save(os.path.join(WEB, 'pics', i + '.webp'), 'WEBP', quality=88, method=6)
        print('ok', i)
    b.close()
