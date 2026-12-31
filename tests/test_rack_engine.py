"""Run the rack engine's Node checks as part of the normal suite."""
import pathlib, subprocess, unittest

class RackEngineTests(unittest.TestCase):
    def test_engine(self):
        script = pathlib.Path(__file__).with_name('rack_engine_checks.js')
        result = subprocess.run(['node', '--test', str(script)], capture_output=True, text=True, timeout=60)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

if __name__ == '__main__':
    unittest.main()
