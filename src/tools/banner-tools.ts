import type { Banner } from '../types'
import { dateToISO, hexNorm, isoToCN } from '../utils/banner'
import { clamp } from '../utils/misc'
import type { MeetingToolDefinition } from './types'

export interface BuildBannerSpecInput {
  banner: Partial<Banner>
  ratio?: '16-9' | '4-3'
}

export interface BuildBannerSpecOutput {
  banner: Banner
  ratio: '16-9' | '4-3'
  displayDateCN: string
  resolution: { width: number; height: number }
}

export const buildBannerSpecTool: MeetingToolDefinition<BuildBannerSpecInput, BuildBannerSpecOutput> = {
  name: 'build_banner_spec',
  title: '生成标准大屏会标配置',
  category: 'banner',
  description: '校验并规整会标标题、日期（自动转 ISO 并输出中文格式）、色值、字号与投影比例，输出可供全屏投放和高清 PNG 导出的标准会标参数。',
  inputSchema: {
    type: 'object',
    properties: {
      banner: { type: 'object', description: '会标参数（title、date、bg、fg、titleSize、dateSize、font 等）' },
      ratio: { type: 'string', description: '大屏宽高比', enum: ['16-9', '4-3'], default: '16-9' },
    },
    required: ['banner'],
  },
  execute(input) {
    const raw = input?.banner || {}
    const ratio: '16-9' | '4-3' = input?.ratio === '4-3' ? '4-3' : '16-9'
    const isoDate = dateToISO(raw.date || '') || new Date().toISOString().slice(0, 10)
    const banner: Banner = {
      id: raw.id || `b${Date.now().toString(36)}`,
      title: String(raw.title ?? '中粮集团年度工作会议'),
      date: isoDate,
      bg: hexNorm(raw.bg, '#A52615'),
      fg: hexNorm(raw.fg, '#FFFF00'),
      titleSize: clamp(Number(raw.titleSize) || 75, 8, 300),
      dateSize: clamp(Number(raw.dateSize) || 30, 8, 300),
      font: raw.font || 'zhongsong',
      customFont: String(raw.customFont || ''),
      titleOff: Number(raw.titleOff) || 0,
      dateOff: Number(raw.dateOff) || 0,
      spacing: clamp(Number(raw.spacing) || 0, -50, 100),
      lineH: clamp(Number(raw.lineH) || 1.5, 0.5, 5),
      scaleX: clamp(raw.scaleX == null ? 80 : Number(raw.scaleX), 30, 300),
      shadow: {
        color: hexNorm(raw.shadow?.color, '#000000'),
        opacity: clamp(Number(raw.shadow?.opacity ?? 60), 0, 100),
        angle: clamp(Number(raw.shadow?.angle ?? 45), 0, 360),
        dist: clamp(Number(raw.shadow?.dist ?? 8), 0, 100),
        blur: clamp(Number(raw.shadow?.blur ?? 3), 0, 200),
      },
    }
    const height = 2160
    const width = ratio === '4-3' ? 2880 : 3840
    return {
      ok: true,
      tool: 'build_banner_spec',
      data: { banner, ratio, displayDateCN: isoToCN(isoDate), resolution: { width, height } },
      summary: `会标参数已就绪：「${banner.title.split('\n')[0] || '未命名'}」（${width}×${height}）`,
    }
  },
}
