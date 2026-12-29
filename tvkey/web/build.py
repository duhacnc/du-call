import re, pathlib
a = pathlib.Path('app/src/main/assets'); html = (a/'index.html').read_text()
css = re.search(r'<style>(.*?)</style>', html, re.S).group(1)
body = re.search(r'<body>(.*?)<script', html, re.S).group(1)
dark = '--bg:#0f111a;--card:#191c29;--ink:#eef0f8;--mute:#9298b0;--line:#2a2e40;color-scheme:dark'
css = re.sub(r'@media\(prefers-color-scheme:dark\)\{:root\{.*?\}\}',
    '@media(prefers-color-scheme:dark){:root:not([data-theme="light"]){%s}}\n:root[data-theme="dark"]{%s}' % (dark, dark), css)
css = css.replace('height:100dvh;', 'height:100%;') + 'html{height:100%}\n' + pathlib.Path('web/keyboard.css').read_text()
js = '\n'.join((a/f).read_text() for f in ('engine.js', 'app.js'))
js += '\n' + pathlib.Path('web/preview.js').read_text() + pathlib.Path('web/keyboard.js').read_text() + ''.join((a/f).read_text() for f in ('look.js', 'words.js', 'smart.js'))
pathlib.Path('web/go-viet-pro.html').write_text(f'<title>Du TvKey</title>\n<style>{css}</style>\n{body}<script>\n{js}</script>\n')
