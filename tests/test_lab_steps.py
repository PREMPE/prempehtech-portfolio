"""The written steps finish each ticket and exercise when they are followed on a phone."""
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


class LabStepsTests(unittest.TestCase):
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
        self.p = self.browser.new_page(viewport={'width': 390, 'height': 844}, has_touch=True)
        self.p.set_default_timeout(8000)
        self.errors = []
        self.p.on('pageerror', lambda e: self.errors.append(str(e)))

    def tearDown(self):
        self.p.close()
        self.assertEqual(self.errors, [])

    def click(self, *labels):
        for label in labels:
            self.p.get_by_role('button', name=label, exact=True).first.click()

    def at(self, number, total):
        """The page is waiting for this step, and the steps window agrees."""
        expect(self.p.locator('#shift small').first).to_contain_text(f'STEP {number} OF {total}')

    def finished(self, total):
        expect(self.p.locator('#shift small').first).to_contain_text(f'ALL {total} STEPS DONE')
        self.click(f'Show all {total} steps')
        expect(self.p.locator('dialog .lab-steps li.done')).to_have_count(total)
        self.assertEqual(self.p.evaluate('document.documentElement.scrollWidth'), 390)
        self.click('Close')

    def room(self, name):
        self.p.get_by_label('Change room').select_option(label=name)

    def test_network_ticket(self):
        p = self.p
        p.goto(self.url)
        self.at(1, 7)
        self.click('IT manager', 'Accept ticket')
        self.at(2, 7)
        self.click('Rack')
        p.get_by_role('button', name='Mount SW-01').first.click()
        p.get_by_role('button', name='Mount SW-02').first.click()
        self.at(3, 7)
        for pc, port in (('Staff PC A', 'sw-01/1'), ('Guest PC A', 'sw-01/2'),
                         ('Staff PC B', 'sw-02/1'), ('Guest PC B', 'sw-02/2')):
            self.click(pc, port)
        self.at(4, 7)
        self.click('sw-01/24', 'sw-02/24')
        self.at(5, 7)
        self.click('Show all 7 steps')
        commands = p.locator('dialog [aria-current] pre').inner_text().split('\n')
        self.click('Close', 'Console')
        for switch in ('SW-01', 'SW-02'):
            self.click(switch)
            for command in commands:
                p.get_by_label('Switch command').fill(command)
                self.click('Send')
        self.click('← Room', 'Floor plan', 'Human resources')
        self.at(7, 7)
        self.click('Run network tests')
        self.finished(7)

    def test_repair_tickets(self):
        p = self.p
        for ticket, total in (('carrier', 3), ('riser', 3), ('copper', 8), ('desk', 3)):
            with self.subTest(ticket=ticket):
                p.goto(self.url + '?build&ticket=' + ticket)
                self.at(1, total)
                if ticket == 'carrier':
                    self.click('Remote site · Ottawa branch', 'Power on Ottawa demarc')
                elif ticket == 'riser':
                    self.click('Server room', 'Connect Floor 02 riser')
                elif ticket == 'desk':
                    self.click('Human resources')
                    p.locator('.wiring', has_text='HR-01').get_by_role('button', name='Connect PC').click()
                else:
                    self.click('Floor 02 · Sales & support')
                    row = p.locator('.wiring', has_text='SALES-01')
                    row.get_by_role('button', name='Unplug PC').click()
                    self.at(3, 8)
                    self.room('Server room')
                    self.click('Rack')
                    p.get_by_role('button', name='Unplug').filter(has_text='sales-01').click()
                    self.at(4, 8)
                    self.click('← Room')
                    self.room('Sales & support')
                    for name in ('Remove run', 'Use tray'):
                        row.get_by_role('button', name=name).click()
                    self.at(6, 8)
                    for name in ('Run Cat6', 'Connect PC'):
                        row.get_by_role('button', name=name).click()
                    self.at(7, 8)
                    self.room('Server room')
                    self.click('Rack')
                    p.locator('.patch-panel button', has_text='SALES-01').click()
                    self.click('sw-01/3')
                expect(p.locator('aside h1')).to_have_text('Service restored')
                self.finished(total)

    def test_lab_steps_stay_open_inside_the_server(self):
        p = self.p
        p.goto(self.url + '?build&learn')
        self.at(1, 13)
        self.click('Enter Server room')
        for number, name in enumerate(('Mount DC-01 · U1–2', 'Connect PSU A', 'Start server', 'Connect NIC'), 2):
            self.at(number, 13)
            self.click(name)
        self.at(6, 13)
        self.click('Open DC-01', 'Steps')
        steps = p.get_by_role('dialog', name='Steps')
        expect(steps.locator('[aria-current]')).to_contain_text('Training-Local1')
        expect(steps.locator('.done')).to_have_count(5)
        expect(steps).to_contain_text('10.20.10.5')
        steps.get_by_role('button', name='Close').click()
        expect(p.get_by_label('Password', exact=True)).to_be_visible()

    def test_exercise_steps(self):
        p = self.p
        p.goto(self.url + 'curriculum/#NET03')
        guide = p.locator('.lab-guide')
        expect(guide.locator('li')).to_have_count(7)
        expect(guide).not_to_contain_text('172.16.20.50')
        guide.locator('li', has_text='Static IPv4').get_by_role('button', name='Show answer').click()
        expect(guide).to_contain_text('172.16.20.50')
        expect(guide).not_to_contain_text('172.16.20.60')
        self.click('Show all answers')
        for label, value in zip(('Static IPv4', 'Prefix length', 'Gateway'), guide.locator('.answer').all_inner_texts()):
            p.get_by_label(label).fill(value)
        self.click('Apply & test')
        p.locator('.checks select').select_option(guide.locator('.answer').last.inner_text())
        self.click('Verify exercise')
        expect(p.locator('.checks')).to_contain_text('✓ Verified')
        self.assertEqual(p.evaluate('document.documentElement.scrollWidth'), 390)
        # In the building, only Beginner guidance offers the answers.
        p.goto(self.url + '?build&learn&order=NET03')
        p.get_by_label('Guidance level').select_option('advanced')
        self.click('Enter Network operations', 'Open NET03')
        guide = p.locator('.lab-guide')
        expect(guide.locator('li').first).to_be_hidden()
        guide.locator('summary').click()
        expect(guide.locator('li').first).to_be_visible()
        expect(guide.get_by_role('button')).to_have_count(0)


if __name__ == '__main__':
    unittest.main()
