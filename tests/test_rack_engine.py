"""Run the rack engine and command-line Node checks as part of the normal suite."""
import pathlib, subprocess, unittest

class RackEngineTests(unittest.TestCase):
    def check(self, name):
        script = pathlib.Path(__file__).with_name(name)
        result = subprocess.run(['node', '--test', str(script)], capture_output=True, text=True, timeout=60)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    def test_engine(self): self.check('rack_engine_checks.js')
    def test_command_line(self): self.check('rack_cli_checks.js')
    def test_directory(self): self.check('rack_directory_checks.js')
    def test_systems(self): self.check('rack_systems_checks.js')
    def test_gateway(self): self.check('rack_gateway_checks.js')
    def test_facilities(self): self.check('rack_facility_checks.js')
    def test_connection(self): self.check('rack_connection_checks.js')
    def test_printing(self): self.check('rack_printing_checks.js')
    def test_events(self): self.check('rack_events_checks.js')
    def test_curriculum(self): self.check("rack_curriculum_checks.js")

if __name__ == '__main__':
    unittest.main()
