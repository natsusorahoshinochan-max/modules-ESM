const messages = {
  "prediction_result_requires_sequence_objects": {
    "zh-CN": "预测结果缺少序列对象。",
    "en": "Prediction result requires sequence objects."
  },
  "attachment_requires_file_key": {
    "zh-CN": "每个附件都需要一个文件键。",
    "en": "Each attachment needs a file key."
  },
  "result_manifest": {
    "zh-CN": "结果清单",
    "en": "Result manifest"
  },
  "file_for": {
    "zh-CN": "{0} 对应的文件",
    "en": "File for {0}"
  },
  "importing": {
    "zh-CN": "导入中…",
    "en": "Importing…"
  },
  "import": {
    "zh-CN": "导入",
    "en": "Import"
  },
  "candidate": {
    "zh-CN": "候选",
    "en": "Candidate"
  },
  "prediction_candidate": {
    "zh-CN": "预测候选",
    "en": "Prediction candidate"
  },
  "candidate_2": {
    "zh-CN": "候选 {0}",
    "en": "Candidate {0}"
  },
  "residues": {
    "zh-CN": "{0} 个残基",
    "en": "{0} residues"
  },
  "mean_plddt": {
    "zh-CN": "平均 pLDDT",
    "en": "Mean pLDDT"
  },
  "per_residue_plddt": {
    "zh-CN": "逐残基 pLDDT",
    "en": "Per-residue pLDDT"
  },
  "per_residue_plddt_0_1_positions": {
    "zh-CN": "逐残基 pLDDT · 0–1 · {0} 个位置",
    "en": "Per-residue pLDDT · 0–1 · {0} positions"
  },
  "export_structure": {
    "zh-CN": "导出结构",
    "en": "Export structure"
  },
  "structure_file_format": {
    "zh-CN": "结构文件格式",
    "en": "Structure file format"
  },
  "export_node_added": {
    "zh-CN": "已添加导出节点",
    "en": "Export node added"
  },
  "add_export_node": {
    "zh-CN": "添加导出节点",
    "en": "Add export node"
  },
  "prediction": {
    "zh-CN": "预测结果",
    "en": "Prediction"
  }
};
/** Prediction UI uses only the public host interface and supplied React 19. */
export const runtime = { react: 19 };

function attachmentKeys(document) {
  if (!Array.isArray(document?.objects) || !document.objects.length) throw messageError('prediction_result_requires_sequence_objects');
  const keys = new Set();
  for (const object of document.objects) {
    const references = [object?.structure];
    if (object?.confidence && 'plddt' in object.confidence) references.push(object.confidence.plddt);
    if (object && 'supplementary' in object) references.push(object.supplementary);
    for (const ref of references) {
      if (typeof ref?.file !== 'string' || !ref.file) {
        throw messageError('attachment_requires_file_key');
      }
      keys.add(ref.file);
    }
  }
  return [...keys];
}

export function register({ React, i18n }) {
  const t = i18n.translator(messages);
  const h = React.createElement;
  function PredictionInput({ context, readOnly }) {
    const [draft, setDraft] = React.useState(null);
    const [bindings, setBindings] = React.useState({});
    const [error, setError] = React.useState('');
    const [busy, setBusy] = React.useState(false);
    const generation = React.useRef(0);
    React.useEffect(() => () => { generation.current++; }, []);
    async function select(event) {
      const request = ++generation.current;
      const file = event.target.files?.[0];
      event.target.value = '';
      setDraft(null); setBindings({}); setError('');
      if (!file) return;
      try {
        const keys = attachmentKeys(JSON.parse(await file.text()));
        if (generation.current === request) setDraft({ file, keys });
      } catch (failure) { if (generation.current === request) setError(i18n.error(failure)); }
    }
    async function bind() {
      setBusy(true); setError('');
      try {
        let entry = draft.file.name;
        while (Object.hasOwn(bindings, entry)) entry = 'input/' + entry;
        const input = {format: 'workbench.prediction_files', entry, files: {...bindings, [entry]: draft.file}};
        await context.update({delivery: {input, port: 'file'}});
        setDraft(null); setBindings({});
      } catch (failure) { setError(i18n.error(failure)); }
      finally { setBusy(false); }
    }
    const keys = draft?.keys ?? [];
    const name = draft?.file.name ?? context.inputs.file.packages[0]?.entry.split('/').pop();
    return h('section', null,
      name && h('span', {className: 'inline-file-name', title: name}, name),
      h('label', {className: 'inline-file-picker'}, t('result_manifest'), h('input', {
        type: 'file', accept: '.json', disabled: readOnly || busy, onChange: select,
      })),
      ...keys.map(key => h('label', {key}, t('file_for', {'0': key}), h('input', {
        type: 'file', disabled: readOnly || busy, onChange: event => {
          const file = event.target.files?.[0];
          setBindings(current => ({...current, [key]: file}));
        },
      }))),
      draft && h('button', {disabled: readOnly || busy || !draft.keys.every(key => Object.hasOwn(bindings, key) && bindings[key]?.size), onClick: bind},
        busy ? t('importing') : t('import')),
      error && h('p', {role: 'alert'}, error));
  }
  function PredictionViewer({ package: pkg, host }) {
    const [manifest,setManifest]=React.useState(null),[index,setIndex]=React.useState(0),[confidence,setConfidence]=React.useState(null),[error,setError]=React.useState(''),[format,setFormat]=React.useState('mmcif'),[added,setAdded]=React.useState(false);
    React.useEffect(()=>{let live=true;setManifest(null);setIndex(0);setError('');setAdded(false);host.readFile(pkg.id,pkg.entry).then(b=>b.text()).then(JSON.parse).then(value=>{if(live)setManifest(value)}).catch(e=>{if(live)setError(i18n.error(e))});return()=>{live=false}},[pkg.id,pkg.entry]);
    const object=manifest?.objects[index];
    React.useEffect(()=>{let live=true;setConfidence(null);if(object?.confidence?.plddt?.file)host.readFile(pkg.id,object.confidence.plddt.file).then(b=>b.text()).then(JSON.parse).then(value=>{if(live)setConfidence(value)}).catch(e=>{if(live)setError(i18n.error(e))});return()=>{live=false}},[pkg.id,object]);
    const values=confidence?.plddt??[],mean=values.length?values.reduce((sum,n)=>sum+n,0)/values.length:null;
    return h('section',null,error&&h('p',{role:'alert'},error),manifest&&h('label',null,t("candidate"),h('select',{'aria-label':t("prediction_candidate"),value:index,onChange:e=>{setIndex(Number(e.target.value));setAdded(false)}},manifest.objects.map((item,i)=>h('option',{key:item.id,value:i},item.label||t("candidate_2", {"0": i+1}))))),
      object&&h(React.Fragment,null,h('p',null,t("residues", {"0": object.sequence.length})),h('pre',null,object.sequence),
        h('dl',{className:'metric-summary'},mean!==null&&h(React.Fragment,null,h('dt',null,t("mean_plddt")),h('dd',null,mean.toFixed(3))),object.confidence?.ptm!==undefined&&h(React.Fragment,null,h('dt',null,'pTM'),h('dd',null,object.confidence.ptm.toFixed(3)))),
        values.length>0&&h('figure',null,h('svg',{viewBox:'0 0 360 110',role:'img','aria-label':t("per_residue_plddt")},h('line',{x1:0,x2:360,y1:100,y2:100,stroke:'#ccd6e4'}),h('polyline',{points:values.map((n,i)=>`${i*360/Math.max(1,values.length-1)},${100-n*90}`).join(' '),fill:'none',stroke:'#5278d3',strokeWidth:2})),h('figcaption',null,t("per_residue_plddt_0_1_positions", {"0": values.length}))),
        h('details',null,h('summary',null,t("export_structure")),h('select',{'aria-label':t("structure_file_format"),value:format,onChange:e=>setFormat(e.target.value)},h('option',{value:'mmcif'},'mmCIF'),h('option',{value:'pdb'},'PDB')),h('button',{disabled:host.readOnly,onClick:async()=>{try{await host.addNode({type:'workbench.export_structure',sources: { structures: [{ kind: 'package', id: pkg.id }] },parameters:{object:object.id,format}});setAdded(true)}catch(e){setError(i18n.error(e))}}},added?t("export_node_added"):t("add_export_node")))));
  }

  return {
    editors: [{ node: 'workbench.import_prediction', inline: true, component: PredictionInput }],
    viewers: [{ id: 'workbench.prediction.files', name: messages.prediction, defaultFor: ['workbench.prediction'], formats: ['workbench.prediction'], component: PredictionViewer }],
  };
}

function messageError(key, values = {}) { return Object.assign(new Error(messages[key].en.replace(/\{(\w+)\}/g, (match, key) => Object.hasOwn(values, key) ? String(values[key]) : match)), {displayMessage: messages[key], values}); }
