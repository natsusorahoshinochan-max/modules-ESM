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

Each source has an independently allocated ordinary `id`, original `format`,
original `entry`, `files` mapping kept original keys to package keys, and `roles`
(`candidate` and/or `evaluation`). Only files needed by retained items, their
delivered evaluations, and referenced materials are copied into the collection
package; resolve original object and source-manifest references through that
source's `files` map.

### Attachment requirements

- Selecting A keeps its required files, matched evaluations, and references, including a reference shared with B. Records and files used only by B are omitted.
- An empty selection delivers only the manifest. Both `items` and `sources` are empty arrays.

Splitting, selecting and filtering preserve source identities. Merging packages
with the same source identity combines their retained file maps and evaluation
records. Each object resolves its files through its own source map, including
files that share a name across different sources. Different source identities remain
distinct even if their files happen to have the same contents. No content digest,
input-equivalence lookup or scientific identity rewrite is used. Source maps are
flattened during assembly; consumers do not need earlier collection packages.

`modules.collection.formats.read_collection(package)` and `SourcePackage(package,
source)` are optional standard-library public readers. `SourcePackage` offers the
original file keys through read-only `open`, resolving each through the explicit
file map. Adopted collections remain usable after source deletion and producer
uninstall. Consumers can instead implement the file contract independently.

## Explicit structure and sequence extraction

Structure extraction requires a complete PDB/mmCIF descriptor for each selected
object and exactly one conformation in each file. The extracted package must contain the selected object's complete coordinate file
and the atom view generated from it. Water, ligands and other components stay in
that file. The output keeps the object's identity, optional label, sequence and
residue correspondence. Its file map must list only files needed to read the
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
