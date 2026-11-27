"""File keys used by the published structure object and its recorded scores."""


def object_file_keys(obj):
    keys = set()
    if 'atoms' in obj:
        keys.add(obj['atoms'])
    for record in (obj, *obj.get('source_calculations', ())):
        for name in ('structure', 'source', 'native', 'supplementary'):
            descriptor = record.get(name)
            if isinstance(descriptor, dict) and 'file' in descriptor:
                keys.add(descriptor['file'])
        confidence = record.get('confidence', {})
        if 'plddt' in confidence:
            keys.add(confidence['plddt']['file'])
        for evaluation in record.get('evaluations', ()):
            keys.add(evaluation['per_position']['file'])
    return keys


def selected_structure_manifest(document, obj, *, keep_positions=True):
    """Project a structure package onto one object and the files it declares."""
    output = {'objects': [obj]}
    for key in ('tool', 'confidence_tool'):
        if key in document:
            output[key] = document[key]
    keys = object_file_keys(obj)
    evaluations = [row for row in document.get('evaluations', []) if row['object_id'] == obj['id']]
    if evaluations:
        output['evaluations'] = evaluations
        keys.update(row['per_position']['file'] for row in evaluations)
    positions = document.get('confidence_positions', {}).get(obj['id'])
    if keep_positions and positions is not None:
        output['confidence_positions'] = {obj['id']: positions}
        keys.add(positions)
    return output, keys
