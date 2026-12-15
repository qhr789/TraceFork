from playwright.sync_api import sync_playwright
from pathlib import Path
import json,sys,os

D=Path(__file__).resolve().parent.parent
EV=D/'private'/'ui-test'; EV.mkdir(parents=True,exist_ok=True)
base='http://127.0.0.1:4173'
offline=(D/'demo/TraceFork.html').as_uri()
issues=[]
def run(p):
    b=p.chromium.launch(executable_path=os.environ.get('CHR'),headless=True,args=['--disable-gpu','--disable-dev-shm-usage'])
    def page(url,w,h):
        x=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1.25,accept_downloads=True,reduced_motion='reduce')
        x.on('pageerror',lambda err:issues.append(str(err)));x.on('requestfailed',lambda r:issues.append(r.url))
        x.set_default_timeout(2400);x.goto(url);x.wait_for_selector('[data-act="answer"]')
        return x
    x=page(base,1440,938)
    def shot(n,full=False):
        x.evaluate('window.scrollTo(0,0)');x.wait_for_timeout(95)
        x.screenshot(path=EV/(n+'.png'),full_page=full)
        print(n,'width',x.evaluate('document.body.scrollWidth'),'height',x.evaluate('document.body.scrollHeight'),flush=True)
        assert x.evaluate('document.body.scrollWidth<=innerWidth+1')
    def click(s):x.locator(s).first.click()
    def act(s):click('[data-act="'+s+'"]')
    def to(s):click('[data-to="'+s+'"]')
    def ans(v):click('[data-act="answer"][data-val="'+v+'"]')
    shot('01-entry')
    ans('E');shot('02-split')
    ans('M');ans('M');shot('03-report')
    assert '把字节当作独立块' in x.locator('h1').inner_text()
    act('original');shot('04-workshop')
    act('prev');act('next');act('compress');assert x.locator('#data').input_value()=='0x0 0x1'
    x.locator('#data').fill('0 8 0 16 8');x.locator('#rule').select_option('fifo');click('#experiment button[type=submit]')
    shot('05-fifo');assert '最终输出不同' in x.locator('#main').inner_text()
    act('back');click('[data-act="transfer"][data-val="H"]');shot('06-transfer',True)
    with x.expect_download() as dl:act('export')
    dl.value.save_as(EV/'student.json')
    to('class');x.set_input_files('#import',str(EV/'student.json'));x.wait_for_selector('.metric')
    assert '1 / 1' in x.locator('#main').inner_text()
    act('clearClass');act('classDemo');x.evaluate("document.querySelector('#notice').textContent=''");shot('07-class')
    to('results');shot('08-results')
    click('[data-act="scenario"][data-index="2"]');click('[data-act="method"][data-strict="true"]');shot('09-random')
    assert '2.3%' in x.locator('#main').inner_text()
    to('learn');click('[data-act="domain"][data-key="lower"]');shot('10-lower')
    act('demo');shot('11-lower-report');act('witness');shot('12-lower-lab')
    x.locator('#data').fill('3 2');click('#experiment button[type=submit]');assert '非递减' in x.locator('#customError').inner_text()
    to('learn');click('[data-act="domain"][data-key="page"]');shot('12b-page')
    act('demo');assert '直接当成纯 LRU' in x.locator('h1').inner_text()
    act('witness');assert x.locator('#data').input_value()=='1 2 3 1 4'
    shot('12c-clock-lab')
    x.close()
    x=page(offline,390,844);shot('13-mobile',True);ans('E');ans('M');ans('M');shot('14-mobile-result',True)
    act('witness');shot('15-mobile-lab',True);to('results');shot('16-mobile-exp',True)
    to('learn');act('reset');click('[data-act="strict"][data-strict="true"]')
    for _ in range(6):act('skip')
    assert '证据不足' in x.locator('h1').inner_text()
    assert not issues,issues
    print('BROWSER PASS: online + file://, all three modules, quiz, replay, transfer, report, class, results, strict abstention, invalid input',flush=True)
    b.close()
import subprocess,time
server=subprocess.Popen(['node','server.js'],cwd=D)
try:
    time.sleep(.35)
    with sync_playwright() as p:run(p)
finally: server.terminate()
