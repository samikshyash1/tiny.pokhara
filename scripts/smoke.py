"""Run against built static files with project-local Playwright and Chrome."""
from pathlib import Path
import http.server
import threading
import functools
from playwright.sync_api import sync_playwright

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass

out = Path('data/browser')
out.mkdir(exist_ok=True, parents=True)
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory='dist'))
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome',headless=True,args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
    page=browser.new_page(viewport={'width':1100,'height':720})
    page.set_default_timeout(150000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    def log(msg):
        if msg.type in ('warning','error'):
            print(msg.type,msg.text[:500],flush=True)
        if 'THREE.WebGLProgram' in msg.text or 'GL_INVALID' in msg.text:
            errors.append(msg.text)
    page.on('console',log)
    page.on('crash',lambda _:errors.append('Renderer crashed'))
    page.add_init_script('''{
        window.radioNotes = 0;
        const connect = AudioNode.prototype.connect;
        AudioNode.prototype.connect = function(destination,...args) {
            if (destination instanceof BiquadFilterNode && destination.type==='lowpass'
                && destination.frequency.value===3900) window.radioNotes++;
            return connect.call(this,destination,...args);
        };
    }''')
    page.route('https://**/*',lambda route:route.abort())
    page.goto(f'http://127.0.0.1:{server.server_port}/')
    page.get_by_role('button',name='Girl').click()
    page.locator('dialog canvas').wait_for()
    page.get_by_role('button',name='Face',exact=True).click()
    page.get_by_role('button',name='Bob',exact=True).click()
    page.get_by_role('button',name='Outfit',exact=True).click()
    page.get_by_label('fabric 3',exact=True).click()
    page.screenshot(path=out/'wardrobe.png')
    page.get_by_role('button',name='Enter Pokhara').click()
    page.wait_for_selector('main canvas')
    page.wait_for_selector('.tile-status',state='hidden')
    page.wait_for_timeout(2500)
    print('loaded',page.locator('main').inner_text()[:300],errors,flush=True)
    page.screenshot(path='data/browser/start.png')
    def button(label):
        return page.get_by_role('button',name=label,exact=True)
    # Entering Pokhara is the gesture that starts the street sound.
    button('Sound on').wait_for()
    assert page.evaluate('window.radioNotes') == 0
    page.get_by_text('Board microbus',exact=False).first.wait_for()
    page.keyboard.press('f')
    page.get_by_text('Request stop',exact=False).first.wait_for()
    page.wait_for_function('window.radioNotes > 0')
    page.screenshot(path='data/browser/cabin.png')
    page.wait_for_timeout(2500)
    page.keyboard.press('f')
    page.get_by_text('Exit microbus',exact=False).first.wait_for()
    page.keyboard.press('f')
    button('Walk').wait_for()
    notes=page.evaluate('window.radioNotes')
    page.wait_for_timeout(800)
    assert page.evaluate('window.radioNotes') == notes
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
    page.screenshot(path='data/browser/microbus.png')
    button('Walk').click()
    page.keyboard.down('w')
    page.wait_for_timeout(400)
    page.keyboard.up('w')
    page.get_by_role('searchbox').fill('Prithvi Chowk')
    page.locator('.results button').nth(1).click()
    page.wait_for_selector('.place-card')
    page.wait_for_timeout(2000)
    print('selection',page.locator('.place-card').inner_text(),errors,flush=True)
    page.screenshot(path='data/browser/search.png')
    for label in ['Walk route','Drive route']:
        button(label).click()
        page.wait_for_function("document.querySelector('.directions p')?.textContent.includes('min.')")
        print(page.locator('.directions').inner_text(),flush=True)
    page.screenshot(path='data/browser/route.png')
    page.get_by_label('Close place details').click()
    button('Walk').click()
    page.get_by_text('View',exact=True).click()
    page.get_by_label('Rain and wet roads').check()
    button('Night').click()
    page.keyboard.press('Escape')
    page.wait_for_timeout(1900)
    page.screenshot(path='data/browser/night.png')
    page.set_viewport_size({'width':390,'height':844})
    page.get_by_text('View',exact=True).click()
    button('Edit character').click()
    page.get_by_role('dialog').wait_for()
    assert page.locator('dialog').evaluate('d=>d.scrollWidth<=d.clientWidth+1')
    page.screenshot(path=out/'mobile.png')
    button('Save character').click()
    page.get_by_role('dialog').wait_for(state='hidden')
    page.reload()
    assert button('Girl').get_attribute('aria-pressed') == 'true'
    assert page.get_by_label('hairstyle').input_value() == 'Bob'
    assert page.get_by_label('fabric 3',exact=True).get_attribute('aria-pressed') == 'true'
    assert page.locator('dialog').get_by_label('outfit').input_value() == 'Jacket'
    assert not errors,errors
    browser.close()
server.shutdown()
