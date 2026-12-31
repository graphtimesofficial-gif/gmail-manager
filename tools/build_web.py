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
