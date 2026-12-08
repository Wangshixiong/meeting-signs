import { DEFAULT_RANKS, PAGESIZE } from '../constants'
import type { Person, RankItem, SignConfig } from '../types'
import { buildSignHTML } from '../utils/sign'
import type { MeetingToolDefinition } from './types'

export interface GenerateTableSignsInput {
  config: SignConfig
  people: Person[]
  ranks?: RankItem[]
}

export interface GenerateTableSignsOutput {
  html: string
  pageCssRule: string
  includedCount: number
  pageCount: number
}

export const generateTableSignsTool: MeetingToolDefinition<GenerateTableSignsInput, GenerateTableSignsOutput> = {
  name: 'generate_table_signs',
  title: '生成桌签/台签打印排版',
  category: 'sign',
  description: '根据名单、职级/部门小字配置及纸张模版生成可直接打印的台签 HTML、分页数与 @page 纸张指令。',
  inputSchema: {
    type: 'object',
    properties: {
      config: { type: 'object', description: '台签样式配置（mode、font、size、showTitle、bold、excluded 等）' },
      people: { type: 'array', description: '参会人员列表（按当前礼宾次序）' },
    },
    required: ['config', 'people'],
  },
  execute(input) {
    const cfg = input?.config
    const people = Array.isArray(input?.people) ? input.people : []
    const ranks = input?.ranks?.length ? input.ranks : DEFAULT_RANKS
    if (!cfg) {
      return { ok: false, tool: 'generate_table_signs', error: '缺少台签配置 config', summary: '无法生成台签：缺少配置' }
    }
    const selected = people.filter(p => !cfg.excluded.includes(p.id))
    if (!selected.length) {
      return { ok: false, tool: 'generate_table_signs', error: '没有可打印的参会人员', summary: '未勾选任何打印人员' }
    }
    const html = buildSignHTML(cfg, people, ranks)
    const pageCssRule = PAGESIZE[cfg.mode]
      ? `@page{size:${PAGESIZE[cfg.mode]};margin:0}`
      : '@page{size:A4 portrait;margin:0}'
    const pageCount = cfg.mode === 'seatcard'
      ? Math.ceil(selected.length / 5)
      : cfg.mode === 'strip'
        ? Math.ceil(selected.length / Math.max(2, cfg.perPage || 4))
        : selected.length

    return {
      ok: true,
      tool: 'generate_table_signs',
      data: { html, pageCssRule, includedCount: selected.length, pageCount },
      summary: `已为 ${selected.length} 人生成 ${pageCount} 页台签（模版：${cfg.mode}）`,
    }
  },
}
