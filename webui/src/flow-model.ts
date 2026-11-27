import { i18n } from './i18n'
const messages = {
  "the_port_no_longer_exists": {
    "zh-CN": "端口已不存在",
    "en": "The port no longer exists"
  },
  "a_node_cannot_connect_to_itself": {
    "zh-CN": "不能连接节点自身",
    "en": "A node cannot connect to itself"
  },
  "incompatible_formats_add_a_conversion_node": {
    "zh-CN": "端口格式不兼容，请使用明确的转换节点",
    "en": "Incompatible formats; add a conversion node"
  },
  "this_input_accepts_one_data_package": {
    "zh-CN": "此输入只接受一个数据包",
    "en": "This input accepts one data package"
  },
  "this_connection_already_exists": {
    "zh-CN": "这条连接已存在",
    "en": "This connection already exists"
  },
  "this_input_already_has_data_or_a": {
    "zh-CN": "此输入已有数据或连线",
    "en": "This input already has data or a connection"
  },
  "this_connection_would_create_a_cycle": {
    "zh-CN": "此连接会形成循环",
    "en": "This connection would create a cycle"
  },
  unavailable_source: {"zh-CN":"数据来源不可用","en":"The input source is unavailable"},
  "for_each_package": {
    "zh-CN": "逐项处理",
    "en": "For each package"
  },
  "repeat_subflow": {
    "zh-CN": "循环",
    "en": "Repeat subflow"
  },
  "subflow_changed_return_to_its_parent": {
    "zh-CN": "子流程已改变，请返回上一级",
    "en": "Subflow changed; return to its parent"
  }
};
const t = i18n.translator(messages)
import type { Edge, Flow, FlowNode, PortSource, PackageInfo } from '@protein-workbench/module-ui'
import type { Catalog, NodeDeclaration, Run } from './host-client'

export function declarationFor(node: FlowNode | undefined, catalog: Catalog): NodeDeclaration | undefined {
  if (!node) return undefined
  if ((node.type === 'host.map' || node.type === 'host.repeat') && node.scope) return {
    id: node.type, module_id: 'host', name: node.type === 'host.map' ? t("for_each_package") : t("repeat_subflow"),
    inputs: node.scope.inputs, outputs: node.scope.outputs, parameters: {},
  }
  return catalog.nodes.find(item => item.id === node.type)
}

export function flowAt(root: Flow, path: readonly string[]): Flow | undefined {
  let current = root
  for (const id of path) {
    const next = current.nodes.find(node => node.id === id)?.scope?.body
    if (!next) return undefined
    current = next
  }
  return current
}

export function replaceFlow(root: Flow, path: readonly string[], update: (flow: Flow) => Flow): Flow {
  if (!path.length) return update(root)
  const [id, ...tail] = path
  if (!root.nodes.some(node => node.id === id && node.scope)) throw new Error(t("subflow_changed_return_to_its_parent"))
  return { ...root, nodes: root.nodes.map(node => node.id === id && node.scope ? { ...node, scope: { ...node.scope, body: replaceFlow(node.scope.body, tail, update) } } : node) }
}

/** Edges are a projection of target port sources, in their stored order. */
export function flowEdges(flow: Flow): Edge[] {
  const edges: Edge[] = []
  for (const target of flow.nodes) {
    for (const [port, sources] of Object.entries(target.sources)) {
      for (const source of sources) {
        if (source.kind === 'output') edges.push({source: source.node, source_port: source.port, target: target.id, target_port: port})
      }
    }
  }
  return edges
}

export function fixedInputs(node: FlowNode): Record<string, string[]> {
  return Object.fromEntries(Object.entries(node.sources).map(([port, sources]) =>
    [port, sources.flatMap(source => source.kind === 'package' ? [source.id] : [])]))
}

function sourceKey(source: PortSource): string {
  switch (source.kind) {
    case 'output': return JSON.stringify(['output', source.node, source.port])
    case 'package': return JSON.stringify(['package', source.id])
    case 'boundary': return JSON.stringify(['boundary', source.port])
  }
}

type SourceContext = {packages?: readonly PackageInfo[]; scopeNode?: FlowNode}
function writeSources(flow: Flow, id: string, port: string, sources: PortSource[]): Flow {
  return {...flow, nodes: flow.nodes.map(node => {
    if (node.id !== id) return node
    const updated = {...node.sources}
    if (sources.length) updated[port] = sources
    else delete updated[port]
    return {...node, sources: updated}
  })}
}

function upstreamContains(flow: Flow, start: string, id: string): boolean {
  const visited = new Set<string>()
  const pending = [start]
  while (pending.length) {
    const current = pending.pop()!
    if (current === id) return true
    if (visited.has(current)) continue
    visited.add(current)
    const node = flow.nodes.find(item => item.id === current)
    for (const list of Object.values(node?.sources ?? {})) {
      for (const source of list) if (source.kind === 'output') pending.push(source.node)
    }
  }
  return false
}

/** Replace one ordered list in one edit. Existing unavailable sources can still be removed. */
export function setPortSources(flow: Flow, catalog: Catalog, id: string, port: string, sources: PortSource[], context: SourceContext = {}): Flow {
  const target = flow.nodes.find(node => node.id === id)
  const input = declarationFor(target, catalog)?.inputs[port]
  if (!target || !input) throw new Error(t('the_port_no_longer_exists'))
  if (input.cardinality === 'one' && sources.length > 1) throw new Error(t('this_input_already_has_data_or_a'))
  const seen = new Set<string>()
  const existing = new Set((target.sources[port] ?? []).map(sourceKey))
  for (const source of sources) {
    const key = sourceKey(source)
    if (seen.has(key)) throw new Error(t('this_connection_already_exists'))
    seen.add(key)
    if (existing.has(key)) continue
    let formats: string[]
    let cardinality = 'one'
    switch (source.kind) {
      case 'output': {
        const output = declarationFor(flow.nodes.find(node => node.id === source.node), catalog)?.outputs[source.port]
        if (!output) throw new Error(t('the_port_no_longer_exists'))
        if (upstreamContains(flow, source.node, id)) throw new Error(t('this_connection_would_create_a_cycle'))
        formats = [output.format]
        cardinality = output.cardinality
        break
      }
      case 'package': {
        const pkg = context.packages?.find(item => item.id === source.id)
        if (!pkg) throw new Error(t('unavailable_source'))
        formats = [pkg.format]
        break
      }
      case 'boundary': {
        const scope = context.scopeNode?.scope
        const outer = scope?.inputs[source.port]
        if (!outer) throw new Error(t('the_port_no_longer_exists'))
        formats = outer.accepts
        cardinality = context.scopeNode?.type === 'host.map' && scope?.item_input === source.port ? 'one' : outer.cardinality
        break
      }
      default: throw new Error(t('unavailable_source'))
    }
    if (!formats.every(format => input.accepts.includes(format))) throw new Error(t('incompatible_formats_add_a_conversion_node'))
    if (input.cardinality === 'one' && cardinality === 'many') throw new Error(t('this_input_accepts_one_data_package'))
  }
  return writeSources(flow, id, port, structuredClone(sources))
}

export function disconnectEdge(flow: Flow, index: number): Flow {
  const edge = flowEdges(flow)[index]
  if (!edge) throw new Error(t('the_port_no_longer_exists'))
  const node = flow.nodes.find(item => item.id === edge.target)!
  const list = node.sources[edge.target_port].filter(source =>
    !(source.kind === 'output' && source.node === edge.source && source.port === edge.source_port))
  return writeSources(flow, node.id, edge.target_port, list)
}

export function connectEdge(flow: Flow, catalog: Catalog, edge: Edge, replacingIndex?: number, context?: SourceContext): Flow {
  if (replacingIndex !== undefined) {
    const old = flowEdges(flow)[replacingIndex]
    if (old && old.source === edge.source && old.source_port === edge.source_port && old.target === edge.target && old.target_port === edge.target_port) return flow
    flow = disconnectEdge(flow, replacingIndex)
  }
  const target = flow.nodes.find(node => node.id === edge.target)
  const source: PortSource = {kind: 'output', node: edge.source, port: edge.source_port}
  return setPortSources(flow, catalog, edge.target, edge.target_port, [...(target?.sources[edge.target_port] ?? []), source], context)
}

export function connectionProblem(flow: Flow, catalog: Catalog, edge: Edge, replacingIndex?: number): string {
  try { connectEdge(flow, catalog, edge, replacingIndex); return '' }
  catch (failure) { return failure instanceof Error ? failure.message : String(failure) }
}

export function filterSources(flow: Flow, keep: (source: PortSource, node: FlowNode, port: string) => boolean): Flow {
  return {...flow, nodes: flow.nodes.map(node => {
    const sources: FlowNode['sources'] = {}
    for (const [port, list] of Object.entries(node.sources)) {
      const retained = list.filter(source => keep(source, node, port))
      if (retained.length) sources[port] = retained
    }
    return {...node, sources}
  })}
}

export function removeNodes(flow: Flow, ids: string[]): Flow {
  const removed = new Set(ids)
  return filterSources({...flow, nodes: flow.nodes.filter(node => !removed.has(node.id))},
    source => source.kind !== 'output' || !removed.has(source.node))
}

/** Copy selected graph identities together, keeping their internal wires, package and boundary sources. */
type CopiedNode = {original: string; node: FlowNode; descendants: Map<string,string>}
export function copySelectedNodes(flow: Flow, ids: string[]): CopiedNode[] {
  function copyLevel(nodes: FlowNode[]): CopiedNode[] {
    const identities = new Map(nodes.map(node => [node.id, crypto.randomUUID()]))
    return nodes.map(item => {
      const node = structuredClone(item)
      node.id = identities.get(item.id)!
      for (const [port, sources] of Object.entries(node.sources)) {
        node.sources[port] = sources.filter(source => source.kind !== 'output' || identities.has(source.node))
          .map(source => source.kind === 'output' ? {...source, node: identities.get(source.node)!} : source)
        if (!node.sources[port].length) delete node.sources[port]
      }
      const descendants = new Map<string,string>()
      if (node.scope) {
        const children = copyLevel(node.scope.body.nodes)
        const childIds = new Map(children.map(child => [child.original, child.node.id]))
        for (const child of children) {
          descendants.set(child.original, child.node.id)
          for (const [original, duplicate] of child.descendants) descendants.set(original, duplicate)
        }
        node.scope.body = {nodes: children.map(child => child.node)}
        node.scope.output_bindings = node.scope.output_bindings.map(binding => ({...binding, node: childIds.get(binding.node)!}))
      }
      return {original: item.id, node, descendants}
    })
  }
  return copyLevel(flow.nodes.filter(node => ids.includes(node.id)))
}

export function callLabel(run: Run, id: string): string {
  const labels: string[] = []
  const visited = new Set<string>()
  let current: string | undefined = id
  while (current && !visited.has(current)) {
    visited.add(current)
    const location: Run['nodes'][string]['location'] = run.nodes[current]?.location
    labels.unshift(location ? `${location.round ? `Round ${location.round} · ` : ''}${location.item ? `Item ${location.item} · ` : ''}${location.node_id}` : current)
    current = location?.parent_scope
  }
  return labels.join(' / ')
}

export function callPath(run: Run, id: string): string[] {
  const path: string[]=[]
  const visited=new Set<string>()
  let parent=run.nodes[id]?.location?.parent_scope
  while(parent&&!visited.has(parent)) {
    visited.add(parent)
    const location: Run['nodes'][string]['location']=run.nodes[parent]?.location
    path.unshift(location?.node_id??parent)
    parent=location?.parent_scope
  }
  return path
}
