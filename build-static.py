#!/usr/bin/env python3
"""Bouwt dist/: een versie zonder server (alles draait in de browser) voor gratis statische hosting."""
import os, re, shutil, hashlib, datetime
root = os.path.dirname(os.path.abspath(__file__))
rd = lambda *p: open(os.path.join(root, *p), encoding='utf-8').read()
html = rd('public', 'index.html')
libs = ''.join(f"<script>(function(){{\n{rd('lib', n)}\n}})();</script>\n" for n in ('match.js', 'koopwizer.js', 'shops.js', 'health.js', 'food.js', 'recent.js', 'spend.js', 'aisles.js', 'deposit.js', 'diag.js', 'backup.js', 'search.js', 'real.js', 'recipe.js', 'sync.js', 'samen.js', 'receipt.js', 'nearby.js', 'onelist.js', 'multi.js', 'cheaper.js', 'dinner.js', 'weekmenu.js', 'cards.js', 'order.js', 'deals.js', 'catalog.js', 'barcodes.js', 'world.js', 'folders.js', 'prijsprofeet.js', 'gemeld.js', 'shopfind.js', 'hours.js', 'border.js', 'i18n.js', 'i18n-en.js'))
i = html.rindex('<script>')
ver = datetime.datetime.now().strftime('%Y-%m-%d') + '-' + hashlib.sha1((html + libs).encode()).hexdigest()[:7]
cat = os.environ.get('CATALOG_BASE', '')  # waar de dagelijkse webshopcatalogus staat (leeg = geen)
catjs = f'window.CATALOG_BASE="{cat}";' if re.fullmatch(r'(https://[\w./-]+|http://127\.0\.0\.1:\d+(/[\w./-]*)?)/', cat) else ''
bolb = os.environ.get('BOL_BASE', '')  # adres van de eigen bol-server (Cloudflare Worker); leeg = geen bol
boljs = f'window.BOL_BASE="{bolb}";' if re.fullmatch(r'(https://[\w./-]+|http://127\.0\.0\.1:\d+(/[\w./-]*)?)/', bolb) else ''
html = html[:i] + f'<script>window.STANDALONE=true;window.APP_VERSION="{ver}";{catjs}{boljs}</script>\n' + libs + html[i:]
out = os.path.join(root, 'dist')
shutil.rmtree(out, ignore_errors=True); os.makedirs(out)
open(os.path.join(out, 'index.html'), 'w', encoding='utf-8').write(html)
for f in ('manifest.webmanifest', 'icon.svg', 'sw.js', 'enummers.json', 'allergenen.json', 'recepten.json'):
    shutil.copy(os.path.join(root, 'public', f), out)
shutil.copytree(os.path.join(root, 'public', 'icons'), os.path.join(out, 'icons'))
for d in ('fonts',):
    shutil.copytree(os.path.join(root, 'public', d), os.path.join(out, d))
print('dist/ klaar, versie', ver, sorted(os.listdir(out)))
