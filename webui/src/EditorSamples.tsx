import type { PackageInfo, PortSource } from '@protein-workbench/module-ui'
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
