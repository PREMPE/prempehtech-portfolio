"""Browser checks for the simulated machines: accounts, sign-in, permissions, power and saved state."""
import functools, http.server, pathlib, threading, unittest
from playwright.sync_api import expect, sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[1]
SCRIPTS = ('directory', 'linux', 'gateway', 'systems', 'winshell', 'apps', 'gateway-apps', 'wireless', 'power', 'facility-apps', 'connection', 'printing', 'events', 'desktop')
OPEN = '''([id, role, off]) => { document.querySelectorAll('dialog').forEach(d => d.remove()); const d = document.createElement('dialog'), root = document.createElement('section'); d.append(root); document.body.append(d); d.showModal();
  PrempehDesktop.open({root, device: {id, role, room: 'room'}, network: () => ({machines: Object.fromEntries(off.map(m => [m, false]))}), power: !off.includes(id), onClose() { d.close(); }}); }'''

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args): pass

class RackDesktopTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.play = sync_playwright().start(); cls.browser = cls.play.chromium.launch()
    @classmethod
    def tearDownClass(cls): cls.browser.close(); cls.play.stop(); cls.server.shutdown(); cls.server.server_close()
    def setUp(self):
        self.context = self.browser.new_context(viewport={'width': 1366, 'height': 768}); self.page = self.context.new_page(); self.page.set_default_timeout(8000)
        self.errors = []; self.page.on('pageerror', lambda e: self.errors.append(str(e))); self.load()
    def tearDown(self): self.context.close(); self.assertEqual(self.errors, [])
    def load(self):
        self.page.goto(f'http://127.0.0.1:{self.server.server_port}/simulator/rack/index.html')
        for name in SCRIPTS:
            if not self.page.locator(f'script[src="{name}.js"]').count(): self.page.add_script_tag(url=f'{name}.js')
    def machine(self, name, role='workstation', off=()): self.page.evaluate(OPEN, [name, role, list(off)])
    def sign_in(self, user, password):
        p = self.page; p.get_by_label('Unlock').click(); p.get_by_label('User name').fill(user); p.get_by_label('Password', exact=True).fill(password); p.get_by_label('Sign in').click()
    def launch(self, title):
        p = self.page; p.get_by_label('Start', exact=True).click(); p.get_by_role('menuitem', name=title, exact=True).click(); return p.get_by_role('dialog', name=title)
    def edit(self, change): self.page.evaluate(f'''() => {{ const D = PrempehDirectory, S = PrempehSystems, k = 'prempeh.enterprise.'; let dir = JSON.parse(localStorage[k + 'directory.v1'] ?? 'null') ?? D.create(), sys = JSON.parse(localStorage[k + 'systems.v1'] ?? 'null') ?? S.create(dir); {change}; localStorage[k + 'directory.v1'] = JSON.stringify(dir); localStorage[k + 'systems.v1'] = JSON.stringify(sys); }}''')

    def test_account_made_on_the_server_works_on_a_workstation(self):
        p = self.page; self.machine('DC-01', 'domain-controller'); self.sign_in('Administrator', 'Training-Lab1'); p.get_by_role('button', name='Tools').click(); p.get_by_role('menuitem', name='Active Directory Users and Computers').click()
        console = p.get_by_role('dialog', name='Active Directory Users and Computers'); console.get_by_role('treeitem', name='Human Resources').click(); console.get_by_label('Create a new user in this folder').click(); form = p.get_by_role('dialog', name='New Object - User')
        form.get_by_label('First name').fill('Ama'); form.get_by_label('Last name').fill('Boateng'); form.get_by_label('User logon name:', exact=True).fill('aboateng'); form.get_by_role('button', name='Next').click(); form.get_by_label('Password:', exact=True).fill('Sunny-Day42'); form.get_by_label('Confirm').fill('Sunny-Day42'); form.get_by_role('button', name='Next').click(); form.get_by_role('button', name='Finish').click(); expect(console.locator('tr', has_text='Ama Boateng')).to_be_visible()
        self.load(); self.machine('HR-03'); self.sign_in('aboateng', 'Sunny-Day42'); p.get_by_label('New password').fill('Rainy-Day43'); p.get_by_label('Confirm password').fill('Rainy-Day43'); p.get_by_role('button', name='OK').click(); expect(p.get_by_label('Start', exact=True)).to_be_visible()
    def test_group_membership_opens_a_shared_folder(self):
        p = self.page
        def visit():
            self.machine('HR-03'); self.sign_in('dreyes', 'Welcome-Lab2'); files = self.launch('File Explorer'); address = files.get_by_label('Address'); address.fill('\\\\FS-01\\HR'); address.press('Enter'); return files
        expect(visit().get_by_role('alert')).to_contain_text('Access is denied'); self.edit("dir = D.setMember(dir, D.list(dir).find(o => o.name === 'HR-Staff').id, D.byLogon(dir, 'dreyes').id, true)"); expect(visit().get_by_text('Interview notes.txt')).to_be_visible()
    def test_power_loss_on_the_domain_controller_reaches_other_machines(self):
        p = self.page; self.machine('DC-01', 'domain-controller', ['DC-01']); expect(p.get_by_text('DC-01 has no power.')).to_be_visible(); self.machine('HR-03', off=['DC-01']); self.sign_in('mokafor', 'Welcome-Lab1'); expect(p.get_by_role('alert')).to_contain_text('domain isn’t available')
        p.get_by_label('User name').fill('.\\localadmin'); p.get_by_label('Password', exact=True).fill('Training-Local1'); p.get_by_label('Sign in').click(); expect(p.get_by_label('Start', exact=True)).to_be_visible()

    def test_everyday_programs_and_start_menu(self):
        p = self.page; self.load(); self.machine('ADMIN'); self.sign_in('.\\localadmin', 'Training-Local1')
        size = p.locator('dialog.at-computer').bounding_box(); self.assertEqual((size['width'], size['height']), (p.viewport_size['width'], p.viewport_size['height']))
        calc = self.launch('Calculator'); [calc.get_by_role('button', name=k, exact=True).click() for k in ('1', '2', 'Divide', '0', 'Equals')]; expect(calc.locator('output')).to_have_text('Error')
        p.keyboard.type('7*8-6'); p.keyboard.press('Enter'); expect(calc.locator('output')).to_have_text('50')
        note = self.launch('Notepad'); note.get_by_label('Notes').fill('Ask HR for the start date'); note.get_by_role('button', name='Save', exact=True).click()
        tasks = self.launch('Task Manager'); tasks.get_by_role('button', name='End Calculator').click(); expect(calc).to_have_count(0); expect(tasks.get_by_text('Calculator')).to_have_count(0)
        p.get_by_label('Show desktop').click(); expect(note).to_be_hidden(); p.get_by_label('Show desktop').click(); expect(note).to_be_visible()
        p.get_by_label('Search programs').click(); p.get_by_label('Find a program').fill('sett'); p.keyboard.press('Enter'); p.get_by_role('dialog', name='Settings').get_by_role('button', name='Alpine lake').click(); self.assertIn('alpine-lake.webp', p.locator('.area').evaluate('e => e.style.backgroundImage'))
        self.machine('ADMIN'); self.sign_in('.\\localadmin', 'Training-Local1'); self.assertIn('alpine-lake.webp', p.locator('.area').evaluate('e => e.style.backgroundImage')); expect(self.launch('Notepad').get_by_label('Notes')).to_have_value('Ask HR for the start date')
        self.machine('HR-01'); self.sign_in('.\\localadmin', 'Training-Local1'); self.assertIn('server-default.svg', p.locator('.area').evaluate('e => e.style.backgroundImage')); expect(self.launch('Notepad').get_by_label('Notes')).to_have_value('')

    def test_domain_controller_health(self):
        p = self.page; self.machine('DC-01', 'domain-controller'); self.sign_in('Administrator', 'Training-Lab1'); manager = p.get_by_role('dialog', name='Server Manager'); manager.get_by_role('button', name='AD DS', exact=True).click()
        before = p.evaluate("localStorage['prempeh.enterprise.directory.v1'] + JSON.stringify(JSON.parse(localStorage['prempeh.enterprise.systems.v1']).dns)"); manager.get_by_role('button', name='Check domain health').click(); expect(manager.get_by_role('status')).to_contain_text('All passed')
        self.assertEqual(p.evaluate("localStorage['prempeh.enterprise.directory.v1'] + JSON.stringify(JSON.parse(localStorage['prempeh.enterprise.systems.v1']).dns)"), before)
        manager.get_by_role('button', name='Show DC-01 in Active Directory').click(); console = p.get_by_role('dialog', name='Active Directory Users and Computers'); expect(console.get_by_role('treeitem', name='Domain Controllers')).to_have_attribute('aria-selected', 'true'); row = console.locator('tbody tr'); expect(row).to_have_count(1); expect(row).to_contain_text('DC-01')
        console.get_by_label('Properties').click(); sheet = p.get_by_role('dialog', name='DC-01 Properties'); expect(sheet).to_contain_text('dc-01.prempehtech.local'); sheet.get_by_role('button', name='Cancel').click(); console.get_by_label('Close', exact=True).click()
        services = self.launch('Services'); services.locator('tbody tr', has_text='DNS').click(); services.get_by_role('button', name='Stop', exact=True).click(); services.get_by_label('Close', exact=True).click(); expect(manager.get_by_role('status')).to_contain_text('Something has changed')
        manager.get_by_role('button', name='DNS', exact=True).click(); manager.get_by_role('button', name='Check again').click(); expect(manager.get_by_role('status')).to_contain_text('1 failed'); expect(manager.locator('tr', has_text='Domain records')).to_contain_text('Not tested')
        prompt = self.launch('Command Prompt'); prompt.get_by_role('textbox').fill('dcdiag'); prompt.get_by_role('textbox').press('Enter'); expect(prompt).to_contain_text('DC-01 failed test Connectivity')
        self.assertFalse(p.evaluate('PrempehDesktop.domainHealth(null).ok'))

    def test_firewall_rule_blocks_and_is_logged(self):
        p = self.page; self.machine('ADMIN'); self.sign_in('Administrator', 'Training-Lab1'); fw = self.launch('FW-01 Firewall'); expect(fw.locator('tbody tr')).to_have_count(3)
        def browse():
            fw.get_by_role('button', name='Test a connection…').click(); box = p.get_by_role('dialog', name='Connection Test'); box.get_by_label('From:').select_option('HR-03'); box.get_by_role('button', name='Test', exact=True).click(); return box
        box = browse(); expect(box.get_by_role('status')).to_contain_text('Delivered'); expect(box.get_by_role('status')).to_contain_text('192.0.2.2'); box.get_by_role('button', name='Close').last.click()
        fw.get_by_role('button', name='New rule…').click(); form = p.get_by_role('dialog', name='New Rule'); form.get_by_label('Name:').fill('Block websites'); form.get_by_label('Action:').select_option('deny'); form.get_by_label('Service:').select_option('https'); form.get_by_label('Place above the other rules').check(); form.get_by_role('button', name='OK').click()
        expect(fw.locator('tbody tr').first).to_contain_text('Block websites'); box = browse(); expect(box.get_by_role('status')).to_contain_text('Block websites'); box.get_by_role('button', name='Close').last.click()
        fw.get_by_role('treeitem', name='Traffic log').click(); expect(fw.locator('tbody tr').first).to_contain_text('Denied'); self.load(); self.machine('NOC-01'); self.sign_in('Administrator', 'Training-Lab1'); expect(self.launch('FW-01 Firewall').locator('tbody tr').first).to_contain_text('Block websites')

    def test_wireless_settings_reach_devices_and_monitoring(self):
        p = self.page; self.machine('ADMIN'); self.sign_in('Administrator', 'Training-Lab1'); wifi = self.launch('Wireless'); expect(wifi.locator('tbody tr')).to_have_count(4); wifi.get_by_role('treeitem', name='Devices').click(); phone = wifi.locator('tbody tr', has_text='Visitor’s phone'); expect(phone).to_contain_text('Online')
        wifi.get_by_role('treeitem', name='Networks').click(); wifi.locator('tbody tr', has_text='PrempehTech-Guest').click(); wifi.get_by_role('button', name='Edit…').click(); form = p.get_by_role('dialog', name='Edit PrempehTech-Guest'); form.get_by_label('Password:').fill('Changed-Lab2'); form.get_by_role('button', name='OK').click()
        wifi.get_by_role('treeitem', name='Devices').click(); expect(phone).to_contain_text('Not joined'); phone.click(); wifi.get_by_role('button', name='Check connection…').click(); expect(p.get_by_role('dialog', name='Connection check').get_by_role('status')).to_contain_text('password is wrong')
        self.load(); self.machine('NOC-01'); self.sign_in('Administrator', 'Training-Lab1'); wifi = self.launch('Wireless'); wifi.get_by_role('treeitem', name='Devices').click(); expect(wifi.locator('tbody tr', has_text='Visitor’s phone')).to_contain_text('Not joined')
        p.evaluate('() => { window.PrempehDesktop.reset(); }'); expect(wifi.locator('tbody tr', has_text='Visitor’s phone')).to_contain_text('Online'); wifi.get_by_label('Close', exact=True).click(); expect(self.launch('UPS Monitor')).to_contain_text('no battery backup')

    def test_troubleshooter_reports_and_repairs_an_address(self):
        p = self.page; self.edit("sys = S.setService(S.release(sys, 'FIN-01'), 'DC-01', 'DHCP', false)"); self.machine('FIN-01'); self.sign_in('.\\localadmin', 'Training-Local1'); tool = self.launch('Connection Troubleshooter'); expect(tool.get_by_role('status')).to_contain_text('ip address'); tool.get_by_role('button', name='Renew the address').click(); expect(tool).to_contain_text('No DHCP server answered.')
        tool.get_by_role('button', name='Report to IT…').click(); form = p.get_by_role('dialog', name='Report to IT'); form.get_by_label('What is wrong?').fill('The shared folder will not open'); form.get_by_role('button', name='Send').click(); expect(tool.get_by_role('button', name='Reported to IT')).to_be_disabled()
        self.load(); self.edit("sys = S.setService(sys, 'DC-01', 'DHCP', true)"); self.machine('NOC-01'); self.sign_in('Administrator', 'Training-Lab1'); desk = self.launch('Help Desk'); row = desk.locator('tbody tr', has_text='FIN-01'); expect(row).to_contain_text('The shared folder will not open'); expect(row).to_contain_text('Working now'); row.dblclick(); expect(p.get_by_role('dialog', name='Report 1: FIN-01')).to_contain_text('SALES-01'); p.keyboard.press('Escape'); row.click(); desk.get_by_role('button', name='Close report').click(); expect(desk).to_contain_text('No open reports.')

    def test_printer_setup_and_spooler_recovery(self):
        p = self.page; self.machine('ADMIN'); self.sign_in('Administrator', 'Training-Lab1'); tool = self.launch('Print Management'); expect(tool.locator('tbody tr')).to_have_count(1)
        tool.get_by_role('treeitem', name='Drivers').click(); tool.get_by_role('button', name='Add driver…').click(); p.get_by_role('dialog', name='Add Driver').get_by_role('button', name='Install').click(); expect(tool.locator('tbody')).to_contain_text('Office Color PS'); tool.get_by_role('treeitem', name='Printers').click(); tool.get_by_role('button', name='New printer…').click()
        form = p.get_by_role('dialog', name='New Printer'); form.get_by_label('Name:', exact=True).fill('Front-Color'); form.get_by_label('Port:').fill('prn-02'); form.get_by_label('Driver:').select_option('color'); form.get_by_role('button', name='OK').click(); expect(tool.locator('tbody tr', has_text='Front-Color')).to_contain_text('Ready')
        def staff():
            self.load(); self.machine('HR-03'); self.sign_in('mokafor', 'Welcome-Lab1'); return self.launch('Printers')
        mine = staff(); mine.get_by_role('button', name='Add printer…').click(); box = p.get_by_role('dialog', name='Add Printer'); box.get_by_label('Printers on FS-01:').select_option('Front-Color'); box.get_by_role('button', name='Add', exact=True).click(); row = mine.locator('tbody tr', has_text='Front-Color'); row.click(); mine.get_by_role('button', name='Print test page').click(); p.get_by_role('button', name='OK').click()
        mine.get_by_role('treeitem', name='Finished documents').click(); expect(mine.locator('tbody tr', has_text='Test page')).to_contain_text('Printed')
        self.load(); self.edit("const f = S.FAULTS.find(x => x.id === 'print-stuck'); [sys, dir] = f.make(sys, dir)"); self.machine('FS-01', 'server'); self.sign_in('Administrator', 'Training-Lab1'); tool = self.launch('Print Management'); expect(tool.locator('tbody tr', has_text='HR-Laser')).to_contain_text('document stuck')
        tool.get_by_role('treeitem', name='Spool folder').click(); bad = tool.locator('tbody tr', has_text='damaged'); bad.click(); tool.get_by_role('button', name='Delete file').click(); expect(p.get_by_text('The file is open in Print Spooler')).to_be_visible(); p.get_by_role('button', name='OK').click()
        prompt = self.launch('Command Prompt'); line = prompt.get_by_label('Command')
        for command in ['net stop spooler', r'del C:\Windows\System32\spool\PRINTERS\00002.SPL', 'net start spooler']: line.fill(command); line.press('Enter')
        expect(prompt).to_contain_text('started successfully'); prompt.get_by_label('Close', exact=True).click(); expect(bad).to_have_count(0); tool.get_by_role('treeitem', name='History').click(); expect(tool.locator('tbody tr', has_text='Interview schedule')).to_contain_text('Printed')

    def test_event_viewer_filters_and_reads_another_computer(self):
        p = self.page; self.machine('HR-03'); self.sign_in('mokafor', 'Not-The-Password1'); expect(p.get_by_role('alert')).to_contain_text('incorrect'); p.get_by_label('Password', exact=True).fill('Welcome-Lab1'); p.get_by_label('Sign in').click(); tool = self.launch('Event Viewer'); expect(tool).to_contain_text('No warnings or errors'); tool.get_by_role('treeitem', name='Security').click(); expect(tool).to_contain_text('Access is denied')
        self.machine('ADMIN'); self.sign_in('Administrator', 'Training-Lab1'); tool = self.launch('Event Viewer');
        def connect(name):
            tool.get_by_role('button', name='Connect to Another Computer…').click(); box = p.get_by_role('dialog', name='Select Computer'); box.get_by_label('Computer:').select_option(name); box.get_by_role('button', name='OK').click()
        connect('HR-03'); tool.get_by_role('treeitem', name='Security').click(); row = tool.locator('tbody tr', has_text='4625'); expect(row).to_have_count(1); row.dblclick(); box = p.get_by_role('dialog', name='Event Properties'); expect(box.locator('pre')).to_contain_text('bad password'); box.get_by_role('button', name='Newer').click(); expect(box.locator('pre')).to_contain_text('successfully logged on'); box.get_by_role('button', name='Close').last.click()
        connect('DC-01'); tool.get_by_role('treeitem', name='System', exact=True).click(); tool.get_by_role('button', name='Filter Current Log…').click(); form = p.get_by_role('dialog', name='Filter Current Log'); form.get_by_label('Event IDs:').fill('7036x'); form.get_by_role('button', name='OK').click(); p.get_by_role('dialog', name='Filter Current Log').last.get_by_role('button', name='OK').click()
        form.get_by_label('Event IDs:').fill('7036'); form.get_by_label('Keywords:').fill('DHCP'); form.get_by_role('button', name='OK').click(); expect(tool.locator('tbody tr')).to_have_count(1); expect(tool).to_contain_text('filtered, showing 1 of')
        prompt = self.launch('Command Prompt'); line = prompt.get_by_label('Command'); line.fill('wevtutil qe System /c:1 /rd:true'); line.press('Enter'); expect(prompt).to_contain_text('Event ID:'); prompt.get_by_label('Close', exact=True).click()
        self.load(); self.edit("sys = S.setService(sys, 'DC-01', 'DHCP', false)"); self.machine('DC-01', 'domain-controller'); self.sign_in('Administrator', 'Training-Lab1'); p.get_by_role('button', name='Tools').click(); p.get_by_role('menuitem', name='Event Viewer').click(); tool = p.get_by_role('dialog', name='Event Viewer'); tool.get_by_role('treeitem', name='System', exact=True).click(); tool.locator('tbody tr', has_text='7036').first.dblclick(); expect(p.get_by_role('dialog', name='Event Properties')).to_contain_text('The DHCP service entered the stopped state')

    def test_server_power_and_removal(self):
        p = self.page
        p.set_viewport_size({'width': 375, 'height': 812})
        p.goto(p.url + '?build')
        def hit(label):
            p.get_by_role('button', name=label, exact=True).first.click()
        hit('Server room')
        hit('Servers')
        hit('Mount DC-01 · U2–3')
        expect(p.get_by_text('Start server')).to_be_disabled()
        hit('Connect PSU A')
        hit('Connect PSU B')
        hit('Start server')
        hit('Trip PDU A')
        expect(p.locator('.cabinet')).to_contain_text('Online · Single feed')
        p.reload()
        expect(p.locator('.cabinet')).to_contain_text('Online · Single feed')
        hit('VMH-01')
        expect(p.get_by_text('Mount VMH-01 · U3–4')).to_have_count(0)
        hit('Mount VMH-01 · U4–5')
        hit('Connect PSU B')
        hit('Start server')
        expect(p.locator('#tasks')).to_contain_text('2 servers running')
        hit('Trip PDU B')
        hit('Restore PDU B')
        expect(p.locator('#tasks')).to_contain_text('0 servers running')
        hit('Remove server')
        expect(p.locator('#notice')).to_contain_text('Disconnect')
        hit('Disconnect PSU B')
        hit('Remove server')
        expect(p.locator('#tasks')).to_contain_text('1 / 3 servers mounted')
        self.assertLessEqual(p.evaluate('document.documentElement.scrollWidth'), 375)

    def test_build_patch_move_and_restore_domain(self):
        p = self.page
        p.goto(p.url + '?build')
        def button(name):
            return p.get_by_role('button', name=name, exact=True).first
        def click(name):
            button(name).click()
        def room(value):
            p.select_option('nav select', value=value)
        def install(machine):
            row = p.locator('.wiring').filter(has_text=machine)
            row.get_by_text('Run Cat6').click()
            row.get_by_text('Connect NIC' if machine == 'DC-01' else 'Connect PC').click()
        click('Human resources')
        install('HR-01')
        room('room')
        click('Mount DC-01 · U1–2')
        click('Connect PSU A')
        click('Start server')
        install('DC-01')
        for action in ['Rack', 'Mount SW-01', 'Supply sw-01', 'Power on sw-01']:
            click(action)
        for machine, port in [('DC-01', 1), ('HR-01', 2)]:
            p.locator('.patch-panel button').filter(has_text=machine).click()
            click(f'sw-01/{port}')
        button('sw-01/2').drag_to(button('sw-01/3'))
        click('sw-01/3')
        click('sw-01/1')
        expect(p.locator('#notice')).to_contain_text('occupied')
        p.reload()
        expect(p.locator('#tasks')).to_contain_text('2 live machine links')
        expect(p.locator('.patch-panel')).to_contain_text('sw-01/3')
        click('Power off sw-01')
        expect(p.locator('#tasks')).to_contain_text('0 live machine links')
        click('Power on sw-01')
        room('hr')
        click('Unplug PC')
        click('HR-01')
        self.sign_in('mokafor', 'Welcome-Lab1')
        expect(p.get_by_role('alert')).to_contain_text('domain isn’t available')
        click('← Human resources')
        click('Connect PC')
        click('HR-01')
        self.sign_in('mokafor', 'Welcome-Lab1')
        expect(p.get_by_label('Start', exact=True)).to_be_visible()

    def test_edge_wiring_and_recovery(self):
        self.page.set_viewport_size({"width": 375, "height": 812})
        p = self.page
        p.goto(p.url + '?build')
        def hit(name):
            p.get_by_role('button', name=name, exact=True).first.click()
        def status():
            return p.evaluate('network().edge')
        for action in ['Server room', 'Rack', 'Mount SW-01', 'Supply sw-01', 'Power on sw-01', '← Room', 'Edge']:
            hit(action)
        for device in ['router', 'firewall']:
            for action in ['Mount ', 'Connect power ', 'Start ']:
                hit(action + device)
        hit('LAN')
        hit('Outside')
        expect(p.locator('.edge [role=status]')).to_contain_text('Incompatible')
        for action in ['ISP fibre', 'WAN', 'Cat6', 'LAN', 'Outside', 'Inside', 'Uplink']:
            hit(action)
        self.assertTrue(status()['online'])
        self.assertLessEqual(p.evaluate("document.documentElement.scrollWidth"), 375)
        hit('Block guest internet')
        p.reload()
        self.assertTrue(status()['staff'])
        self.assertFalse(status()['guest'])
        hit('Simulate outage')
        self.assertFalse(status()['online'])
        self.assertTrue(status()['gateway'])
        hit('Restore ISP')
        hit('Unplug LAN')
        self.assertFalse(status()['transit'])
        hit('Unplug Inside')
        self.assertFalse(status()['gateway'])
        hit('Unplug ISP fibre')
        self.assertFalse(status()['fibre'])

    def test_damaged_cabinet_does_not_block_entry(self):
        p = self.page
        p.goto(p.url + '?build')
        for broken in [{}, {'feeds': {'A': True, 'B': True}, 'units': {'DC-01': None}}]:
            p.evaluate('bad => localStorage.setItem(key, JSON.stringify({...JSON.parse(localStorage.getItem(key)), cabinet:bad}))', broken)
            p.reload()
            expect(p.locator('#notice')).to_contain_text('damaged')
            expect(p.locator('.floor button')).to_have_count(6)

    def test_wireless_trace_inventory_and_battery(self):
        p = self.page
        p.set_viewport_size({'width': 375, 'height': 812})
        p.goto(p.url + '?build')
        def hit(name):
            p.get_by_role('button', name=name, exact=True).first.click()
        for action in ['Reception', 'Mount AP-01', 'Run AP cable', 'Connect AP']:
            hit(action)
        p.select_option('nav select', value='room')
        for action in ['Rack', 'Mount SW-01', 'Supply sw-01', 'Power on sw-01']:
            hit(action)
        p.locator('.patch-panel button').filter(has_text='AP-01').click()
        hit('sw-01/1')
        hit('Floor plan')
        expect(p.locator('.stock')).to_contain_text('AP-01 · Reception')
        p.select_option('[aria-label="Trace endpoint"]', value='AP-01')
        expect(p.locator('.trace')).to_contain_text('Core · VLAN 1')
        hit('Reception')
        hit('Join test client')
        p.reload()
        expect(p.locator('.facility').filter(has_text='Ceiling access point')).to_contain_text('Test client')
        hit('Disconnect AP')
        expect(p.locator('.facility').filter(has_text='Ceiling access point')).to_contain_text('Wi-Fi signal lost')
        p.select_option('nav select', value='room')
        for action in ['Install UPS', 'VMH-01', 'Mount VMH-01 · U1–2', 'Connect PSU A', 'Start server', 'Cut utility power']:
            hit(action)
        expect(p.locator('#tasks')).to_contain_text('1 servers running')
        for _ in range(15):
            hit('Advance 5 minutes')
        expect(p.locator('#tasks')).to_contain_text('0 servers running')
        hit('Restore utility power')
        hit('Advance 5 minutes')
        self.assertEqual(p.locator('progress').get_attribute('value'), '10')
        self.assertLessEqual(p.evaluate('document.documentElement.scrollWidth'), 375)

    def test_campus_repairs(self):
        p = self.page
        base = p.url + '?build'
        p.set_viewport_size({'width': 375, 'height': 812})
        def click(label):
            p.get_by_role('button', name=label, exact=True).first.click()
        for ticket, room, fix in [
            ('carrier', 'Remote site · Ottawa branch', 'Power on Ottawa demarc'),
            ('riser', 'Server room', 'Connect Floor 02 riser'),
            ('desk', 'Human resources', 'Connect PC'),
        ]:
            p.goto(base + '&ticket=' + ticket)
            expect(p.locator('aside h1')).to_contain_text('Repair')
            expect(p.locator('.floor svg')).to_have_count(1)
            self.assertLessEqual(p.evaluate('document.documentElement.scrollWidth'), 375)
            click(room)
            click(fix)
            p.reload()
            expect(p.locator('aside h1')).to_have_text('Service restored')
        p.goto(base)
        expect(p.locator('#tasks')).to_contain_text('0 cable runs')
        click('Floor 02 · Finance')
        click('Move FIN-01')
        scene = p.locator('.scene')
        scene.click(position={'x': 190, 'y': 85})
        marker = p.locator('.spot[data-value="FIN-01"]')
        before = marker.get_attribute('style')
        self.assertNotIn('left: 24%', before)
        p.reload()
        self.assertEqual(marker.get_attribute('style'), before)
        click("Trace FIN-01")
        expect(p.get_by_label("Trace endpoint")).to_have_value("FIN-01")
        click("Floor 02 · Finance")
        click('FIN-01')
        expect(p.get_by_label('Unlock')).to_be_visible()

    def test_campus_repull(self):
        p = self.page
        p.goto(p.url + '?build&ticket=copper')
        def click(label):
            p.get_by_role('button', name=label, exact=True).first.click()
        expect(p.locator('.trace')).to_contain_text('exceeds 90 m')
        click('Server room')
        click('Rack')
        click('Unplug sales-01/1 ↔ sw-01/3')
        p.select_option('nav select', value='sales')
        for name in ['Unplug PC', 'Remove run', 'Use tray', 'Run Cat6', 'Connect PC']:
            click(name)
        p.select_option('nav select', value='room')
        click('Rack')
        p.locator('.patch-panel button').filter(has_text='SALES-01').click()
        click('sw-01/3')
        expect(p.locator('aside h1')).to_have_text('Service restored')

    def test_build_facility_readings(self):
        p = self.page
        p.goto(p.url + '?build')
        def click(label):
            p.get_by_role('button', name=label, exact=True).first.click()
        click('Remote site · Ottawa branch')
        click('Mount AP-01')
        p.select_option('nav select', value='room')
        for action in ['Install UPS', 'Cut utility power', 'Advance 5 minutes']:
            click(action)
        p.reload()
        click('ADMIN')
        self.sign_in(r'.\localadmin', 'Training-Local1')
        monitor = self.launch('UPS Monitor')
        expect(monitor.locator('tr', has_text='Server cabinet runs on')).to_contain_text('Battery')
        monitor.get_by_role('treeitem', name='Outages').click()
        expect(monitor).to_contain_text('Still on battery')
        monitor.get_by_label('Close', exact=True).click()
        wifi = self.launch('Wireless')
        expect(wifi.locator('tbody tr')).to_have_count(2)
        expect(wifi.locator('tbody')).to_contain_text('Ottawa')

    def test_physical_printer(self):
        p = self.page
        p.goto(p.url + '?build')
        def click(label):
            p.get_by_role('button', name=label, exact=True).first.click()
        click('Human resources')
        click('Place PRN-01')
        row = p.locator('.wiring').filter(has_text='PRN-01')
        row.get_by_text('Run Cat6').click()
        click('Connect printer')
        click('Turn on PRN-01')
        click('Empty tray PRN-01')
        click('Simulate jam PRN-01')
        p.reload()
        panel = p.locator('.facility').filter(has_text='Network printers')
        expect(panel).to_contain_text('Paper jam')
        click('Clear jam PRN-01')
        expect(panel).to_contain_text('Out of paper')
        click('Load paper PRN-01')
        click('Turn off PRN-01')
        click('Store PRN-01')
        expect(p.locator('#notice')).to_contain_text('remove the cable')
        click('Unplug printer')
        click('Remove run')
        click('Store PRN-01')
        p.select_option('nav select', value='finance')
        click('Place PRN-01')
        expect(panel).to_contain_text('250 sheets')
        expect(row).to_contain_text('PP-20')

    def test_curriculum_practice_and_progress(self):
        p = self.page
        p.set_viewport_size({'width': 375, 'height': 812})
        p.goto(p.url.rsplit('/', 1)[0] + '/curriculum/')
        expect(p.locator('.row')).to_have_count(212)
        p.get_by_role('button', name='Networking').click()
        expect(p.locator('.row')).to_have_count(30)
        p.get_by_role('button', name='Clear').click()
        p.get_by_label('Search labs').fill('HOST01')
        p.locator('a.row[href="#HOST01"]').click()
        p.get_by_label('CPU virtualization').select_option('Enable VT-x')
        p.get_by_label('Proxmox installation target').select_option('Blank NVMe drive')
        p.get_by_label('Management bridge').select_option('vmbr0')
        address = p.get_by_label('Management IPv4')
        apply = p.get_by_role('button', name='Apply & test')
        address.fill('192.168.2.1')
        apply.click()
        expect(address).to_have_attribute('aria-invalid', 'true')
        expect(p.locator('.checks select')).to_have_count(0)
        address.fill('192.168.2.200')
        apply.click()
        verification = p.locator('.checks select')
        verify = p.get_by_role('button', name='Verify exercise')
        verification.select_option('ICMP echo alone')
        verify.click()
        expect(verification).to_be_enabled()
        verification.select_option('HTTPS on TCP 8006')
        verify.click()
        expect(verification).to_be_disabled()
        p.reload()
        expect(verification).to_be_disabled()
        p.get_by_role('link', name='All labs').click()
        p.get_by_label('Progress filter').select_option('done')
        expect(p.locator('.row')).to_have_count(1)
        expect(p.locator('.verified')).to_be_visible()
        self.assertEqual(p.evaluate('document.documentElement.scrollWidth'), 375)

    def test_3d_room_cabling_and_desk(self):
        p = self.page
        p.goto(p.url + '?build')
        if not p.evaluate("!!document.createElement('canvas').getContext('webgl2')"):
            self.skipTest('No WebGL2 renderer')
        def click(label):
            p.get_by_role('button', name=label, exact=True).first.click(timeout=30000)
        def point(x, y):
            # Wiring actions rebuild the scene. Wait for the next rendered
            # frame, including the initial texture decode on software WebGL.
            canvas = p.locator('.walk canvas[data-ready="true"]')
            expect(canvas).to_be_visible(timeout=30000)
            size = canvas.bounding_box()
            canvas.click(position={'x': size['width'] * x, 'y': size['height'] * y}, timeout=20000)
        click('IT manager')
        click('Explore in 3D')
        point(.5, .43)
        click('Run Cat6')
        point(.5, .43)
        click('Route lead')
        point(.65, .7)
        expect(p.locator('.wiring')).to_contain_text('desk lead')
        point(.5, .43)
        click('Connect lead')
        point(.5, .43)
        expect(p.get_by_text('Move desk', exact=True)).to_have_count(0)
        click('Unplug lead')
        point(.5, .43)
        click('Move desk')
        point(.69, .71)
        click('Forward')
        click('Turn left')
        click('Room photo')
        p.reload()
        self.assertNotIn('left: 50%', p.locator('.spot[data-value="IT-MGR"]').get_attribute('style'))
        expect(p.locator('.wiring')).to_contain_text('desk lead')

    def test_walk_between_departments(self):
        p = self.page
        p.goto(p.url + '?build')
        if not p.evaluate("!!document.createElement('canvas').getContext('webgl2')"):
            self.skipTest('No WebGL2 renderer')
        def click(label):
            p.get_by_role('button', name=label, exact=True).first.click(timeout=30000)
        click('Server room')
        click('Explore in 3D')
        click('Corridor')
        click('Enter Reception')
        expect(p.locator('nav select')).to_have_value('lobby')
        click('Corridor')
        canvas = p.locator('.walk canvas')
        canvas.focus()
        for _ in range(35):
            p.keyboard.press('w')
        click('Enter IT workshop')
        expect(p.locator('nav select')).to_have_value('support')
        click('Corridor')
        canvas.focus()
        for _ in range(14):
            p.keyboard.press('s')
        click('Lift to Floor 02')
        expect(p.locator('nav select')).to_have_value('finance')
        click('Corridor')
        canvas.focus()
        for _ in range(35):
            p.keyboard.press('w')
        click('Enter Sales & support')
        expect(p.locator('nav select')).to_have_value('sales')
        click('Room photo')
        expect(p.locator('.scene')).to_be_visible()

    def test_install_from_3d_rack(self):
        p = self.page
        p.set_viewport_size({'width': 1280, 'height': 720})
        p.goto(p.url + '?build')
        if not p.evaluate("!!document.createElement('canvas').getContext('webgl2')"):
            self.skipTest('No WebGL2 renderer')
        def click(label):
            p.get_by_role('button', name=label, exact=True).first.click()
        click('Server room')
        click('Explore in 3D')
        canvas = p.locator('.walk canvas[data-ready]')
        # Select the middle of U5 and use the 3D action bar only. Some controls
        # have the same names in the separate cabinet panel below the canvas.
        controls = p.locator('.walk ~ p + .bar')
        for x, actions in [(627, ['Install DC-01', 'Connect PSU A', 'Start server']),
                           (719, ['Install sw-01', 'Connect PDU', 'Power up'])]:
            for label in actions:
                canvas.click(position={'x': x, 'y': 213}, timeout=20000)
                # Each hardware action rebuilds the WebGL scene, including in software rendering.
                controls.get_by_role('button', name=label, exact=True).click(timeout=20000)
        p.reload()
        expect(p.locator('#tasks')).to_contain_text('1 servers running')
        expect(p.locator('#tasks')).to_contain_text('1 / 2 powered on')

    def test_phone_tap_shows_rack_actions(self):
        phone = self.browser.new_context(viewport={'width': 390, 'height': 664}, has_touch=True, is_mobile=True)
        self.addCleanup(phone.close)
        p = phone.new_page()
        p.on('pageerror', lambda e: self.errors.append(str(e)))
        p.goto(self.page.url + '?build')
        if not p.evaluate("!!document.createElement('canvas').getContext('webgl2')"):
            self.skipTest('No WebGL2 renderer')
        p.get_by_role('button', name='Server room', exact=True).first.tap()
        p.get_by_role('button', name='Explore in 3D', exact=True).first.tap()
        canvas = p.locator('.walk canvas[data-ready]')
        size = canvas.bounding_box(timeout=30000)
        # The server cabinet is in view on arrival, and its actions appear without scrolling by hand.
        canvas.tap(position={'x': size['width'] * .85, 'y': size['height'] * .45}, timeout=20000)
        action = p.get_by_role('button', name='Install DC-01', exact=True)
        expect(action).to_be_in_viewport(ratio=1)
        action.tap()
        expect(p.locator('#tasks')).to_contain_text('1 / 3 servers mounted')

    def test_console_records_outage_before_leaving(self):
        p = self.page
        p.goto(p.url + '?build&ticket=carrier')
        for name in ['Server room', 'Rack', 'Console']:
            p.get_by_role('button', name=name, exact=True).first.click()
        command = p.get_by_label('Switch command')
        def logged():
            return p.evaluate("""() => {
                const sys = JSON.parse(localStorage['prempeh.enterprise.systems.v1']);
                const viewer = window.PrempehEvents;
                return viewer.read(sys, 'HR-01', viewer.SYSTEM, {admin:true}).map(e=>e.id).filter(id=>id===27||id===32);
            }""")
        before = logged()
        for text in ['enable', 'configure terminal', 'interface gi0/1', 'shutdown', 'no shutdown']:
            command.fill(text)
            command.press('Enter')
        self.assertEqual(logged()[:2], [32, 27])
        self.assertEqual(logged()[2:], before)

if __name__ == '__main__': unittest.main()
