import { DEFAULT_RANKS } from '../constants'
import type { Person, RankItem, SortTieBreaker } from '../types'

const zhCollator = new Intl.Collator('zh-CN', { numeric: true, sensitivity: 'base' })

/** 根据输入文本匹配职级编码（支持编码如 A1/b2、名称如 部门正职、大类简写如 A级） */
export function matchRankCode(rawToken: string, ranks: RankItem[] = DEFAULT_RANKS): string {
  const token = String(rawToken || '').trim()
  if (!token) return ''
  const upper = token.toUpperCase().replace(/级$/, '')
  const exactCode = ranks.find(r => r.code.toUpperCase() === upper)
  if (exactCode) return exactCode.code
  const exactName = ranks.find(r => r.name.trim() === token)
  if (exactName) return exactName.code
  // 匹配大类简写，如 "A" / "A级" -> 同大类权重最小的一项
  const groupMatches = ranks
    .filter(r => r.group.toUpperCase() === upper)
    .sort((a, b) => a.weight - b.weight)
  if (groupMatches.length) return groupMatches[0]!.code
  return ''
}

export function getRankWeight(rankCode: string, ranks: RankItem[] = DEFAULT_RANKS): number {
  if (!rankCode) return Number.MAX_SAFE_INTEGER
  const found = ranks.find(r => r.code.toUpperCase() === rankCode.toUpperCase())
  return found ? found.weight : Number.MAX_SAFE_INTEGER - 1
}

export function getRankItem(rankCode: string, ranks: RankItem[] = DEFAULT_RANKS): RankItem | null {
  if (!rankCode) return null
  return ranks.find(r => r.code.toUpperCase() === rankCode.toUpperCase()) || null
}

/** 兼容旧版数据（仅含 { id, name, title }）并补齐职级与部门字段 */
export function normalizePerson(raw: Partial<Person> & { id: string; name: string }, ranks: RankItem[] = DEFAULT_RANKS): Person {
  const title = typeof raw.title === 'string' ? raw.title.trim() : ''
  let rankCode = typeof raw.rankCode === 'string' ? raw.rankCode.trim() : ''
  let department = typeof raw.department === 'string' ? raw.department.trim() : ''

  if (!rankCode && title) {
    const matched = matchRankCode(title, ranks)
    if (matched) rankCode = matched
  }
  if (!department && title && !matchRankCode(title, ranks)) {
    department = title
  }

  return {
    id: raw.id,
    name: raw.name.trim(),
    rankCode,
    department,
    title,
    sortOrder: typeof raw.sortOrder === 'number' ? raw.sortOrder : undefined,
  }
}

/**
 * 解析单行人员：
 * - 1 段：姓名
 * - 2 段：姓名｜职级 或 姓名｜部门/职务（自动识别职级）
 * - 3 段：姓名｜职级｜部门（若第 2 段非职级且第 3 段为职级，自动兼容 姓名｜部门｜职级）
 * - 4 段：姓名｜职级｜部门｜台签展示头衔
 */
export function parseLine(line: string, uid: () => string, ranks: RankItem[] = DEFAULT_RANKS): Person | null {
  const trimmed = line.trim()
  if (!trimmed) return null
  const parts = trimmed.split(/[｜|\t]+/).map(s => s.trim())
  const name = parts[0] || ''
  if (!name) return null

  let rankCode = ''
  let department = ''
  let title = ''

  if (parts.length === 2) {
    const p1 = parts[1] || ''
    const matched = matchRankCode(p1, ranks)
    if (matched) {
      rankCode = matched
    } else {
      department = p1
      title = p1
    }
  } else if (parts.length === 3) {
    const p1 = parts[1] || ''
    const p2 = parts[2] || ''
    const m1 = matchRankCode(p1, ranks)
    const m2 = matchRankCode(p2, ranks)
    if (m1) {
      rankCode = m1
      department = p2
      title = p2
    } else if (m2) {
      department = p1
      rankCode = m2
      title = p1
    } else {
      department = p1
      title = p2 || p1
    }
  } else if (parts.length >= 4) {
    const p1 = parts[1] || ''
    const p2 = parts[2] || ''
    const p3 = parts[3] || ''
    rankCode = matchRankCode(p1, ranks) || p1
    department = p2
    title = p3 || p2
  }

  return { id: uid(), name, rankCode, department, title }
}

/* 「自动替换」开启时：去除行内普通空格（保留 Tab 供粘贴表格列），「,」「，」「、」「\」自动分行 */
export function preprocessImport(raw: string, auto: boolean) {
  let text = raw
  if (auto) text = text.replace(/[ \u3000]+/g, '').replace(/[、，,\\]/g, '\n')
  return text.split(/\r?\n+/).map(s => s.trim()).filter(Boolean)
}

export function importLines(raw: string, auto: boolean, uid: () => string, ranks: RankItem[] = DEFAULT_RANKS): Person[] {
  return preprocessImport(raw, auto)
    .map(l => parseLine(l, uid, ranks))
    .filter((p): p is Person => !!p)
}

/** 按职级权重升序排序（未定级排在末尾），支持同职级二级排序规则 */
export function sortPeopleByRank(
  people: Person[],
  ranks: RankItem[] = DEFAULT_RANKS,
  tieBreaker: SortTieBreaker = 'keep_order',
): Person[] {
  const indexed = people.map((person, index) => ({
    person,
    index,
    weight: getRankWeight(person.rankCode, ranks),
  }))

  indexed.sort((a, b) => {
    if (a.weight !== b.weight) return a.weight - b.weight
    if (tieBreaker === 'department') {
      const deptA = a.person.department || '\uffff'
      const deptB = b.person.department || '\uffff'
      const cmp = zhCollator.compare(deptA, deptB)
      if (cmp !== 0) return cmp
    } else if (tieBreaker === 'pinyin') {
      const cmp = zhCollator.compare(a.person.name, b.person.name)
      if (cmp !== 0) return cmp
    }
    return a.index - b.index
  })

  return indexed.map((item, idx) => ({
    ...item.person,
    sortOrder: idx + 1,
  }))
}
