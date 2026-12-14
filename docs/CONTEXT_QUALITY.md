# Source dates, coverage and search indexes

Reviewed 14 December 2026 using the existing October snapshot. The index rebuild reused the recorded sources and preserved their retrieval dates.

## Data refresh

The app refreshes snapshots manually. There is no scheduled download. Run the relevant updater from the app directory when its publisher releases a replacement. For time-sensitive screening, check the source again before relying on the result. A new export can still contain older observations.

| Layer | Imported | Refresh and scope |
| --- | --- | --- |
| TOP10NL and ProRail | 17 October 2026 | Run `python3 update_context.py` with a fresh download cache. The extract covers the European Netherlands. |
| LMVW housing projects | 17 October 2026 | Run `python3 update_development_projects.py` after publication. This snapshot combines autumn 2025 and spring 2026 reports. |
| Provincial map | 30 September 2026 | The local urban boundary covers Limburg only. Nature and groundwater overlays request live national maps separately. |
| Wro building envelopes | 17 October 2026 | Run `python3 update_bouwvlakken.py` for each replacement extract. The source update recorded in this snapshot is 1 July 2026. |

An observation date identifies the provider’s source imagery or survey. The import date records when PlanView downloaded the file. The result timestamp records when a search ran. Of 3,981 industrial areas and 4,721 campsite or holiday park areas, respectively 3,030 and 3,574 have source dates before 2023. All 425 station records lack individual observation dates. Age alone cannot establish geometry accuracy.

The results provide a link to the current PDOK feature where one is available, or to the PDOK viewer. Distances within 25 metres of a requested limit have an extra prompt to check the source. This is a review reminder. It makes no claim about measurement precision and leaves the search thresholds unchanged.

## Layer coverage

The projects layer lists published point counts for every province. The October import contains 8,166 project points, including one in Groningen and none in Fryslân, Gelderland or Noord-Brabant. Municipal reporting is incomplete. An empty map area cannot establish that no development is planned. Site locations and capacities are indicative. The camping and provincial controls describe their own coverage independently.

## Spatial partitions

The small spatial index points to content-addressed geometry files. Detailed layers are partitioned by centre, with each full polygon stored once. The index records the union of actual extents per file. A search intersects those extents with the viewport expanded for the requested distance, then filters objects and restores source order. The industry check can certify coverage only inside the loaded area and source bounds.

If tiles fail or a country-scale lookup would request more than twelve files for a layer, the browser checks the full national layer. If both reads fail the search reports a source failure. The browser keeps up to four area results and sixteen geometry assets. Run `node --test tests/context-spatial.test.cjs` to check geometry parity, ordering, cold transfer size, fallback and reuse.

The local Node replay of a 1 km town query from 5.68° E, 50.84° N to 5.70° E, 50.86° N read 434,672 compressed bytes and 1,572,822 JSON bytes. Retained heap increased by approximately 5.5 MB. Device performance and network transfer times require separate mobile measurements.

## Envelope integrity

The broad-area overview samples one point per 0.01-degree cell within each tile. Explicitly fully active statuses rank first, followed by partly active, adopted or consolidated, unrecognised, then inactive or preparatory. The date breaks ties. The overview contains 34,398 samples. Two have status `niet in werking`, and neither cell has a fully active alternative. Always check the current plan in detail.

The builder converts the stored decimetre geometry to browser coordinates before testing each rounded candidate. It rejects boundaries and holes. The [repair log](bouwvlak-repairs-20261214.json) identifies 21 points outside exterior rings, nine in holes, three retraced paths with no area and one ring collapsed to a single point. The first 30 have replacement interior points. The remaining four preserve their geometry and carry a null seed. Affected parcel checks report incomplete coverage.

A full scan of 584 tiles found all 1,897,137 original geometries and confirmed strict interior placement for all 1,897,133 selectable points. Run `python3 -m unittest discover -s tests -p test_bouwvlak_index.py` to check the generator, changed tiles and inactive overview cells against the repair log.
