import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools'))
try:
    import firebase_release as release
    import verify_firebase_live as live
finally:
    sys.path.pop(0)


class ComponentChecks(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.public = self.root / 'public'
        self.generated = self.root / 'firebase/functions/generated'
        self.paths = {'hosting':'public/index.html','api':'firebase/functions/index.mjs',
                      'config':'firebase.json','rules':'firebase/firestore.rules',
                      'indexes':'firebase/firestore.indexes.json'}
        for name in [*self.paths.values(),'firebase/deployment-settings.json','.firebaserc',
                     'firebase/functions/package.json','firebase/functions/package-lock.json',
                     'firebase/functions/generated/lib/ai.mjs']:
            path = self.root / name
            path.parent.mkdir(parents=True,exist_ok=True)
            path.write_text('v1')

    def versions(self):
        return release.component_versions(self.public, self.generated, self.root)

    def test_components_are_independent_and_reversible(self):
        original, fingerprint = self.versions()
        for name, file in [*self.paths.items(), ('api','firebase/functions/generated/lib/ai.mjs')]:
            path = self.root / file
            path.write_text('v2')
            updated, new_digest = self.versions()
            self.assertEqual([name], [k for k in original if updated[k]!=original[k]])
            self.assertNotEqual(fingerprint,new_digest)
            path.write_text('v1')
            self.assertEqual(self.versions(),(original,fingerprint))
        (self.generated/'api-release.txt').write_text(original['api'])
        (self.public/release.MANIFEST).write_text('{}')
        self.assertEqual(self.versions(),(original,fingerprint))

    def test_deploy_parameters_do_not_erase_local_options(self):
        file=self.root/'firebase/functions/.env.test'
        file.write_text('# preserved\nCUSTOM=enabled\nOWNED="old"\n')
        with patch.object(release,'ROOT',self.root):
            release.write_settings('test',{'OWNED':'new'})
            release.write_settings('test',{'OWNED':'new'})
        self.assertEqual(file.read_text(),'# preserved\nCUSTOM=enabled\nOWNED="new"\n')

    def test_rules_checked_against_active_content(self):
        name='projects/'+release.PROJECT+'/rulesets/fixture'
        for content in ['v1','other']:
            replies = [(json.dumps({'rulesetName':name}),{}),
                       (json.dumps({'source':{'files':[{'content':content}]}}),{})]
            with patch.object(live,'get',side_effect=replies):
                if content=='v1':live.check_rules(self.versions()[0]['rules'],'fixture')
                else:
                    with self.assertRaises(ValueError):live.check_rules(self.versions()[0]['rules'],'fixture')

    def test_hosting_alone_cannot_confirm_api(self):
        (self.public/'firebase-auth.js').write_text('v1')
        (self.public/'firebase-runtime.json').write_text('v1')
        assumed={'components':self.versions()[0]}
        for version in [None,'old',assumed['components']['api']]:
            replies=[(json.dumps(assumed),{})]+[(b'v1',{})]*3+[(b'{"error":"sign_in_required"}',{'X-PlanView-API':version})]
            with patch.object(live,'BUILD',self.root),patch.object(live,'get',side_effect=replies):
                if version==assumed['components']['api']:live.check_web(assumed)
                else:
                    with self.assertRaises(ValueError):live.check_web(assumed)
