# Object collections

Install `modules.collection:module` from the `protein-workbench` distribution.
Collection operations assemble explicitly supplied objects and their required
files. Filtering policy belongs to [filtering](../filtering/FORMAT.md).
React 19 comes from the public UI runtime. Structure extraction voluntarily uses
the public `modules.structure_io.parse` / `atoms` functions; sequence extraction
uses `modules.sequence_io.formats.read_sequences` for the promised sequence format.
The source producer does not need to be installed or enabled.

## Nodes and ports

| Node | Input | Output | Parameters |
|---|---|---|---|
| `workbench.collection.merge` | `packages`, many | `collection`, one | None; preserve package/item order |
| `workbench.collection.split` | `collection`, one | `items`, many | None; one object per output package |
| `workbench.collection.select` | `collection`, one | `collection`, one | `items`: distinct zero-based item positions in desired output order |
| `workbench.collection.extract_structures` | `collection`, one | `structures`, one `workbench.structure_set` | None |
| `workbench.collection.extract_sequences` | `collection`, one | `sequences`, one `workbench.sequence` | None |

All `collection` and `items` ports use `workbench.collection`. Merge accepts this
format plus `workbench.sequence`, `workbench.structure_set`, `workbench.prediction`,
`workbench.comparison`, `workbench.proteinmpnn_design`, `workbench.esm3_generation`,
`workbench.structure_confidence`, `workbench.solubility` and
`workbench.sequence_backbone_evaluation`. A comparison contributes its subject;
a sequence/backbone evaluation contributes each entire explicitly evaluated joint
sequence context. Joint contexts are kept together, preserving the meaning of their
scores. Only explicitly supplied objects participate; merging does not deduplicate
objects or choose newer evaluations.

Empty merge produces an empty collection; splitting it yields zero packages.
The collection viewer can create selection, splitting, structure extraction and
sequence extraction nodes. The selection editor shows labels and output order;
users do not enter object identities. Changes remain canvas drafts until saved.

To process each object in a subflow: merge desired inputs, split to `items`, bind
those packages to the subflow's many input, then explicitly extract the format
needed by its scientific operation. Merge the delivered output packages when
selection should apply across the whole batch. The host never unpacks objects.

## workbench.collection

The JSON entry contains ordered `items`, `sources`, `selected` and `parameters`.
Each item is `{object: <complete original object>, source: <source index>}`.
Joint items retain the complete original `members`. Scientific object identities
are unchanged. `selected` contains the invocation's input/item positions for
explanation; independent consumers use `items` and its source maps.

Each `sources` record belongs to one object (`owner`), or to the ordered list of
member IDs for a joint context. Its assigned `id` identifies that complete record
through subsequent splits and merges. Its `format` identifies how to read the
scientific fields in its entry. The file map translates entry/attachment keys
into this collection's keys. The entry contains the object's scientific data,
matching evaluation records and references. Batch-wide reports and unselected
records are omitted. A comparison includes both structures and its overlay.
A saved statistic includes the files declared by that analysis record.

Selecting A retains its evaluations and any shared reference it uses. An empty
selection has empty `items` and `sources` and only the collection manifest file.
Splitting retains complete object records. Merging reunited records preserves
their identities and file maps, including identically named files from distinct
sources. Explicitly repeated candidate items keep their positions.

`modules.collection.formats.read_collection(package)` reads the manifest and
`SourcePackage(package, source)` opens an individual record's entry and
attachments by its own keys. Adopted collections remain usable after source
deletion and producer uninstall.

## Explicit structure and sequence extraction

Structure extraction requires a complete PDB/mmCIF descriptor for each selected
object and exactly one conformation in each file. The extracted package must contain the selected object's complete coordinate file
and the atom view generated from it. Water, ligands and other components stay in
that file. The output keeps the object's identity, optional label, sequence and
residue correspondence, and any explicitly mapped secondary structure, SASA and annotations. For a native generated structure, sequence and tracks use the checked coordinate-file residue order. Its file map must list only files needed to read the
extracted structure. A native
sequence-only or joint context without one complete structure cannot be extracted
as a structure. Extraction never treats input coordinate conditions as a generated
structure.

Sequence extraction requires a nonempty selection of distinct objects with complete
single-chain canonical sequences. Multi-chain or extended native sequences require
their explicit chain conversion first. The output contains only the published
sequence fields: identity, sequence, optional label, text source and ordered
sequence positions. Existing author numbering/insertion correspondence is retained
when explicitly supplied in those positions or their native `source.position`.
This correspondence describes the supplied source, not newly assigned structure
numbering. The original collection remains independently available for native
tracks, evaluations and files outside the sequence format.
