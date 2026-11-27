"""Import an explicitly bound prediction manifest and its attachments."""
import json
import shutil
from uuid import uuid4

from modules.sequence_io.formats import require_complete, validate_sequence_objects
from protein_workbench_public.module_api import Delivery, Outcome


def prediction_entry(attachment_keys):
    while True:
        entry = f'predictions/{uuid4().hex}.json'
        if entry not in attachment_keys:
            return entry


def _fraction(value):
    return type(value) in (float, int) and 0 <= value <= 1


def require_ptm(value):
    if not _fraction(value):
        raise ValueError('Prediction pTM must be a finite 0–1 value')


def require_plddt(values, sequence):
    if not isinstance(values, (list, tuple)) or len(values) != len(sequence) or not all(map(_fraction, values)):
        raise ValueError('Prediction pLDDT must contain one finite 0–1 value per sequence residue')


def import_prediction(call, runtime):
    package = call.inputs['file'][0]
    with package.open(package.entry) as stream:
        manifest = json.load(stream)
    if not isinstance(manifest, dict) or set(manifest) != {'tool', 'objects'}:
        raise ValueError('Prediction manifest must declare its tool and objects')
    tool = manifest['tool']
    if not isinstance(tool, dict) or not isinstance(tool.get('id'), str) or not tool['id'] or not isinstance(tool.get('parameters'), dict):
        raise ValueError('Prediction manifest requires the original tool ID and parameters')
    objects = manifest['objects']
    if not isinstance(objects, list) or not objects:
        raise ValueError('Prediction manifest requires a nonempty object list')
    keys = set()
    ids = set()

    def attachment(reference):
        key = reference.get('file') if isinstance(reference, dict) else None
        if not isinstance(key, str) or key == package.entry or key not in package.files:
            raise ValueError(f'Prediction attachment must name a separate supplied file: {key!r}')
        keys.add(key)
        return key

    for obj in objects:
        if runtime.cancelled:
            return Outcome(status='cancelled')
        if not isinstance(obj, dict) or set(obj) - {'id', 'sequence', 'label', 'input', 'structure', 'confidence', 'supplementary'}:
            raise ValueError('Unsupported prediction object')
        identity = obj.get('id')
        if not isinstance(identity, str) or not identity or identity in ids:
            raise ValueError('Prediction object IDs must be nonempty and unique')
        ids.add(identity)
        sequence = require_complete(obj.get('sequence'), 'Prediction import')
        if 'label' in obj and not isinstance(obj['label'], str):
            raise ValueError('Prediction label must be text')
        if 'input' in obj:
            validate_sequence_objects([obj['input']])
            if obj['input']['sequence'] != sequence:
                raise ValueError('Original input sequence differs from the predicted sequence')
        structure = obj.get('structure')
        if not isinstance(structure, dict) or structure.get('format') not in ('pdb', 'mmcif'):
            raise ValueError('Each prediction must specify a PDB or mmCIF structure')
        attachment(structure)
        confidence = obj.get('confidence', {})
        if not isinstance(confidence, dict) or set(confidence) - {'ptm', 'plddt'}:
            raise ValueError('Unsupported prediction confidence')
        if 'ptm' in confidence:
            require_ptm(confidence['ptm'])
        if 'plddt' in confidence:
            ref = confidence['plddt']
            key = attachment(ref)
            if ref.get('scale') != '0-1':
                raise ValueError('Prediction pLDDT requires its declared 0–1 scale')
            with package.open(key) as stream:
                data = json.load(stream)
            require_plddt(data.get('plddt') if isinstance(data, dict) else None, sequence)
        if 'supplementary' in obj:
            with package.open(attachment(obj['supplementary'])) as stream:
                json.load(stream)

    files = {}
    for index, key in enumerate([package.entry, *sorted(keys)]):
        if runtime.cancelled:
            return Outcome(status='cancelled')
        destination = runtime.workdir / f'file-{index}'
        with package.open(key) as src, destination.open('wb') as dest:
            shutil.copyfileobj(src, dest)
            if not dest.tell():
                raise ValueError(f'Empty prediction file: {key}')
        files[key] = destination.name
    entry = prediction_entry(keys)
    files[entry] = files.pop(package.entry)
    return Outcome(outputs={'structure': [Delivery('workbench.prediction', entry, files)]})
