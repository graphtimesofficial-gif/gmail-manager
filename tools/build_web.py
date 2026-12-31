"""Build a single self-contained HTML file (Windows / any browser). Developer: Mohammad Ghasemi"""
import base64, re, pathlib
w = pathlib.Path('www')
css = (w / 'style.css').read_text(encoding='utf-8')
def font(m):
    data = base64.b64encode((w / m.group(1)).read_bytes()).decode()
    return f'url(data:font/woff2;base64,{data})'
css = re.sub(r'url\((fonts/[^)]+\.woff2)\)', font, css)
html = (w / 'index.html').read_text(encoding='utf-8')
html = html.replace('<link rel="stylesheet" href="style.css">', '<style>\n' + css + '\n</style>')
for js in ('version.js', 'app.js'):
    html = html.replace(f'<script src="{js}"></script>', '<script>\n' + (w / js).read_text(encoding='utf-8') + '\n</script>')
html = html.replace('<script>\nwindow.APP_VERSION', '<script>window.APP_PLATFORM="web";\nwindow.APP_VERSION', 1)
pathlib.Path('dist').mkdir(exist_ok=True)
pathlib.Path('dist/GmailManager-Web.html').write_text(html, encoding='utf-8')
print('built', len(html))

# ---- installable web app (GitHub Pages / PWA): always the latest version ----
import json, shutil
site = pathlib.Path('dist/site'); site.mkdir(parents=True, exist_ok=True)
pwa = html.replace('window.APP_PLATFORM="web";', 'window.APP_PLATFORM="pwa";', 1)
pwa = pwa.replace('<meta name="theme-color" content="#0B0B0C">', '<meta name="theme-color" content="#17171B">\n<link rel="manifest" href="manifest.webmanifest">\n<link rel="icon" href="icon-192.png">\n<link rel="apple-touch-icon" href="icon-192.png">', 1)
pwa = pwa.replace('</body>', '<script>if("serviceWorker" in navigator){navigator.serviceWorker.register("sw.js");}</script>\n</body>', 1)
(site / 'index.html').write_text(pwa, encoding='utf-8')
shutil.copy('icon/icon-512.png', site / 'icon-512.png')
shutil.copy('icon/res/mipmap-xxxhdpi/ic_launcher.png', site / 'icon-192.png')
(site / 'manifest.webmanifest').write_text(json.dumps({
  "name": "مدیریت جیمیل‌ها", "short_name": "جیمیل‌ها", "description": "مدیریت جیمیل‌ها و ابزارهای متصل — توسعه‌دهنده: محمد قاسمی",
  "lang": "fa", "dir": "rtl", "start_url": ".", "scope": ".", "display": "standalone",
  "background_color": "#17171B", "theme_color": "#17171B",
  "icons": [{"src": "icon-192.png", "sizes": "192x192", "type": "image/png"}, {"src": "icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any maskable"}]
}, ensure_ascii=False, indent=1), encoding='utf-8')
(site / 'sw.js').write_text("""const C='gm-v1';
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(['./','./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png'])));});
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
e.respondWith(fetch(e.request,{cache:'no-store'}).then(r=>{const cp=r.clone();caches.open(C).then(c=>c.put(e.request,cp));return r;}).catch(()=>caches.match(e.request).then(r=>r||caches.match('./index.html'))));});
""", encoding='utf-8')
(site / '.nojekyll').write_text('')
print('site built')
