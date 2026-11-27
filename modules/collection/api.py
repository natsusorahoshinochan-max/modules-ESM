"""Assemble selected objects, their evaluations and their declared attachments."""
from copy import deepcopy
import json
from shutil import copyfileobj
from uuid import uuid4

from protein_workbench_public.module_api import Delivery
from modules.metric_analysis import FORMATS as METRIC_FORMATS
from modules.structure_io.attachments import object_file_keys
from .formats import FORMAT, object_identity, read_collection, read_document


def _slice_document(format_name, document, owner):
    if format_name == 'workbench.comparison':
        return document if object_identity(document['subject']) == owner else None
    if format_name == 'workbench.metric_analysis':
        analyses = [record for record in document['analyses'] if object_identity(record['object']) == owner]
        return {'analyses': analyses} if analyses else None

    members = owner if isinstance(owner, tuple) else (owner,)
    objects = [obj for obj in document['objects'] if obj['id'] in members]
    if {obj['id'] for obj in objects} != set(members):
        return None
    if format_name == 'workbench.sequence_backbone_evaluation':
        evaluations = [e for e in document['evaluations'] if tuple(e['object_ids']) == owner]
        if not evaluations:
            return None
    elif isinstance(owner, tuple):
        return None
    else:
        evaluations = [e for e in document.get('evaluations', ()) if e['object_id'] == owner]
    result = {'objects': objects}
    if evaluations:
        result['evaluations'] = evaluations
    if owner in document.get('confidence_positions', {}):
        result['confidence_positions'] = {owner: document['confidence_positions'][owner]}
    for field in ('tool', 'confidence_tool'):
        if field in document:
            result[field] = dict(document[field])
    if format_name == 'workbench.solubility':
        # The tool's full batch report includes unselected sequences.
        result['tool'].pop('output', None)
    return result


def _attachments(document):
    keys = set(document.get('confidence_positions', {}).values())
    for analysis in document.get('analyses', ()):
        keys.update(analysis['files'].values())
    for obj in [*document.get('objects', ()), document.get('subject'), document.get('reference')]:
        if obj is not None:
            keys.update(object_file_keys(obj))
            if 'backbone' in obj:
                keys.update(object_file_keys(obj['backbone']))
    for evaluation in document.get('evaluations', ()):
        if evaluation.get('reference'):
            keys.update(object_file_keys(evaluation['reference']))
        if 'per_position' in evaluation:
            keys.add(evaluation['per_position']['file'])
    if 'overlay' in document:
        keys.add(document['overlay'])
    return keys


def collect(packages, selected, runtime, *, evaluations=(), parameters=None):
    folder = runtime.workdir / uuid4().hex
    folder.mkdir()
    files, sources, items = {}, [], []
    attachments, indices, documents = {}, {}, {}
    selected_owners = dict.fromkeys(object_identity(row['object']) for row in selected)

    def copy_attachment(package, key):
        identity = (package.id, key)
        if identity not in attachments:
            if runtime.cancelled:
                raise InterruptedError('Collection cancelled')
            target = f'files/{len(attachments)}'
            path = folder / target
            path.parent.mkdir(exist_ok=True)
            with package.open(key) as reader, path.open('wb') as writer:
                copyfileobj(reader, writer)
            files[target] = str(path.relative_to(runtime.workdir))
            attachments[identity] = target
        return attachments[identity]

    def retain(package, owner, source=None):
        identity = ('slice', source['id']) if source else ('input', package.id, owner)
        if identity in indices:
            return indices[identity]
        if source is None:
            document = _slice_document(package.format, documents[package.id], owner)
            if document is None:
                return None
            mapping = {key: copy_attachment(package, key) for key in sorted(_attachments(document))}
            entry = f'records/{len(sources)}.json'
            path = folder / entry
            path.parent.mkdir(exist_ok=True)
            path.write_text(json.dumps(document, allow_nan=False))
            files[entry] = str(path.relative_to(runtime.workdir))
            mapping[package.entry] = entry
            source = {'id': uuid4().hex, 'owner': owner, 'format': package.format, 'entry': package.entry}
        else:
            mapping = {key: copy_attachment(package, target) for key, target in source['files'].items()}
        index = len(sources)
        sources.append(dict(source, files=mapping))
        indices[identity] = index
        return index

    def load(package):
        if package.id not in documents:
            reader = read_collection if package.format == FORMAT else read_document
            documents[package.id] = reader(package)
        return documents[package.id]

    for row in selected:
        package = packages[row['input']]
        document = load(package)
        owner = object_identity(row['object'])
        source = None
        if package.format == FORMAT:
            source = document['sources'][document['items'][row['item']]['source']]
        index = retain(package, owner, source)
        if index is None:
            raise ValueError('Selected candidate is missing its scientific record')
        items.append({'source': index, 'object': row['object']})

    for package in (*packages, *evaluations) if selected else ():
        if package.format == FORMAT:
            for source in load(package)['sources']:
                owner = source['owner']
                owner = tuple(owner) if isinstance(owner, list) else owner
                if owner in selected_owners:
                    retain(package, owner, source)
        elif package.format in METRIC_FORMATS:
            load(package)
            for owner in selected_owners:
                retain(package, owner)

    chosen = [{'input': row['input'], 'item': row['item']} for row in selected]
    applied = deepcopy(parameters or {})
    for operation in [*applied.get('conditions', ()), applied.get('sort')]:
        if operation and 'bindings' in operation['evaluation']:
            rule = operation['evaluation']
            rule['bindings'] = [b for b in rule['bindings'] if b['candidate'] in chosen]
    document = {'items': items, 'sources': sources, 'selected': chosen, 'parameters': applied}
    manifest = folder / 'manifest.json'
    manifest.write_text(json.dumps(document, allow_nan=False))
    files['manifest.json'] = str(manifest.relative_to(runtime.workdir))
    return Delivery(FORMAT, 'manifest.json', files)
