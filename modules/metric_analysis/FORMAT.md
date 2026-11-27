# Existing metric analysis

Install `modules.metric_analysis:module`. Add **Analyze metrics** (or click
**Add metric analysis node** from a result viewer). Connect the desired outputs
or fix delivered packages on `metrics`. Select a delivered sample for each
connected source in the editor and choose **Read metrics**. Samples are local to
editing. The input may contain several packages. Choose the displayed
object/context, reference, existing evaluation or generation method, metric and
stochastic sample. For a positional metric, select individual actual chain,
author-number and insertion-code checkboxes; chain controls narrow the displayed
positions. Apply selections, then save and run through the canvas. Each node owns
its input list and selections; canvas composition determines batch/group scope.

`workbench.analyze_metrics` reads these concrete public formats directly, without
installing or calling their producers:

| Input | Existing values used |
| --- | --- |
| `workbench.metric_analysis` | Explicit saved `mean`, `minimum`, `maximum`, `count` statistics; analysis method and region remain separate from the original source method and region |
| [`workbench.proteinmpnn_design`](../generation/FORMAT.md#workbenchproteinmpnn_design) | Natural whole-design `score`, `global_score` and optional `recovery`, retaining every chain, original backbone and native masks |
| [`workbench.esm3_generation`](../generation/FORMAT.md#workbenchesm3_generation) | Native whole-generation pTM scalar; local single-invocation pTM with its declared size-1 batch axis |
| [`workbench.structure_confidence`](../structure_confidence/FORMAT.md) | Explicit evaluation `values` scalars; `per_position` JSON `positions` / `plddt` |
| [`workbench.prediction`](../folding/FORMAT.md#workbenchprediction) | Source-generation pLDDT fractions and whole-prediction pTM |
| [`workbench.comparison`](../structure_comparison/FORMAT.md) | Saved native TM-scores and aligned-pair RMSD, with their original normalization/scope |
| [`workbench.solubility`](../solubility/FORMAT.md) | Named scalar values of the selected actual sequence evaluation |
| [`workbench.sequence_backbone_evaluation`](../sequence_backbone_evaluation/FORMAT.md) | Explicit sample's native `score`, `global_score`, `region_nll`, or mapped `residue_nll`, retaining the complete joint sequence context |

Natural prediction pLDDT uses the complete coordinate file's observed canonical
protein sequence order only when it exactly matches the supplied prediction
sequence on one chain. Parsing establishes position correspondence; numbers
come from the existing confidence file. This path voluntarily uses the public
`modules.structure_io.parse` API, so installation requires the
`protein-workbench` distribution containing structure processing and its pinned
Gemmi dependency. Other producer formats are parsed independently in this module.
React 19 is supplied through the public host contract.

A scalar retains its original evaluation scope. A requested new positional region
requires complete existing per-position values. Missing files, nonfinite values,
ambiguous metric/sample selection, repeated or unavailable positions, and
incomplete sequence/value correspondence stop the operation. Backbone residue
analysis also requires valid coordinate-mask positions; fixed residues retain
their recorded NLL and original design mask. Samples are selected separately.
Backbone `region_nll` requires its sample's region mask to match the declared
actual region exactly in each chain's tool-position order, including zeros
outside the region. A null source region requires the complete actual axis.
Analysis performs arithmetic mean, minimum, maximum and count; it does not invoke
scientific tools or generate missing metric values.

## Parameters and inspection

`selections` is a nonempty ordered array. The module provides two selection modes.

- **Comparisons**. Choose a metric across matching candidates. Each rule records
  `mode: "comparisons"`, the metric name, full method descriptor, comparison
  region for both subject and reference, unit, meaning and reference policy.
  `reference: {"kind":"current"}` uses the unique reference among the matching
  comparisons supplied in this run. A changed reference or candidate can have
  a newly allocated ID. `{"kind":"fixed","id":"…"}` selects one specific
  reference object across those comparisons. The analysis produces one record
  per matching candidate in input order. Zero matches, ambiguity between
  matching references, repeated candidate/reference comparisons, and
  unavailable selected values stop the operation. Inspection evaluates the
  same rules on the chosen samples and displays any ambiguities.
- **Exact result**. Each entry contains `mode: "exact"`, `input` (zero-based
  position in the ordered input packages) and `selector`. An optional `region`
  lists unique actual `{chain, author_number, insertion_code}` positions for a
  positional metric. Use a fixed package input to read its exact original
  record on repeated runs.

The exact selector contains the source-specific fields returned by inspection.

- Evaluation scalars and independent confidence: `object`, `origin: "evaluation"`,
  `evaluation` (assigned evaluation ID), `metric`.
- Natural prediction confidence: `object`, `origin: "generation"`, `entry` (the assigned result entry key), actual `tool` and `metric`.
- Comparison: `object` (subject), `origin: "comparison"`, `comparison` (assigned comparison ID), `metric`; the reference
  comes from the explicitly chosen comparison package.
- Sequence/backbone: `objects` (the complete original `object_ids` list),
  `origin: "sequence_backbone"`, `evaluation`, `sample`, `metric`.
- Native generation, native design and saved analysis selectors follow the same
  explicit source-field pattern detailed in the format sections below.

The editor manages these selectors internally. It displays descriptive labels,
actual methods, regions and sample numbers. `workbench.inspect_metrics` accepts
the explicitly selected samples and returns exact choices and comparison rules with actual positions,
unit and meaning. A candidate whose necessary values or correspondence cannot be
read remains listed with `unavailable` containing the specific reason; unrelated
valid candidates remain selectable. Existing unavailable selections can be removed
explicitly, and Apply requires every retained selection to be available. Analysis
independently resolves only each selected metric's necessary dependencies.
Unidentifiable objects or ownership fail inspection. Inspection creates no run or
saved analysis. Node/project/draft
changes invalidate pending displays, and temporary interaction handles are
released after display data is read.

## Result: workbench.metric_analysis

The JSON entry contains ordered `analyses`. Each analysis contains:

- `id` identifies the saved statistic record. `selection` identifies the source metric.
- `files` maps the object and reference's declared attachment keys to this package's files. Repeated analyses retain only their own attachments; reading a reference uses its record's map directly.
- `object`: original object description, or `{members, label}` for the complete
  explicitly evaluated sequence/backbone context. `members` retains the actual
  original sequence objects. `reference` retains the evaluation reference or null.
- `source_region`, `source_method`, `metric`, `unit`, `meaning`: original scope,
  actual source method and numeric interpretation, separate from this analysis.
- `positions`: ordered actual positions for positional data, otherwise null.
  `region` gives those analyzed positions or the scalar's original scope.
- `input_values`: existing values in that same order, or one existing scalar.
- `method: "arithmetic mean, minimum, maximum of existing values"` and
  `statistics: {count, mean, minimum, maximum}`. Mean/minimum/maximum retain the
  source metric's unit; count is the number of selected existing values.
- Independent evaluations retain their effective tool settings in `context`. Backbone analyses also retain `sample`, the actual sequence-to-reference bindings, tool positions, seed and coordinate/design/region masks.

`modules.metric_analysis.formats.read_analysis(package)` is a standard-library
standalone consumer. It reads declared result/source files through the public
Package interface. The result must remain readable after adoption, deletion of
the source project, and removal of the producer module. The module
viewer shows actual methods, reference, scope, statistics and input values;
ordinary host save, ZIP export and adoption operations handle all files.

## Public existing-metric reader

`modules.metric_analysis.read_metric_choices(package, selected=None)` is the
public reader shared with filtering. Reuse requires the `protein-workbench`
distribution and its declared structure-processing dependency; no producer
registration is required. `FORMATS` lists the concrete accepted formats. The
reader returns choices with complete `selector`, original `object`, `reference`,
`source_region`, `source_method`, `metric`, `unit`, `meaning`, `positions`,
`input_values`, and optional `unavailable`. Joint backbone choices retain their
complete `members` and masks. `selected` restricts resolution to an exact original
selector; callers must still require one matching usable choice. Inspection keeps
unavailable choices with their concrete reason.

For ESM3 native generation, selector origin is `native_generation`. The original
manifest object and native file retain all chains and native axes. Source method
records the actual implementation and object controls/seed. pTM reads the original
finite scalar. `workbench.esm3.local` can also return exactly `[value]`: the pinned
SDK `decode_structure` only decodes one structure and `compute_tm` preserves that
single batch axis. This declared axis is decoded after exact shape validation.
Other non-scalar pTM shapes stop. Other native metrics are listed as unavailable
for scalar analysis with an explicit axis-aware-analysis reason; no native array
is implicitly averaged or assigned to a member chain. Native files required to interpret the selected value keep their original bytes.

For native ProteinMPNN designs, selector origin is `native_design`. Each scalar
belongs to the whole generated sample with all original chains, explicit backbone
and complete native scoring masks. `score` and `global_score` retain NLL in natural
logarithm units; `recovery` retains the native design-mask fraction. The reader
checks the selected scalar's required original sample and mask correspondence and
never attributes the design score to a chain extracted from that sample.

Saved analysis statistics use selector origin `analysis`, the exact `analysis`
record ID, and metric `<original metric>.<statistic>`. Each choice retains the
original object/context and reference. Its region is the explicitly analyzed
region; `source_method` records the actual analysis method/statistic and separately
preserves the original method and source region. Count uses count units;
mean/minimum/maximum retain original units. Multiple analyses of an object remain
separate choices. To filter them, bind the original candidate package to
`candidates` and this saved analysis package to `evaluations`.
