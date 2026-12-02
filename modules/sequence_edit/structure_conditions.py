"""Current structure conditions using the structure module's public operations."""
import json
from shutil import copyfileobj
from uuid import uuid4

from modules.structure_io import read_structure, positions, atoms, resolve_selection


def copy_structure(record, source, workdir):
    """Keep one selected structure, including the files needed to reopen it."""
    from modules.structure_io.attachments import selected_structure_manifest

    if source.format == 'workbench.protein':
        files = {}
        attachments = record['files'].values()
        source_keys = {key: key for key in attachments}
    else:
        with source.open(source.entry) as reader:
            manifest = json.load(reader)
        matches = [obj for obj in manifest['objects'] if obj['id'] == record['object']]
        if len(matches) != 1:
            raise ValueError('Select one distinct structure object to retain')
        selected, keys = selected_structure_manifest(manifest, matches[0])
        if source.entry in keys:
            raise ValueError('A structure attachment cannot also be its manifest')
        retained = {key: f"{record['id']}/{key}" for key in sorted(keys | {source.entry})}
        record.update(entry=retained[source.entry], files=retained)
        entry = uuid4().hex
        (workdir / entry).write_text(json.dumps(selected, allow_nan=False))
        files = {record['entry']: entry}
        source_keys = {retained[key]: key for key in keys}

    for retained_key, key in source_keys.items():
        name = uuid4().hex
        with source.open(key) as reader, (workdir / name).open('wb') as writer:
            copyfileobj(reader, writer)
        files[retained_key] = name
    return files


def preserve_files(document, call, runtime):
    files = {}
    for record in document.get('structures', []):
        retained = copy_structure(record, call.inputs['source'][0], runtime.workdir)
        if retained.keys() & files.keys():
            raise ValueError('Retained structure file keys must be distinct')
        files.update(retained)
    return files


class RetainedStructure:
    """Read the explicitly selected structure record inside an editing package."""
    def __init__(self, source, record):
        self.source = source
        self.record = record
        self.format = record['format']
        self.files = tuple(record['files'])
        matches = [key for key, value in record['files'].items() if value == record['entry']]
        if len(matches) != 1:
            raise ValueError('Preserved structure entry is unavailable')
        self.entry = matches[0]

    def open(self, key):
        if key not in self.record['files']:
            raise ValueError('Preserved structure file is unavailable')
        return self.source.open(self.record['files'][key])


def interaction(call, runtime):
    from . import _initial, _validate, _residue, establish_baseline
    document = establish_baseline(_initial(call))
    files = preserve_files(document, call, runtime)
    if set(call.parameters) - {'structure', 'mapping', 'tracks', 'atoms'}:
        raise ValueError('Unrecognized structure selection options')
    if 'mapping' not in call.parameters and set(call.parameters) != {'structure'}:
        raise ValueError('Select an explicit mapping to adopt structure values')
    selection = call.parameters.get('structure')
    if not isinstance(selection, dict):
        raise ValueError('Select an explicit input structure object or retained structure record')
    sources = call.inputs.get('structures', ())
    record = None
    if set(selection) == {'input', 'object'} and selection['input'] == 'structures' and isinstance(selection['object'], str) and selection['object'] and len(sources) == 1:
        source = sources[0]
        object_id = selection['object']
    elif set(selection) == {'retained'} and isinstance(selection['retained'], str) and selection['retained'] and not sources:
        matches = [item for item in document.get('structures', []) if item['id'] == selection['retained']]
        current = call.inputs.get('source', ())
        if len(matches) != 1 or not current or current[0].format != 'workbench.protein':
            raise ValueError('Selected retained structure record is unavailable or ambiguous')
        record = matches[0]
        source = RetainedStructure(current[0], record)
        object_id = record['object']
    else:
        raise ValueError('Select one explicit input structure object or retained record, with matching inputs')
    structure = read_structure(source, object_id)
    actual = positions(structure)
    view = atoms(structure)
    if 'mapping' in call.parameters:
        tracks = call.parameters.get('tracks')
        mapping = call.parameters.get('mapping')
        if not isinstance(tracks, list) or not tracks or len(set(tracks)) != len(tracks) or set(tracks) - {'coordinates', 'residue'}:
            raise ValueError('Select explicit coordinates or residue tracks')
        if not isinstance(mapping, list) or not mapping:
            raise ValueError('Select an explicit region mapping to current edit positions')
        by_id = {row['id']:row for row in document['positions']}
        used = set()
        record_id = record['id'] if record else uuid4().hex
        for item in mapping:
            identity = item.get('edit_position')
            selected = item.get('position')
            required = {'chain', 'author_number', 'insertion_code'}
            if identity not in by_id or identity in used or not isinstance(selected, dict) or not required <= set(selected) or set(selected) - required - {'model', 'residue_name'}:
                raise ValueError('Map each selected current edit position once to an actual structure position')
            resolve_selection(structure, {'positions':[selected]})
            matches = [p for p in actual if all(p.get(key) == value for key,value in selected.items())]
            if len(matches) != 1:
                raise ValueError('Each structure position must resolve exactly one actual component')
            position = matches[0]
            row = by_id[identity]
            row['deleted'] = False
            if 'coordinates' in tracks:
                coordinates = {}
                for atom in position['atoms']:
                    if atom['altloc'] or atom['name'] in coordinates:
                        raise ValueError('Select a structure position with unambiguous atom names; alternate locations require explicit preparation')
                    coordinates[atom['name']] = atom['position']
                names = call.parameters.get('atoms')
                if names is not None and (not isinstance(names, list) or not names or len(set(names)) != len(names) or set(names) - set(coordinates)):
                    raise ValueError('Coordinate adoption must select actual atom names')
                row['coordinates'] = {name:coordinates[name] for name in names} if names is not None else coordinates
                row['target_author'] = {'author_number':position['author_number'], 'author_chain':position['chain'], 'insertion_code':position['insertion_code']}
            if 'residue' in tracks:
                # Residue names are interpreted by the structure module's parser dependency.
                import gemmi
                residue = gemmi.find_tabulated_residue(position['residue_name'])
                if not residue.is_amino_acid() and position['residue_name'] not in ('UNK', 'XLE'):
                    raise ValueError('Residue adoption requires an amino-acid component')
                row['residue'] = _residue('J' if position['residue_name'] == 'XLE' else 'X' if position['residue_name'] == 'UNK' else residue.one_letter_code.upper())
            row['structure_position'] = {'structure':record_id, 'position':{key:position[key] for key in ('model','chain','author_number','insertion_code','residue_name')}}
            used.add(identity)
        if record is None:
            record = {'id': record_id, 'object': object_id, 'format': source.format}
            files.update(copy_structure(record, source, runtime.workdir))
            document.setdefault('structures', []).append(record)
    document['sequence'] = ''.join(row['residue'] or '_' for row in document['positions'])
    _validate(document)
    if runtime.cancelled:
        raise ValueError('Structure preview cancelled')
    from .target_delivery import deliver
    return deliver(document, call, runtime, view=view, files=files)


def from_structure(source, parameters):
    """Build current template rows directly from selected chains or regions."""
    from . import _position, _residue
    import gemmi
    with source.open(source.entry) as reader:
        manifest = json.load(reader)
    objects = manifest.get('objects', [])
    object_id = parameters.get('object')
    if object_id is None and len(objects) == 1:
        object_id = objects[0]['id']
    structure = read_structure(source, object_id)
    selection = parameters.get('selection')
    if not isinstance(selection, dict) or not set(selection) <= {'chains', 'positions'}:
        raise ValueError('Choose a structure chain or explicit discontinuous residue positions to establish a template')
    selected = set(resolve_selection(structure, selection))
    actual = [position for position in positions(structure) if any(atom['index'] in selected for atom in position['atoms'])]
    if set(selection) == {'chains'} and len(selection['chains']) == 1:
        from modules.structure_io import polymer_positions
        actual = polymer_positions(source, object_id, selection['chains'][0])
    regions = parameters.get('regions')
    if regions:
        import re
        if not isinstance(regions, str):
            raise ValueError('Residue regions require comma-separated author numbers or ranges')
        retained = []
        for token in regions.split(','):
            match = re.fullmatch(r'\s*(-?\d+)([A-Za-z]?)(?:\s*:\s*(-?\d+)([A-Za-z]?))?\s*', token)
            if match is None:
                raise ValueError('Use author regions such as 12A,15:20,25:28')
            first = (int(match[1]), match[2]); last = (int(match[3]), match[4]) if match[3] else first
            if last < first:
                raise ValueError('Residue region end must follow its start')
            found = [position for position in actual if position['author_number'] is not None and first <= (position['author_number'], position['insertion_code']) <= last]
            if not found:
                raise ValueError(f'Residue region has no actual positions: {token.strip()}')
            retained.extend(found)
        actual = [position for position in actual if position in retained]
    if len({position['chain'] for position in actual}) != 1:
        raise ValueError('Establish one template from positions on one explicit chain')
    tracks = parameters.get('tracks', ['coordinates', 'sequence'])
    if not isinstance(tracks, list) or len(tracks) != len(set(tracks)) or set(tracks) - {'coordinates', 'sequence'}:
        raise ValueError('Initial protein tracks may select coordinates and sequence')
    atom_names = parameters.get('atoms')
    if atom_names is not None and (not isinstance(atom_names, list) or not atom_names or any(not isinstance(name, str) for name in atom_names) or len(atom_names) != len(set(atom_names))):
        raise ValueError('Choose distinct actual atom names for coordinate conditions')
    record_id = uuid4().hex
    from modules.structure_io import existing_tracks
    supplied_tracks = existing_tracks(source, object_id, actual)
    rows = []
    for position, supplied in zip(actual, supplied_tracks):
        residue = gemmi.find_tabulated_residue(position['residue_name'])
        if not residue.is_amino_acid() and position['residue_name'] not in ('UNK', 'XLE'):
            raise ValueError('A design template requires amino-acid positions; retained source components remain available')
        coordinates = {}
        for atom in position['atoms']:
            if atom['altloc'] or atom['name'] in coordinates:
                raise ValueError('Template positions require unambiguous atom names; prepare alternate locations explicitly')
            coordinates[atom['name']] = atom['position']
        if coordinates and atom_names is not None and set(atom_names) - set(coordinates):
            raise ValueError('Selected coordinate atom names are unavailable at a template position')
        origin = {key:position[key] for key in ('model','chain','author_number','insertion_code','residue_name')}
        row = _position(_residue('J' if position['residue_name'] == 'XLE' else 'X' if position['residue_name'] == 'UNK' else residue.one_letter_code.upper()), {'object':object_id, 'position':origin, **({'label_position':position['label_position']} if 'label_position' in position else {})})
        row.update(supplied)
        if 'sequence' not in tracks:
            row['residue'] = None
        row['coordinates'] = ({name:coordinates[name] for name in atom_names} if atom_names is not None else coordinates) if 'coordinates' in tracks and coordinates else None
        row['target_author'] = {'author_number':position['author_number'], 'author_chain':position['chain'], 'insertion_code':position['insertion_code']}
        row['structure_position'] = {'structure':record_id, 'position':origin}
        rows.append(row)
    return {'id':str(uuid4()), 'sequence':''.join(row['residue'] or '_' for row in rows), 'positions':rows,
            'structures':[{'id':record_id, 'object':object_id, 'format':source.format}]}
