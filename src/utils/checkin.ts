import { pinyin } from 'pinyin-pro'
import type { CheckinPerson, Person } from '../types'

const PY_OPTS = { type: 'all', pattern: 'pinyin', toneType: 'none', nonZh: 'spaced', v: true, mode: 'surname', surname: 'head' } as const
const NON_ALNUM = /[^a-z0-9]/

export interface NameKeys { syls: string[][]; inis: string[][]; nameLC: string }

const toneless = (s: string) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ü/g, 'v').toLowerCase()
const uniq = (a: string[]) => a.filter((x, i) => !!x && a.indexOf(x) === i)

/** 统一取签到人员所属部门/单位（兼容旧版仅存 title 的快照） */
export function deptOf(p: Pick<CheckinPerson, 'department' | 'title'>): string {
  return (p.department || p.title || '').trim()
}

function buildKeys(name: string): NameKeys {
  let items: { origin: string; pinyin: string; isZh: boolean; polyphonic?: string[] }[] = []
  try { items = pinyin(name, PY_OPTS) || [] } catch { items = [] }
  const syls: string[][] = [], inis: string[][] = []
  let buf = ''
  const flush = () => { if (buf) { syls.push([buf]); inis.push([buf[0]!]); buf = '' } }
  for (const it of items) {
    if (it.isZh) {
      flush()
      const cands = uniq([toneless(it.pinyin), ...(it.polyphonic || []).map(toneless)]).filter(s => /^[a-z]+$/.test(s))
      const all = uniq([...cands, ...cands.filter(s => s.includes('v')).map(s => s.replace(/v/g, 'u'))])
      syls.push(all)
      inis.push(uniq(all.map(s => s[0]!)))
    } else if (/[a-z0-9]/i.test(it.origin)) buf += it.origin.toLowerCase()
    else flush()
  }
  flush()
  return { syls, inis, nameLC: name.toLowerCase() }
}

const keyCache = new Map<string, NameKeys>()
export function keysOf(name: string): NameKeys {
  let k = keyCache.get(name)
  if (!k) { k = buildKeys(name); keyCache.set(name, k) }
  return k
}

function matchRank(k: NameKeys, q: string): number {
  const L = q.length
  let reach = new Array<boolean>(L + 1).fill(false)
  reach[0] = true
  for (let i = 0; i < k.inis.length; i++) {
    const cands = k.inis[i]!, next = new Array<boolean>(L + 1).fill(false)
    next[L] = reach[L]!
    if (cands.length) {
      for (let j = 0; j < L; j++) if (reach[j]) for (let c = 0; c < cands.length; c++) if (cands[c] === q[j]) { next[j + 1] = true; break }
    } else for (let j = 0; j < L; j++) next[j] = reach[j]!
    if (next[L]) return 2
    reach = next
  }
  reach = new Array<boolean>(L + 1).fill(false)
  reach[0] = true
  for (let i = 0; i < k.syls.length; i++) {
    const cands = k.syls[i]!, next = new Array<boolean>(L + 1).fill(false)
    next[L] = reach[L]!
    if (cands.length) {
      for (let j = 0; j < L; j++) {
        if (!reach[j]) continue
        for (let c = 0; c < cands.length; c++) {
          const s = cands[c]!, max = Math.min(s.length, L - j)
          for (let n = 1; n <= max; n++) {
            if (s.charCodeAt(n - 1) !== q.charCodeAt(j + n - 1)) break
            next[j + n] = true
          }
        }
      }
    } else for (let j = 0; j < L; j++) next[j] = reach[j]!
    if (next[L]) return 3
    reach = next
  }
  return -1
}

/* 1 = 姓名包含；2/3 = 拼音；4 = 部门/职级包含；-1 = 不匹配 */
export function rankOf(p: CheckinPerson, k: NameKeys, q: string): number {
  if (k.nameLC.includes(q)) return 1
  if (NON_ALNUM.test(q)) {
    const hay = `${deptOf(p)} ${p.rankCode || ''}`.toLowerCase()
    return hay.includes(q) ? 4 : -1
  }
  const py = matchRank(k, q)
  if (py > 0) return py
  if (p.rankCode && p.rankCode.toLowerCase() === q) return 4
  return -1
}

export const normQ = (s: string) => s.trim().toLowerCase().replace(/\s+/g, '')

/* ---- 统计（按部门/单位分组） ---- */
export interface DeptStat { name: string; total: number; arrived: number }
export function statsOf(people: CheckinPerson[], checks: Record<string, string>) {
  const byDept: DeptStat[] = [], byName = new Map<string, DeptStat>()
  let arrived = 0
  for (const p of people) {
    const ok = !!checks[p.id]
    if (ok) arrived++
    const dept = deptOf(p)
    let d = byName.get(dept)
    if (!d) { d = { name: dept, total: 0, arrived: 0 }; byName.set(dept, d); byDept.push(d) }
    d.total++
    if (ok) d.arrived++
  }
  return { total: people.length, arrived, absent: people.length - arrived, byDept }
}

export function toCheckinPerson(p: Person): CheckinPerson {
  const department = p.department || p.title || ''
  return {
    id: p.id,
    name: p.name,
    rankCode: p.rankCode || '',
    department,
    title: department,
  }
}

/* 「名单」与签到表名单快照的差异 */
export function diffRoster(live: Person[], snap: CheckinPerson[], checks: Record<string, string>) {
  const old = new Map(snap.map(p => [p.id, p])), now = new Map(live.map(p => [p.id, p]))
  let added = 0, removed = 0, changed = 0, removedChecked = 0
  for (const p of live) {
    const o = old.get(p.id)
    if (!o) added++
    else if (
      o.name !== p.name
      || deptOf(o) !== (p.department || p.title || '')
      || (o.rankCode || '') !== (p.rankCode || '')
    ) changed++
  }
  for (const p of snap) if (!now.has(p.id)) { removed++; if (checks[p.id]) removedChecked++ }
  return { added, removed, changed, removedChecked, same: !added && !removed && !changed }
}

export function describeDiff(d: { added: number; removed: number; changed: number }) {
  return [d.added && `新增 ${d.added}`, d.removed && `移除 ${d.removed}`, d.changed && `更新 ${d.changed}`].filter(Boolean).join('、')
}

const pad = (n: number) => String(n).padStart(2, '0')
export const fmtTime = (iso: string) => { const d = new Date(iso); return `${pad(d.getHours())}:${pad(d.getMinutes())}` }
export const fmtStamp = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
export const fileSafe = (s: string) => s.replace(/[\\/:*?"<>|\r\n]+/g, '_').trim() || '签到表'
export const uid = (p: string) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
