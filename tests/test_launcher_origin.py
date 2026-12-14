import sys
import unittest
from unittest.mock import patch, call
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import launch_planview as launcher
import server


class LauncherOrigin(unittest.TestCase):
    def setUp(self):
        self.info = dict(instance=launcher.INSTANCE_ID, settingsVersion=2, app='planview',
                         interpreterVersion=8,model='gpt-6-luna',reasoning='high')

    def test_interpreter_matches_backend_and_origin_never_moves(self):
        self.assertEqual(launcher.INTERPRETER_VERSION,server.INTERPRETER_VERSION)
        self.assertTrue(launcher.current_server(dict(self.info,interpreterVersion=server.INTERPRETER_VERSION)))
        with patch.object(launcher,'status',return_value=None) as status, \
             patch.object(launcher,'available',return_value=False) as available, self.assertRaises(SystemExit):
            launcher.main()
        self.assertEqual(status.call_args_list,[call(4174)])
        self.assertEqual(available.call_args_list,[call(4174)])

    def test_restart_requires_matching_identity_and_idle_listener(self):
        with patch.object(launcher.sys,'platform','darwin'),patch.object(launcher,'subprocess',wraps=launcher.subprocess) as sub, \
             patch.object(launcher.os,'kill') as kill,patch.object(launcher,'available',return_value=True):
            for wrong in [dict(instance='other'),dict(app='other'),dict(interpreterVersion=11)]:
                self.assertFalse(launcher.restart_verified_server(dict(self.info,**wrong)))
            sub.check_output.assert_not_called()
            for active,second,expected in [(0,'123',False),(1,'456',False),(1,'123',True)]:
                sub.check_output.side_effect=['123','p123\nfcwd\nn'+str(launcher.ROOT),
                    '/usr/bin/python3 -u '+str(launcher.ROOT/'server.py')+' 4174',second]
                sub.run.return_value=launcher.subprocess.CompletedProcess([],active,stderr=b'')
                self.assertEqual(launcher.restart_verified_server(self.info),expected)
            kill.assert_called_once_with(123,launcher.signal.SIGTERM)
