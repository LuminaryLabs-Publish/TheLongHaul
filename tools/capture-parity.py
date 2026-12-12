"""Run the same isolated comparison page served by Pages, from local source."""
import os
from pathlib import Path
import sys
from urllib.parse import unquote, urlsplit
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
origin = 'http://127.0.0.1:8162'


def serve(route):
    path = (root / unquote(urlsplit(route.request.url).path).lstrip('/')).resolve()
    if path.is_relative_to(root) and path.is_file():
        route.fulfill(path=str(path))
    else:
        route.fulfill(status=404, body='missing')


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),
                                 args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader'])
    for name in sys.argv[2:] or ['fork', 'yard']:
        assert name in ('fork', 'yard')
        page = browser.new_page(viewport=dict(width=1200, height=780))
        page.route(origin + '/**', serve)
        errors = []
        page.on('pageerror', lambda e: (errors.append(str(e)), print(e, flush=True)))
        page.on('console', lambda m: print(m.text[:200],flush=True) if m.type=='error' else None)
        page.goto(origin + '/parity.html?' + name)
        try:
            page.locator('img').wait_for(timeout=245000)
            report = page.locator('#report').inner_text()
            print(report, flush=True)
            assert not errors and '960×540' in report and 'weather 0' in report
            (out / (name+'.txt')).write_text(report)
            page.locator('img').screenshot(path=out / (name+'.png'))
        finally:
            page.screenshot(path=out / (name+'-page.png'))
            page.close()
    browser.close()
