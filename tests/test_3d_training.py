"""Browser-only enterprise training. No cloud accounts or real machines are needed."""
import functools
import http.server
import os
import pathlib
import threading
import unittest

from playwright.sync_api import expect, sync_playwright


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class TrainingTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        root = pathlib.Path(__file__).resolve().parents[1]
        handler = functools.partial(Quiet, directory=str(root))
        cls.server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.url = f'http://127.0.0.1:{cls.server.server_port}/simulator/rack/'
        cls.play = sync_playwright().start()
        cls.browser = cls.play.chromium.launch(executable_path=os.getenv('PLAYWRIGHT_CHROMIUM_EXECUTABLE'))

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.play.stop()
        cls.server.shutdown()
        cls.server.server_close()

    def setUp(self):
        self.p = self.browser.new_page(viewport={'width': 1366, 'height': 850})
        self.p.set_default_timeout(8000)
        self.errors = []
        self.p.on('pageerror', lambda e: self.errors.append(str(e)))
        self.p.goto(self.url + '?build&learn')

    def tearDown(self):
        self.p.close()
        self.assertEqual(self.errors, [])

    def click(self, *labels):
        for label in labels:
            self.p.get_by_role('button', name=label, exact=True).first.click()

    def field(self, name, value):
        self.p.get_by_label(name, exact=True).fill(value)

    def signin(self, user, password):
        self.p.get_by_label('Unlock').click()
        self.field('User name', user)
        self.field('Password', password)
        self.p.get_by_label('Sign in', exact=True).click()

    def test_domain_to_employee(self):
        p = self.p
        p.evaluate("localStorage.setItem('prempeh.enterprise.build.v1','original save')")
        self.click('Enter Server room', 'Mount DC-01 · U1–2', 'Connect PSU A',
                   'Start server', 'Connect NIC', 'Open DC-01')
        self.field('Password', 'Training-Local1')
        self.click('Sign in', 'Add roles and features')
        expect(p.locator('.dc-error')).to_contain_text('static IPv4')
        self.click('Configure this local server', 'Ethernet · IPv4 address assigned by DHCP')
        for name, value in [('IP address', '10.20.10.6'), ('Subnet mask', '255.255.255.0'),
                            ('Default gateway', '10.20.10.1'), ('Preferred DNS server', '10.20.10.5')]:
            self.field(name, value)
        self.click('OK')
        expect(p.locator('.dc-error')).to_contain_text('IP address')
        self.field('IP address', '10.20.10.5')
        self.click('OK', 'Add roles and features')
        for label in ['Active Directory Domain Services', 'DNS Server']:
            p.get_by_label(label, exact=True).check()
        self.click('Next', 'Install', 'Promote this server to a domain controller')
        self.field('Root domain name', 'prempehtech.local')
        self.click('Next')
        expect(p.locator('.dc-error')).to_contain_text('new forest')
        p.get_by_label('Deployment operation').select_option('new')
        self.click('Next')
        self.field('NetBIOS domain name', 'PREMPEHTECH')
        self.field('DSRM password', 'Demo-1234')
        self.field('Confirm DSRM password', 'Demo-1235')
        self.click('Next')
        expect(p.locator('.dc-error')).to_contain_text('matching')
        self.field('Confirm DSRM password', 'Demo-1234')
        self.click('Next', 'Install')
        self.assertNotIn('Demo-1234', p.evaluate('JSON.stringify(localStorage)'))
        p.reload()
        self.click('Open DC-01')
        self.field('Password', 'Training-Local1')
        self.click('Sign in', 'Restart now')
        p.locator('dialog').wait_for(state='detached')
        self.click('Open DC-01')
        self.signin('Administrator', 'Training-Lab1')
        p.get_by_role('button', name='Tools', exact=True).wait_for()
        self.click('← Server room')
        small = p.locator('#shift small').first
        expect(small).to_contain_text('STEP 13 OF 13')
        admin = p.locator('.wiring', has_text='ADMIN')
        admin.get_by_role('button', name='Unplug PC').click()
        self.click('Run checks')
        expect(p.locator('dialog')).to_contain_text('Some checks failed')
        self.click('Close')
        admin.get_by_role('button', name='Connect PC').click()
        self.click('Run checks')
        expect(p.locator('dialog')).to_contain_text('+100 practice XP')
        expect(p.locator('dialog details')).to_contain_text('Active Directory and DNS are running')
        self.click('Close', 'Run checks')
        expect(p.locator('dialog')).to_contain_text('already awarded')
        p.locator('dialog.job-board').get_by_role('button', name='Next · Provision an HR employee').click()
        self.click('Open DC-01')
        self.signin('Administrator', 'Training-Lab1')
        self.click('Tools')
        p.get_by_role('menuitem', name='Active Directory Users and Computers').click()
        console = p.get_by_role('dialog', name='Active Directory Users and Computers')
        console.get_by_role('treeitem', name='Human Resources').click()
        console.get_by_label('Create a new user in this folder').click()
        form = p.get_by_role('dialog', name='New Object - User')
        form.get_by_label('First name').fill('Ama')
        form.get_by_label('Last name').fill('Boateng')
        form.get_by_label('User logon name:', exact=True).fill('aboateng')
        form.get_by_role('button', name='Next').click()
        form.get_by_label('Password:', exact=True).fill('Sunny-Day42')
        form.get_by_label('Confirm').fill('Sunny-Day42')
        form.get_by_role('button', name='Next').click()
        form.get_by_role('button', name='Finish').click()
        console.locator('tr', has_text='Ama Boateng').dblclick()
        p.get_by_role('tab', name='Member Of').click()
        self.click('Add…')
        p.get_by_label('Select a group:').select_option(label='HR-Staff')
        p.get_by_role('dialog', name='Select Groups').get_by_role('button', name='OK').click()
        p.get_by_role('dialog', name='Ama Boateng Properties').get_by_role('button', name='OK').click()
        self.click('← Server room')
        expect(small).to_contain_text('STEP 8 OF 8')
        self.click('Run checks')
        expect(small).to_contain_text('ALL 8 STEPS DONE')
        expect(p.locator('dialog')).to_contain_text('+100 practice XP')
        p.locator('dialog.job-board').get_by_role('button', name='Next · Bring the new employee online').click()
        self.click('Open DC-01')
        self.signin('Administrator', 'Training-Lab1')
        self.click('Tools')
        p.get_by_role('menuitem', name='Services', exact=True).click()
        services = p.get_by_role('dialog', name='Services', exact=True)
        services.locator('tr', has_text='DHCP').click()
        services.get_by_role('button', name='Start', exact=True).click()
        self.click('← Server room', 'Enter Human resources')
        expect(small).to_contain_text('STEP 4 OF 9')
        outlet = p.locator('.wiring', has_text='HR-01')
        outlet.get_by_role('button', name='Run Cat6').click()
        outlet.get_by_role('button', name='Connect PC').click()
        expect(small).to_contain_text('STEP 6 OF 9')
        self.click('Open rack')
        p.locator('.patch-panel button', has_text='HR-01').click()
        self.click('sw-01/3', 'Enter Human resources', 'Open HR-01')
        self.signin('aboateng', 'Sunny-Day42')
        p.get_by_label('New password').fill('Rainy-Day43')
        p.get_by_label('Confirm password').fill('Rainy-Day43')
        self.click('OK')
        expect(p.get_by_label('Start', exact=True)).to_be_visible()
        self.click('← Human resources')
        expect(small).to_contain_text('STEP 9 OF 9')
        self.click('Run checks')
        expect(p.locator('dialog')).to_contain_text('+100 practice XP')
        p.reload()
        expect(p.locator('aside small').first).to_contain_text('300 PRACTICE XP')
        self.assertEqual(p.evaluate("localStorage.getItem('prempeh.enterprise.build.v1')"), 'original save')

    def test_phone_work_order_and_practice_record(self):
        p = self.p
        p.set_viewport_size({'width': 390, 'height': 844})
        p.get_by_label('Guidance level').select_option('intermediate')
        expect(p.locator('.job-hint')).to_have_count(0)
        self.click('Hint')
        expect(p.locator('.job-hint')).to_be_visible()
        self.click('Work orders')
        expect(p.locator('.job-row')).to_have_count(215)
        p.get_by_label('Search work orders').fill('HOST01')
        p.locator('.job-row').last.click()
        self.click('Enter Server room', 'Open HOST01')
        p.get_by_label('CPU virtualization').select_option('Enable VT-x')
        p.get_by_label('Proxmox installation target').select_option('Blank NVMe drive')
        p.get_by_label('Management bridge').select_option('vmbr0')
        p.get_by_label('Management IPv4').fill('192.168.2.200')
        self.click('Apply & test')
        verification = p.locator('.checks select')
        verification.select_option('HTTPS on TCP 8006')
        self.click('Verify exercise')
        expect(verification).to_be_disabled()
        self.click('Close')
        p.reload()
        expect(p.locator('#shift')).to_contain_text('HOST01')
        expect(p.locator('aside small').first).to_contain_text('25 PRACTICE XP')
        self.assertEqual(p.evaluate('document.documentElement.scrollWidth'), 390)
        p.route('https://**/*', lambda route: route.abort())
        p.get_by_role('link', name='Practice record').click()
        expect(p.locator('#practiceRank')).to_contain_text('25 practice XP')
        p.wait_for_function('''() => document.querySelector('#practiceRank').getBoundingClientRect().top >=
                            document.querySelector('.site-header').getBoundingClientRect().bottom''')
        self.click('Ranked system administration labs')
        expect(p.locator('.track-tab[data-track="sysadmin"]')).to_have_attribute('aria-selected', 'true')

    def test_new_zone_and_planned_dhcp(self):
        p = self.p
        self.click('Enter Server room', 'Mount DC-01 · U1–2', 'Connect PSU A', 'Start server', 'Connect NIC')
        p.evaluate("""() => {
          const C = Commission, forest = {forest: 'new', domain: C.name, dns: true, gc: true, netbios: 'PREMPEHTECH', recovery: 'Demo-1234', confirm: 'Demo-1234'};
          let sys = C.configure(PrempehDesktop.trainingState().sys, C.adapter, null);
          for (const [step, values] of [['roles', {ad: true, dns: true}], ['promote', forest]]) sys = C.advance(sys, step, values, null);
          localStorage.setItem('prempeh.training.systems.v1', JSON.stringify(sys));
        }""")
        records = "() => JSON.parse(localStorage['prempeh.training.systems.v1']).dns.records.map(r => r.name).sort()"
        self.assertEqual(p.evaluate(records), [])
        p.reload()
        self.click('Open DC-01')
        self.field('Password', 'Training-Local1')
        self.click('Sign in', 'Restart now')
        p.locator('dialog').wait_for(state='detached')
        self.assertEqual(p.evaluate(records), ['@', 'admin', 'dc-01'])
        self.click('Open DC-01')
        self.signin('Administrator', 'Training-Lab1')
        manager = p.get_by_role('dialog', name='Server Manager')
        expect(manager).to_contain_text('DHCP starts in Lab 3')
        expect(manager.locator('.stopped')).to_have_count(0)
        self.click('Tools')
        p.get_by_role('menuitem', name='Services', exact=True).click()
        services = p.get_by_role('dialog', name='Services', exact=True)
        expect(services).to_contain_text('off on purpose until Lab 3')
        for action in ('Start', 'Stop'):
            services.locator('tr', has_text='DHCP').click()
            services.get_by_role('button', name=action, exact=True).click()
        expect(services).not_to_contain_text('on purpose')
        services.get_by_label('Close', exact=True).click()
        expect(manager.locator('.stopped').first).to_be_visible()
