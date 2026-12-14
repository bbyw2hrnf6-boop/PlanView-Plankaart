"""Regression cases for Wro overview sampling and post-projection reference points."""
import gzip
import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import update_bouwvlakken as builder


class BouwvlakIndex(unittest.TestCase):
    def test_explicit_active_status_precedes_newer_nonactive_and_unknown_rows(self):
        def row(status, date='2026-01-01', point=(5.002, 52.006)):
            return {'status': status, 'date': date, 'point': point}
        active = row('geheel in werking', '2018-01-01')
        inactive = row('niet in werking')
        rows = [inactive, row('vastgesteld'), row('deels in werking'), row('onherroepelijk niet in werking'),
                row(''), row('in voorbereiding'), row('geheel onherroepelijk in werking', '2017-01-01'),
                row('geheel in werking', point=None)]
        for order in [[active, *rows], [*rows, active]]:
            self.assertEqual(builder.overview_rows('tile', order), [dict(active, tile='tile')])
        self.assertEqual(builder.overview_rows('tile', [inactive]), [dict(inactive, tile='tile')])

    def test_projected_and_rounded_point_is_strictly_inside_excluding_holes(self):
        outer = [[155000,463000],[155010,463000],[155010,463010],[155000,463010],[155000,463000]]
        hole = [[155001,463001],[155009,463001],[155009,463009],[155001,463009],[155001,463001]]
        polygon = [outer, hole]
        bad = builder.rd_to_wgs(155005, 463005)
        point = builder.representative_point([polygon], bad)
        projected = [[builder.rd_to_wgs_exact(*xy) for xy in ring] for ring in polygon]
        self.assertFalse(builder.interior(projected, bad))
        self.assertTrue(builder.interior(projected, point))
        self.assertEqual(builder.representative_point([polygon], point), point)
        self.assertIsNone(builder.representative_point([[[outer[0]]*4]]))

    def test_snapshot_repair_log_matches_geometry_index_and_overview(self):
        base = ROOT / 'data/bouwvlakken'
        manifest = json.loads((base/'manifest.json').read_text())
        def read(name):
            return json.loads(gzip.decompress((base/(name+'.json.gz')).read_bytes()))
        overview = read('overview')
        self.assertEqual(len(overview), manifest['overviewCount'])
        self.assertTrue(all(r['point'] for r in overview))
        log = json.loads((ROOT/'docs/bouwvlak-repairs-20261214.json').read_text())
        if manifest['retrieved'] != '2026-10-17T11:14:09+00:00':
            return  # The repair log only describes the October 2026 extract.
        self.assertEqual(len(log), 34)
        self.assertEqual(sum(r['point'] is None for r in log), manifest['withoutInterior'])
        for key in {r['tile'] for r in log} | {r['tile'] for r in overview if r['status']=='niet in werking'}:
            rows = read(key+'.idx')
            self.assertEqual(len(rows), manifest['tiles'][key])
            by_id = {r['plan']+'|'+r['id']: r for r in rows}
            geometry = dict(read(key+'.geo'))
            for repair in (r for r in log if r['tile']==key):
                ident = repair['plan']+'|'+repair['id']
                self.assertEqual(by_id[ident]['point'], repair['point'])
                self.assertEqual(builder.representative_point(geometry[ident], repair['original']), repair['point'])
            self.assertEqual(builder.overview_rows(key, rows), [r for r in overview if r['tile']==key])


if __name__ == '__main__':
    unittest.main()
