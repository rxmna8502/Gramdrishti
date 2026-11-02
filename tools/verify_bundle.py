import urllib.request
import re

req = urllib.request.Request('http://localhost:3000')
with urllib.request.urlopen(req, timeout=5) as resp:
    html = resp.read().decode('utf-8')

scripts = re.findall(r'src="(/_next/static/chunks/[^"]+)"', html)
print('Found script bundles:', len(scripts))
found = False
for s in scripts:
    with urllib.request.urlopen('http://localhost:3000' + s) as r:
        js = r.read().decode('utf-8', errors='ignore')
        if 'authentic_emblem_dark.png' in js:
            print('Found authentic_emblem_dark.png in', s)
            found = True
            break
print('Found in bundle:', found)

