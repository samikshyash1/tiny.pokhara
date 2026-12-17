"""Run against built static files with project-local Playwright and Chrome."""
import http.server
import threading
import functools
from playwright.sync_api import sync_playwright

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass

server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory='dist'))
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome',headless=True,args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
    page=browser.new_page(viewport={'width':1100,'height':720})
    page.set_default_timeout(60000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda msg:print(msg.type,msg.text[:300],flush=True) if msg.type in ('warning','error') else None)
    page.route('https://**/*',lambda route:route.abort())
    page.goto(f'http://127.0.0.1:{server.server_port}/')
    page.get_by_role('button',name='Girl',exact=True).click()
    page.get_by_role('button',name='Enter Pokhara').click()
    page.wait_for_selector('main canvas')
    page.wait_for_selector('.tile-status',state='hidden')
    page.wait_for_timeout(2500)
    print('loaded',page.locator('main').inner_text()[:300],errors,flush=True)
    page.screenshot(path='data/start.png')
    def button(label):
        return page.get_by_role('button',name=label,exact=True)
    page.get_by_text('Board microbus',exact=False).first.wait_for()
    page.keyboard.press('f')
    page.get_by_text('Request stop',exact=False).first.wait_for()
    page.screenshot(path='data/cabin.png')
    page.wait_for_timeout(2500)
    page.keyboard.press('f')
    page.get_by_text('Exit microbus',exact=False).first.wait_for()
    page.keyboard.press('f')
    button('Walk').wait_for()
    page.get_by_text('View',exact=True).click()
    assert button('Sunrise').get_attribute('aria-pressed') == 'true'
    button('Run pace').click()
    assert button('Run pace').get_attribute('aria-pressed') == 'true'
    page.get_by_label('Outfit').select_option(label='Jacket')
    cycle = page.get_by_label('Day / night cycle')
    cycle.check()
    for preset in ['Day', 'Night', 'Sunrise']:
        button(preset).click()
        assert button(preset).get_attribute('aria-pressed') == 'true'
        assert not cycle.is_checked()
    page.keyboard.press('Escape')
    button('Sound off').click()
    button('Sound on').wait_for()
    page.get_by_label('Audio settings').click()
    assert page.get_by_role('slider').count() == 6
    page.keyboard.press('Escape')
    for mode in ['Motorcycle','Scooter','Car','Microbus']:
        button('Drive').click()
        button(mode).click()
        page.keyboard.press('Escape')
        assert page.locator('main').get_attribute('data-mode')=='Drive'
        assert not page.locator('.vehicle-choices').count()
        page.keyboard.down('w')
        page.keyboard.down('a')
        page.wait_for_timeout(400)
        page.keyboard.up('a')
        page.keyboard.up('w')
        page.keyboard.press('h')
        page.keyboard.down('Space')
        page.wait_for_timeout(350)
        page.keyboard.up('Space')
    page.wait_for_timeout(1900)
    page.screenshot(path='data/microbus.png')
    button('Walk').click()
    page.keyboard.down('w')
    page.wait_for_timeout(400)
    page.keyboard.up('w')
    page.get_by_role('searchbox').fill('Prithvi Chowk')
    page.locator('.results button').nth(1).click()
    page.wait_for_selector('.place-card')
    page.wait_for_timeout(2000)
    print('selection',page.locator('.place-card').inner_text(),errors,flush=True)
    page.screenshot(path='data/search.png')
    for label in ['Walk route','Drive route']:
        button(label).click()
        page.wait_for_function("document.querySelector('.directions p')?.textContent.includes('min.')")
        print(page.locator('.directions').inner_text(),flush=True)
    page.screenshot(path='data/route.png')
    page.get_by_label('Close place details').click()
    button('Walk').click()
    page.get_by_text('View',exact=True).click()
    page.get_by_label('Rain and wet roads').check()
    button('Night').click()
    page.keyboard.press('Escape')
    page.wait_for_timeout(1900)
    page.screenshot(path='data/night.png')
    assert not errors,errors
    browser.close()
server.shutdown()
