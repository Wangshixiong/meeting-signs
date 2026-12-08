import { DEFAULT_RANKS } from '../constants'
import type { Person, RankItem, SortTieBreaker } from '../types'
import { importLines, sortPeopleByRank } from '../utils/people'
import type { MeetingToolDefinition } from './types'

export interface ParseRosterInput {
  rawText: string
  autoSplit?: boolean
  ranks?: RankItem[]
  startSeq?: number
}

export interface ParseRosterOutput {
  people: Person[]
  count: number
  recognizedRanks: number
}

export const parseAndImportRosterTool: MeetingToolDefinition<ParseRosterInput, ParseRosterOutput> = {
  name: 'parse_and_import_roster',
  title: '解析并导入参会名单',
  category: 'roster',
  description: '将文本名单解析为结构化参会人员列表，自动识别「姓名｜职级｜部门」格式并匹配 A/B/C/D/E 职级字典。',
  inputSchema: {
    type: 'object',
    properties: {
      rawText: { type: 'string', description: '原始名单文本，每行一人，支持「姓名｜职级｜部门」或顿号/逗号分隔' },
      autoSplit: { type: 'boolean', description: '是否自动按顿号/逗号/反斜杠分行并去空格', default: true },
    },
    required: ['rawText'],
  },
  execute(input) {
    const rawText = String(input?.rawText || '')
    const autoSplit = input?.autoSplit !== false
    const ranks = input?.ranks?.length ? input.ranks : DEFAULT_RANKS
    let seq = input?.startSeq ?? 1
    const people = importLines(rawText, autoSplit, () => `p${seq++}`, ranks)
    if (!people.length) {
      return { ok: false, tool: 'parse_and_import_roster', error: '未解析到有效人员姓名', summary: '名单文本为空或无有效记录' }
    }
    const recognizedRanks = people.filter(p => !!p.rankCode).length
    return {
      ok: true,
      tool: 'parse_and_import_roster',
      data: { people, count: people.length, recognizedRanks },
      summary: `成功解析 ${people.length} 人，其中自动识别职级 ${recognizedRanks} 人`,
    }
  },
}

export interface SortRosterInput {
  people: Person[]
  ranks?: RankItem[]
  tieBreaker?: SortTieBreaker
}

export interface SortRosterOutput {
  people: Person[]
  rankedCount: number
  unrankedCount: number
}

export const sortRosterByRankTool: MeetingToolDefinition<SortRosterInput, SortRosterOutput> = {
  name: 'sort_roster_by_rank',
  title: '按职级自动礼宾排序',
  category: 'roster',
  description: '依据企业职级字典权重（A1→A2→B1→B2→C1→C2→D1→D2→E）对参会名单执行礼宾次序自动排序，并输出标准 sortOrder。',
  inputSchema: {
    type: 'object',
    properties: {
      people: { type: 'array', description: '待排序的参会人员数组' },
      tieBreaker: {
        type: 'string',
        description: '同职级二级排序规则',
        enum: ['keep_order', 'department', 'pinyin'],
        default: 'keep_order',
      },
    },
    required: ['people'],
  },
  execute(input) {
    const list = Array.isArray(input?.people) ? input.people : []
    const ranks = input?.ranks?.length ? input.ranks : DEFAULT_RANKS
    const tieBreaker: SortTieBreaker = input?.tieBreaker || 'keep_order'
    const sorted = sortPeopleByRank(list, ranks, tieBreaker)
    const rankedCount = sorted.filter(p => !!p.rankCode).length
    const unrankedCount = sorted.length - rankedCount
    return {
      ok: true,
      tool: 'sort_roster_by_rank',
      data: { people: sorted, rankedCount, unrankedCount },
      summary: `已按职级完成 ${sorted.length} 人礼宾排序（已定级 ${rankedCount} 人，未定级 ${unrankedCount} 人）`,
    }
  },
}
