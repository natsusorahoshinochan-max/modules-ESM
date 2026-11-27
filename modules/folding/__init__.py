"""Sequence prediction through a public replaceable tool slot."""
import json
import shutil
from copy import deepcopy
from pathlib import Path
from uuid import uuid4

from protein_workbench_public.module_api import Delivery, InputPort, Module, Node, Outcome, OutputPort, ToolSlot
from .contract import PredictionRequest, PredictionResult
from modules.sequence_io.formats import read_sequences, require_complete
from .import_results import import_prediction, prediction_entry, require_plddt, require_ptm


def _encode_result(result, source, runtime, prefix):
    sequence = source['sequence']
    if not isinstance(result, PredictionResult) or result.structure_format not in ('pdb', 'mmcif'):
        raise ValueError('Prediction tool must return a PDB or mmCIF structure')
    path = Path(result.structure_path)
    if path.is_absolute() or not (runtime.workdir / path).resolve().is_relative_to(runtime.workdir.resolve()) or not (runtime.workdir / path).is_file():
        raise ValueError('Prediction structure must be a completed file inside runtime.workdir')
    structure_key = prefix + ('structure.pdb' if result.structure_format == 'pdb' else 'structure.cif')
    encoded = runtime.workdir / uuid4().hex
    encoded.mkdir()
    relative = encoded.relative_to(runtime.workdir)
    shutil.copyfile(runtime.workdir / path, encoded / 'structure')
    files = {structure_key: str(relative / 'structure')}
    obj = {'id': uuid4().hex, 'sequence': sequence, 'input': deepcopy(source), 'structure': {'file': structure_key, 'format': result.structure_format}}
    if 'label' in source:
        obj['label'] = source['label']
    confidence = {}
    if result.plddt is not None:
        require_plddt(result.plddt, sequence)
        (encoded / 'confidence.json').write_text(json.dumps({'plddt': result.plddt}, allow_nan=False))
        files[prefix + 'confidence.json'] = str(relative / 'confidence.json')
        confidence['plddt'] = {'file': prefix + 'confidence.json', 'scale': '0-1'}
    if result.ptm is not None:
        require_ptm(result.ptm)
        confidence['ptm'] = result.ptm
    if confidence:
        obj['confidence'] = confidence
    if result.extras:
        (encoded / 'supplementary.json').write_text(json.dumps(result.extras, allow_nan=False))
        files[prefix + 'supplementary.json'] = str(relative / 'supplementary.json')
        obj['supplementary'] = {'file': prefix + 'supplementary.json'}
    return obj, files


def execute(call, runtime):
    package = call.inputs['sequence'][0]
    sources = read_sequences(package)
    for source in sources:
        require_complete(source['sequence'], 'Three-dimensional prediction')
    if call.parameters:
        raise ValueError('Unknown prediction node parameters; configure the selected tool')
    parameters = call.tool_parameters.get('predictor', {})
    if not isinstance(parameters, dict):
        raise ValueError('Predictor parameters must be an object')
    objects, files = [], {}
    entry = None
    if call.previous is not None:
        completed = call.previous.continuation['completed']
        previous = call.previous.outputs.get('structure', ())
        if completed:
            if len(previous) != 1:
                raise ValueError('Continuation requires the accepted partial prediction package')
            package = previous[0]
            entry = package.entry
            with package.open(package.entry) as stream:
                objects = json.load(stream)['objects']
            if len(objects) != completed or completed > len(sources):
                raise ValueError('Partial prediction count does not match continuation')
            for index, key in enumerate(package.files):
                if key == package.entry:
                    continue
                destination = runtime.workdir / ('previous-' + str(index))
                with package.open(key) as source, destination.open('wb') as target:
                    shutil.copyfileobj(source, target)
                files[key] = destination.name
    status, diagnostics = 'succeeded', ()
    for index in range(len(objects), len(sources)):
        if runtime.cancelled:
            status = 'cancelled'
            break
        source = sources[index]
        try:
            result = call.tools['predictor'](PredictionRequest(source['sequence'], source['id']), deepcopy(parameters), runtime)
            if runtime.cancelled:
                status = 'cancelled'
                break
            obj, delivered = _encode_result(result, source, runtime, '' if index == 0 else f'objects/{index}/')
            objects.append(obj)
            files.update(delivered)
            runtime.progress(f'Completed {len(objects)} of {len(sources)} predictions')
        except Exception as exc:
            status = 'cancelled' if runtime.cancelled else 'failed'
            diagnostics = (f'Prediction {index + 1} of {len(sources)} failed: {exc}',)
            break
    outputs = {}
    if objects:
        manifest = {'objects': objects, 'tool': {'id': call.tool_choices['predictor'], 'parameters': parameters}}
        (runtime.workdir / 'batch-manifest.json').write_text(json.dumps(manifest, allow_nan=False))
        entry = entry or prediction_entry(files)
        files[entry] = 'batch-manifest.json'
        outputs['structure'] = [Delivery('workbench.prediction', entry, files)]
    return Outcome(status=status, outputs=outputs, diagnostics=diagnostics,
                   continuation={'completed': len(objects)})


def module():
    from .adapters import tools
    nodes = (
        Node('workbench.import_prediction', {'zh-CN': '导入预测结果', 'en': 'Import prediction'}, import_prediction,
             inputs={'file': InputPort(('workbench.prediction_files',), name={'zh-CN': '文件', 'en': 'Files'})},
             outputs={'structure': OutputPort('workbench.prediction', name={'zh-CN': '预测结果', 'en': 'Prediction'})}),
        Node('workbench.predict', {'zh-CN': '预测结构', 'en': 'Predict structure'}, execute,
             inputs={'sequence': InputPort(('workbench.sequence',), name={'zh-CN': '序列', 'en': 'Sequence'})},
             outputs={'structure': OutputPort('workbench.prediction', name={'zh-CN': '结构', 'en': 'Structure'})},
             tools={'predictor': ToolSlot('workbench.predict.structure', {'zh-CN': '结构预测', 'en': 'Structure predictor'})}),
    )
    return Module(id='workbench.prediction', name={'zh-CN': '结构预测', 'en': 'Structure prediction'}, nodes=nodes, tools=tools(), settings={'python': {'title': {'zh-CN': 'Python 路径', 'en': 'Python path'}, 'description': 'Existing Python executable with pinned ESMFold2 dependencies'}, 'model_path': {'title': {'zh-CN': '模型目录', 'en': 'Model directory'}, 'description': 'Existing ESMFold2 snapshot directory'}, 'language_model_path': {'title': {'zh-CN': '语言模型目录', 'en': 'Language model directory'}, 'description': 'Existing ESMC snapshot directory'}, 'device': {'title': {'zh-CN': '计算设备', 'en': 'Device'}, 'description': 'cpu, mps or cuda'}, 'service_url': {'title': {'zh-CN': '服务地址', 'en': 'Service URL'}, 'description': 'Biohub URL, default https://biohub.ai'}, 'token': {'type': 'string', 'title': {'zh-CN': 'Biohub 凭据', 'en': 'Biohub credential'}, 'secret': True}}, ui=str(Path(__file__).with_name('ui.js').resolve()))
