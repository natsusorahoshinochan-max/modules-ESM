const messages = {
  numbered_reference: {'zh-CN':'参考 {number} · {label}', en:'Reference {number} · {label}'},
  no_sample_metrics: {'zh-CN':'选中的样本没有可用指标', en:'The selected samples have no available metrics'},
  selection_mode: {"zh-CN": "指标选择方式", en: "Metric selection"},
  current_comparisons: {"zh-CN": "匹配此方法和范围的候选 · 本次唯一参考", en: "Matching method and region · current single reference"},
  fixed_reference: {"zh-CN": "匹配此方法和范围的候选 · 指定参考对象", en: "Matching method and region · fixed reference object"},
  exact_result: {"zh-CN": "指定结果中的对象和指标", en: "Exact object and metric in the supplied result"},
  comparison_regions: {"zh-CN":"候选范围 {subject} · 参考范围 {reference}",en:"Candidate region {subject} · reference region {reference}"},
  saved_rule: {"zh-CN":"已配置：{rule}",en:"Configured: {rule}"},


  "label_86": {
    "zh-CN": "输入 {0} · {1} · {2} · {3}",
    "en": "Input {0} · {1} · {2} · {3}"
  },
  "label_87": {
    "zh-CN": "不可用：",
    "en": "Unavailable: "
  },
  "label_88": {
    "zh-CN": "指标 {0} 的链",
    "en": "Metric {0} chain"
  },
  "label_89": {
    "zh-CN": "指标 {0} 的位置 {1}",
    "en": "Metric {0} position {1}"
  },
  "label_90": {
    "zh-CN": "整体",
    "en": "Whole"
  },
  "label_91": {
    "zh-CN": "所选区域",
    "en": "Selected region"
  },
  "label_92": {
    "zh-CN": "数量 {0}；平均 {1}；最小 {2}；最大 {3}",
    "en": "Count {0}; mean {1}; minimum {2}; maximum {3}"
  }
,
  "existing_metric_selections": {
    "zh-CN": "已选指标",
    "en": "Existing metric selections"
  },
  "read_metrics": {
    "zh-CN": "读取指标",
    "en": "Read metrics"
  },
  "score_not_present_in_current_inputs": {
    "zh-CN": "当前输入中没有此分数",
    "en": "Score not present in current inputs"
  },
  "remove_selection": {
    "zh-CN": "删除已存选择",
    "en": "Remove selection"
  },
  "evaluation_number": {"zh-CN": "评价 {n}", "en": "Evaluation {n}"},
  "sample_number": {"zh-CN": "样本 {n}", "en": "Sample {n}"},
  "generation_confidence": {
    "zh-CN": "生成置信度",
    "en": "Generation confidence"
  },
  "use_metric": {
    "zh-CN": "使用指标 {0}",
    "en": "Use metric {0}"
  },
  "use_metric_2": {
    "zh-CN": "选择此指标",
    "en": "Use metric"
  },
  "select_residues": {
    "zh-CN": "选择残基 {0}",
    "en": "Select residues {0}"
  },
  "select_residues_2": {
    "zh-CN": "选择残基",
    "en": "Select residues"
  },
  "chain": {
    "zh-CN": "链",
    "en": "Chain"
  },
  "all_chains": {
    "zh-CN": "全部链",
    "en": "All chains"
  },
  "blank_chain": {
    "zh-CN": "（空白链）",
    "en": "(blank chain)"
  },
  "scalar": {
    "zh-CN": "标量",
    "en": "Scalar"
  },
  "apply_selection": {
    "zh-CN": "采用选择",
    "en": "Apply selection"
  },
  "reference": {
    "zh-CN": "参考：",
    "en": "Reference: "
  },
  "selected_reference": {
    "zh-CN": "所选参考",
    "en": "Selected reference"
  },
  "no_reference": {
    "zh-CN": "无参考",
    "en": "No reference"
  },
  "method": {
    "zh-CN": "方法：",
    "en": "Method: "
  },
  "region": {
    "zh-CN": "区域：{0}",
    "en": "Region: {0}"
  },
  "original_scores": {
    "zh-CN": "原始分数",
    "en": "Original scores"
  },
  "add_metric_analysis_node": {
    "zh-CN": "添加指标分析节点",
    "en": "Add metric analysis node"
  },
  "metric_analysis": {
    "zh-CN": "指标分析",
    "en": "Metric analysis"
  }
};
export const runtime = {react:19}
export function register({ React, i18n }) {
  const t = i18n.translator(messages);
  const h=React.createElement
  const supported=['workbench.metric_analysis','workbench.proteinmpnn_design','workbench.esm3_generation','workbench.structure_confidence','workbench.comparison','workbench.solubility','workbench.prediction','workbench.sequence_backbone_evaluation']
  const positionName = p => `${p.chain}:${p.author_number}${p.insertion_code}`
  const methodName = value => typeof value === 'string' ? value : JSON.stringify(value)
  function equal(a, b) {
    if (a === b) return true
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
    return Object.keys(a).length === Object.keys(b).length &&
      Object.keys(a).every(key => Object.hasOwn(b, key) && equal(a[key], b[key]))
  }
  function matches(selection, choice) {
    const {region, ...identity} = selection
    return equal(identity, choice.selection)
  }
  function title(choice) {
    const selection = choice.selection
    if (selection.mode === 'exact') {
      return t('label_86', {0: selection.input + 1, 1: choice.object_label, 2: i18n.text(choice.reference_label), 3: selection.selector.metric})
    }
    return selection.reference.kind === 'current' ? selection.metric : `${t("numbered_reference", {number: choice.reference_number, label: choice.reference_label})} · ${selection.metric}`
  }
  function modeOf(selection) {
    return selection.mode === 'exact' ? 'exact_result' :
      selection.reference.kind === 'current' ? 'current_comparisons' : 'fixed_reference'
  }
  function regionName(region) {
    return region?.chains?.join(', ') ?? region?.positions?.map(positionName).join(', ') ?? t('label_90')
  }
  function Editor({context, parameters, readOnly}) {
    const [choices, setChoices] = React.useState([])
    const [selected, setSelected] = React.useState(parameters.selections ?? [])
    const [mode, setMode] = React.useState('current_comparisons')
    const [busy, setBusy] = React.useState(false)
    const [error, setError] = React.useState('')
    const [chains, setChains] = React.useState({})
    const epoch = React.useRef(0), abort = React.useRef(null), inspected = React.useRef(null)
    const samples = context.inputs.metrics.samples
    const sampleKey = JSON.stringify(samples.map(pkg => pkg.id))
    React.useEffect(() => {
      epoch.current++
      inspected.current = null
      setChoices([]); setChains({}); setSelected(parameters.selections ?? [])
      setBusy(false); setError('')
      return () => { epoch.current++; abort.current?.abort() }
    }, [context.projectId, context.nodeId, context.revision, sampleKey])
    async function inspect() {
      const current = ++epoch.current
      abort.current?.abort()
      abort.current = new AbortController()
      setBusy(true); setError('')
      try {
        const response = await context.host.preview('workbench.inspect_metrics', {metrics: samples.map(pkg => pkg.id)}, {}, {signal: abort.current.signal})
        try {
          if (epoch.current !== current) return
          const choices = [...response.data.comparison_rules, ...response.data.choices]
          const saved = parameters.selections?.[0]
          const preferred = saved && choices.find(choice => matches(saved, choice))
          setChoices(choices)
          const first = preferred ?? choices.find(choice => !choice.unavailable) ?? choices[0]
          if (first) setMode(modeOf(first.selection))
          else setError(t('no_sample_metrics'))
          inspected.current = context
        } finally { await context.host.cancelPreview(response.id) }
      } catch (error) { if (epoch.current === current) setError(error.message) }
      finally { if (epoch.current === current) setBusy(false) }
    }
    function change(choice, region, enabled = true) {
      setSelected(previous => {
        const rest = previous.filter(item => !matches(item, choice))
        return enabled ? [...rest, {...choice.selection, ...(region === undefined ? {} : {region})}] : rest
      })
    }
    async function apply() {
      const current = epoch.current
      setBusy(true); setError('')
      try { await inspected.current.update({parameters: {...parameters, selections: selected}}) }
      catch (error) { if (epoch.current === current) setError(error.message) }
      finally { if (epoch.current === current) setBusy(false) }
    }
    const usable = item => choices.some(choice => matches(item, choice) && !choice.unavailable) && (!item.region || item.region.length > 0)
    const modes = [...new Set(choices.map(choice => modeOf(choice.selection)))]
    return h('section', {'aria-label': t('existing_metric_selections')},
      !samples.length && h('p', null, context.inputs.metrics.unavailable),
      ...(!choices.length ? (parameters.selections ?? []).map((selection, index) =>
        h('p', {key: index}, t('saved_rule', {rule: t(modeOf(selection)) + ' · ' + (selection.metric ?? selection.selector.metric)}))) : []),
      h('button', {onClick: inspect, disabled: busy || !samples.length}, t('read_metrics')),
      error && h('p', {role: 'alert'}, error),
      modes.length > 1 && h('label', null, t('selection_mode'),
        h('select', {value: mode, onChange: event => setMode(event.target.value)},
          ...modes.map(key => h('option', {key, value: key}, t(key))))),
      ...selected.map((selection, index) => {
        if (!choices.length) return null
        const choice = choices.find(choice => matches(selection, choice))
        if (choice && mode === modeOf(selection) && !choice.unavailable) return null
        return h('fieldset', {key: `saved-${index}`, disabled: readOnly || busy},
          h('legend', null, t('saved_rule', {rule: t(modeOf(selection)) + ' · ' + (selection.metric ?? selection.selector.metric)})),
          !choice && h('p', null, t('score_not_present_in_current_inputs')),
          h('button', {onClick: () => setSelected(items => items.filter((_, offset) => offset !== index))}, t('remove_selection')))
      }),
      ...choices.filter(choice => mode === modeOf(choice.selection)).map((choice, index) => {
        const number = index + 1
        const selection = selected.find(item => matches(item, choice)), region = selection?.region
        const rule = choice.selection
        const selector = rule.selector
        const scope = rule.comparison_region ?? (selector?.origin === 'comparison' ? choice.source_region : null)
        const visible = (choice.positions ?? []).filter(p => !chains[index] || p.chain === chains[index])
        return h('fieldset', {key: JSON.stringify(rule), disabled: readOnly || busy},
          h('legend', null, title(choice)),
          h('p', null, [
            selector?.origin === 'generation' && t('generation_confidence'),
            choice.evaluation_number && t('evaluation_number', {n: choice.evaluation_number}),
            selector?.sample !== undefined && t('sample_number', {n: selector.sample + 1}),
            methodName(rule.method ?? choice.source_method), rule.unit ?? choice.unit, rule.meaning ?? choice.meaning
          ].filter(Boolean).join(' · ')),
          scope && h('p', null, t('comparison_regions', {subject: regionName(scope.subject), reference: regionName(scope.reference)})),
          choice.unavailable && h('p', null, t('label_87'), choice.unavailable),
          h('label', null, h('input', {type: 'checkbox', 'aria-label': t('use_metric', {0: number}),
            disabled: !!choice.unavailable && !selection, checked: !!selection,
            onChange: event => change(choice, undefined, event.target.checked)}), t('use_metric_2')),
          !choice.unavailable && choice.positions && selection && h(React.Fragment, null,
            h('label', null, h('input', {type: 'checkbox', 'aria-label': t('select_residues', {0: number}), checked: Array.isArray(region),
              onChange: event => change(choice, event.target.checked ? [] : undefined)}), t('select_residues_2')),
            Array.isArray(region) && h(React.Fragment, null,
              h('label', null, t('chain'), h('select', {'aria-label': t('label_88', {0: number}), value: chains[index] ?? '',
                onChange: event => setChains({...chains, [index]: event.target.value})},
                h('option', {value: ''}, t('all_chains')),
                ...[...new Set(choice.positions.map(p => p.chain))].map(chain => h('option', {key: chain, value: chain}, chain || t('blank_chain'))))),
              ...visible.map(p => h('label', {key: positionName(p)}, h('input', {type: 'checkbox', 'aria-label': t('label_89', {0: number, 1: positionName(p)}),
                checked: region.some(item => equal(item, p)), onChange: event => change(choice, event.target.checked ? [...region, p] : region.filter(item => !equal(item, p)))}), positionName(p))))),
          !choice.unavailable && !choice.positions && h('p', null, t('scalar')))
      }),
      h('button', {onClick: apply, disabled: readOnly || busy || !choices.length || !selected.length || !selected.every(usable)}, t('apply_selection')))
  }
  function Viewer({package:pkg,host}) {
    const [document,setDocument]=React.useState(null),[error,setError]=React.useState('')
    React.useEffect(()=>{let active=true;setDocument(null);setError('');host.readFile(pkg.id,pkg.entry).then(blob=>blob.text()).then(text=>{if(active)setDocument(JSON.parse(text))}).catch(error=>{if(active)setError(error.message)});return()=>{active=false}},[pkg.id,pkg.entry])
    return h('section',null,error&&h('p',{role:'alert'},error),
      pkg.format==='workbench.metric_analysis'?(document?.analyses??[]).map((analysis,index)=>h('article',{key:index},
        h('h3',null,`${analysis.object.label??`Object ${index+1}`} · ${analysis.metric}`),
        h('p',null,t("reference"),analysis.reference?.label??(analysis.reference?t("selected_reference"):t("no_reference"))),
        h('p',null,t("method"),methodName(analysis.source_method)),h('p',null,analysis.method,' · ',analysis.unit,' · ',analysis.meaning),
        h('p',null,t("region", {"0": analysis.region===null?t("label_90"):Array.isArray(analysis.region)?analysis.region.map(positionName).join(', '):t("label_91")})),
        h('p',null,t("label_92", {"0": analysis.statistics.count, "1": analysis.statistics.mean, "2": analysis.statistics.minimum, "3": analysis.statistics.maximum})),
        h('details',null,h('summary',null,t("original_scores")),h('table',null,h('tbody',null,analysis.input_values.map((value,i)=>h('tr',{key:i},h('td',null,analysis.positions?.[i]?positionName(analysis.positions[i]):i+1),h('td',null,String(value)))))))))
      :h('button',{disabled:host.readOnly,onClick:async()=>{try{await host.addNode({type:'workbench.analyze_metrics',sources:{metrics:[{kind:'package',id:pkg.id}]},parameters:{}})}catch(error){setError(error.message)}}},t("add_metric_analysis_node")))
  }
  return {
    editors:[{node:'workbench.analyze_metrics',component:Editor,samplePorts:['metrics']}],
    viewers:[{id:'workbench.metric_analysis',name:messages.metric_analysis,formats:supported,component:Viewer}]}
}
