"""Cache Mapterhorn tiles for the current padded Pokhara grid."""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from urllib.request import urlopen, Request
from urllib.error import URLError
from PIL import Image
import io
import json

root = Path('public/elevation')
root.mkdir(parents=True, exist_ok=True)

def fetch(tile):
    for host, suffix in [('tiles.mapterhorn.com','webp'), ('elevation-tiles-prod.s3.amazonaws.com/terrarium','png')]:
        path = root / (tile.replace('/', '-') + '.' + suffix)
        if path.exists():
            return
        try:
            request = Request(f'https://{host}/{tile}.{suffix}', headers={'User-Agent':'TinyPokhara/0.1 elevation cache'})
            data = urlopen(request, timeout=60).read()
            image = Image.open(io.BytesIO(data))
            image.load()
            assert image.size in ((256,256),(512,512))
            path.write_bytes(data)
            print(tile, path.stat().st_size)
            return
        except URLError as exc:
            print(host, exc)
    raise RuntimeError(tile)

with ThreadPoolExecutor(3) as pool:
    list(pool.map(fetch, [f'9/{x}/{y}' for x in range(374,377) for y in range(213,215)]))
    list(pool.map(fetch, [f'12/{x}/{y}' for x in range(3002,3006) for y in range(1711,1715)]))
files = {p.stem.replace('-','/'):p.name for p in sorted(root.glob('*.*')) if p.suffix in ('.webp','.png')}
(root/'index.json').write_text(json.dumps(files,indent=2))
