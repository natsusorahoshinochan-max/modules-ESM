"""Independent readers for documented sequence and solubility packages."""
import json
import math

from modules.sequence_io.formats import read_sequences as read_sequence_batch, require_complete, validate_sequence_objects


def read_sequences(package):
    return complete_sequences(read_sequence_batch(package))


def complete_sequences(objects):
    for obj in objects:
        require_complete(obj['sequence'], 'Solubility')
    return objects


def read_evaluations(package):
    """Read values using only this package, without producer or run lookups."""
    with package.open(package.entry) as stream:
        document = json.load(stream)
    validate_evaluations(document)
    output = document['tool'].get('output')
    if output is not None and (output not in package.files or output == package.entry):
        raise ValueError('Evaluation tool output file is missing from the package')
    return document


def validate_evaluations(document):
    if not isinstance(document, dict) or set(document) != {'objects', 'evaluations', 'tool'}:
        raise ValueError('Evaluation requires objects, evaluations and actual tool description')
    tool = document['tool']
    if (not isinstance(tool, dict) or set(tool) - {'id', 'parameters', 'context', 'output'}
            or not isinstance(tool.get('id'), str) or not tool['id']
            or not isinstance(tool.get('parameters'), dict) or not isinstance(tool.get('context'), dict)
            or 'output' in tool and (not isinstance(tool['output'], str) or not tool['output'])):
        raise ValueError('Evaluation requires actual tool id, parameters and context')
    objects = complete_sequences(validate_sequence_objects(document['objects']))
    identities = {obj['id'] for obj in objects}
    evaluations = document.get('evaluations')
    if not isinstance(evaluations, list) or not evaluations:
        raise ValueError('Missing solubility evaluations')
    seen = set()
    for evaluation in evaluations:
        if not isinstance(evaluation, dict) or set(evaluation) != {'id', 'object_id', 'reference', 'region', 'method', 'values'} or not isinstance(evaluation['id'], str) or not evaluation['id'] or not isinstance(evaluation['object_id'], str) or evaluation['object_id'] not in identities or evaluation['object_id'] in seen:
            raise ValueError('Evaluation must identify exactly one supplied sequence object')
        seen.add(evaluation['object_id'])
        if evaluation.get('reference', 'missing') is not None or evaluation.get('region', 'missing') is not None:
            raise ValueError('Sequence solubility evaluates the complete sequence without a reference')
        if not isinstance(evaluation.get('method'), str) or not evaluation['method'] or not isinstance(evaluation.get('values'), dict) or not evaluation['values']:
            raise ValueError('Evaluation requires its actual method and values')
        for metric in evaluation['values'].values():
            if not isinstance(metric, dict):
                raise ValueError('Evaluation value must include its number, unit and meaning')
            value = metric.get('value')
            if type(value) not in (int, float) or not math.isfinite(value) or not isinstance(metric.get('meaning'), str) or not metric['meaning'] or not isinstance(metric.get('unit'), str):
                raise ValueError('Evaluation requires finite numeric values, units and meanings')
    if seen != identities:
        raise ValueError('Missing evaluation for a sequence object')
    return document
