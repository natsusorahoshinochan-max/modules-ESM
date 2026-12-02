import { useState } from 'react'
import type { PackageInfo, PortSource } from '@protein-workbench/module-ui'
import { i18n } from './i18n'

const t = i18n.translator({
  fixed: { 'zh-CN': '固定数据包', en: 'Fixed package' },
  choose: { 'zh-CN': '选择数据包', en: 'Choose a package' },
  empty: { 'zh-CN': '尚无来源', en: 'No sources' },
  append: { 'zh-CN': '追加来源', en: 'Append source' },
  replace: { 'zh-CN': '替换全部来源', en: 'Replace all sources' },
  remove: { 'zh-CN': '移除', en: 'Remove' },
  up: { 'zh-CN': '上移', en: 'Move up' },
  down: { 'zh-CN': '下移', en: 'Move down' },
})

interface Props {
  name: string
  many: boolean
  sources: PortSource[]
  packages: PackageInfo[]
  disabled: boolean
  describe(source: PortSource): string
  onChange(next: PortSource[]): void
}

export function PortSources({ name, many, sources, packages, disabled, describe, onChange }: Props) {
  const [choice, setChoice] = useState('')
  const selected = packages.find(pkg => pkg.id === choice)
  function move(index: number, offset: number) {
    const next = [...sources]
    next.splice(index + offset, 0, ...next.splice(index, 1))
    onChange(next)
  }
  function add(replace: boolean) {
    if (!selected) return
    const source: PortSource = {kind:'package', id:selected.id}
    onChange(replace ? [source] : [...sources, source])
    setChoice('')
  }
  return <fieldset disabled={disabled}>
    <legend>{name}</legend>
    {sources.length ? <ol>{sources.map((source, index) => <li key={JSON.stringify(source)}>
      <span>{describe(source)}</span>
      {sources.length > 1 && <>
        <button type="button" disabled={!index} aria-label={t('up') + ' ' + describe(source)} onClick={() => move(index, -1)}>↑</button>
        <button type="button" disabled={index === sources.length - 1} aria-label={t('down') + ' ' + describe(source)} onClick={() => move(index, 1)}>↓</button>
      </>}
      <button type="button" onClick={() => onChange(sources.filter((_, i) => i !== index))}>{t('remove')}</button>
    </li>)}</ol> : <p>{t('empty')}</p>}
    <label>{t('fixed')}<select aria-label={name + ' · ' + t('fixed')} value={selected?.id ?? ''} onChange={e => setChoice(e.target.value)}>
      <option value="">{t('choose')}</option>
      {packages.map(pkg => <option key={pkg.id} value={pkg.id}>{describe({kind:'package', id:pkg.id})}</option>)}
    </select></label>
    {(many || !sources.length) && <button type="button" disabled={!selected} onClick={() => add(false)}>{t('append')}</button>}
    {!!sources.length && <button type="button" disabled={!selected} onClick={() => add(true)}>{t('replace')}</button>}
  </fieldset>
}
