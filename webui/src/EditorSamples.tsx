import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { EditorContext, PackageInfo, PortSource } from '@protein-workbench/module-ui'
import { callPath } from './flow-model'
import type { Run } from './host-client'
import { i18n } from './i18n'

const t = i18n.translator({
  sample: { 'zh-CN': '编辑样本', en: 'Editing sample' },
  choose: { 'zh-CN': '选择一次已交付结果', en: 'Choose a delivered result' },
  prepare: { 'zh-CN': '此来源尚无可选结果', en: 'No delivered result for this source' },
  run: { 'zh-CN': '第 {n} 次运行', en: 'Run {n}' },
  count: { 'zh-CN': '{n} 个数据包', en: '{n} packages' },
  iteration: { 'zh-CN': '第 {n} 次迭代', en: 'Iteration {n}' },
})

export interface SampleBatch { id: string; label: string; packages: PackageInfo[] }
export interface SampleSource { source: PortSource; label: string; batches: SampleBatch[] }

export function sampleBatches(
  source: PortSource, path: string[], runs: Run[], files: Map<string, PackageInfo>,
  accepts: string[], callName: (run: Run, id: string) => string,
): SampleBatch[] {
  if (source.kind === 'package') return []
  const choices: SampleBatch[] = []
  const targetPath = source.kind === 'boundary' ? path.slice(0, -1) : path
  const target = source.kind === 'boundary' ? path.at(-1) : source.node
  for (const [index, run] of runs.entries()) {
    for (const [id, call] of Object.entries(run.nodes)) {
      if ((call.location?.node_id ?? id) !== target) continue
      const invocationPath = callPath(run, id)
      if (invocationPath.length !== targetPath.length || !invocationPath.every((part, i) => part === targetPath[i])) continue
      const label = t('run', {n:index + 1}) + ' · ' + callName(run, id)
      function add(ids: string[], key: string, description: string) {
        const packages = ids.map(pkgId => files.get(pkgId))
        if (packages.every((pkg): pkg is PackageInfo => !!pkg && accepts.includes(pkg.format)))
          choices.push({ id: key, label: description + (packages.length === 1 ? '' : ' · ' + t('count', {n:packages.length})), packages })
      }
      if (source.kind === 'output' && call.status === 'succeeded' && Object.hasOwn(call.outputs, source.port))
        add(call.outputs[source.port], JSON.stringify([run.id, id]), label)
      if (source.kind === 'boundary')
        for (const step of run.scopes?.[id]?.iterations ?? [])
          if (Object.hasOwn(step.inputs, source.port)) add(step.inputs[source.port], JSON.stringify([run.id, id, step.index]), label + ' · ' + t('iteration', {n:step.index}))
    }
  }
  return choices
}

export interface GuardedEditorContext extends EditorContext {
  update(change: Parameters<EditorContext['update']>[0], isCurrent?: () => boolean): Promise<void>
}

interface Props {
  ports: Record<string, SampleSource[]>
  inputNames: Record<string, string>
  context: GuardedEditorContext
  disabled: boolean
  children: (context: EditorContext) => ReactNode
}

export function EditorSamples({ ports, inputNames, context, disabled, children }: Props) {
  const [selection, setSelection] = useState<Record<string, string>>({})
  const generation = useRef(0)
  const mounted = useRef(false)
  useLayoutEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])
  const epoch = generation.current
  const inputs = {...context.inputs}
  const controls: ReactNode[] = []
  for (const [port, groups] of Object.entries(ports)) {
    const batches = groups.map(({source, label, batches}, i) => {
      if (source.kind === 'package') {
        const pkg = inputs[port]?.packages.find(item => item.id === source.id)
        return pkg ? [pkg] : undefined
      }
      const key = JSON.stringify([port, i])
      const batch = batches.find(item => item.id === selection[key])
      controls.push(<label key={key}>{inputNames[port]} · {label}
        <select disabled={disabled || !batches.length} value={batch?.id ?? ''} onChange={e => {
          const value = e.target.value
          generation.current++
          setSelection(previous => ({...previous, [key]:value}))
        }}>
          <option value="">{t(batches.length ? 'choose' : 'prepare')}</option>
          {batches.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
        </select>
      </label>)
      return batch?.packages
    })
    inputs[port] = {...inputs[port], samples:batches.every(batch => batch !== undefined) ? structuredClone(batches.flatMap(batch => batch ?? [])) : []}
  }
  const currentIds = JSON.stringify(Object.entries(inputs).map(([port, input]) => [port, input.samples.map(pkg => pkg.id)]))
  const liveIds = useRef(currentIds)
  useLayoutEffect(() => { liveIds.current = currentIds }, [currentIds])
  const editor = { ...context, inputs, update: (change: Parameters<EditorContext['update']>[0]) =>
    context.update(change, () => mounted.current && epoch === generation.current && currentIds === liveIds.current) }
  return <>{controls.length > 0 && <fieldset><legend>{t('sample')}</legend>{controls}</fieldset>}{children(editor)}</>
}
