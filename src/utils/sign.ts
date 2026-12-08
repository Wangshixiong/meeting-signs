import { DEFAULT_RANKS, FONTS } from '../constants'
import type { Person, RankItem, SignConfig } from '../types'
import { esc } from './misc'
import { getRankItem } from './people'

export function signFont(cfg: SignConfig) {
  if (cfg.font === 'custom') return cfg.customFont && cfg.customFont.trim() ? cfg.customFont.trim() : FONTS.xinwei
  return FONTS[cfg.font] || FONTS.xinwei
}

export function autoFontSize(len: number, mode: string, perPage: number) {
  if (mode === 'standard' || mode === 'paper190' || mode === 'qinchuan' || mode === 'lianmengcun') return 155
  if (mode === 'table200x120') return 96
  if (mode === 'seatcard') return Math.min(130, Math.round(567 / Math.max(len, 1)))
  if (mode === 'fold') return len <= 2 ? 250 : len === 3 ? 220 : len === 4 ? 180 : len === 5 ? 150 : len === 6 ? 125 : 105
  const stripH = 297 / perPage
  const base = Math.round(stripH * 0.42 * 2.835)
  const k = len <= 2 ? 1 : len === 3 ? .88 : len === 4 ? .74 : len === 5 ? .6 : .5
  return Math.round(base * k)
}

export function resolveSignSubtitle(p: Person, cfg: SignConfig, ranks: RankItem[] = DEFAULT_RANKS): string {
  const source = cfg.subtitleSource || 'title_or_dept'
  if (source === 'department') return p.department || p.title || ''
  if (source === 'rank') {
    const r = getRankItem(p.rankCode, ranks)
    return r ? r.name : p.rankCode
  }
  if (source === 'title') return p.title || ''
  return p.title || p.department || ''
}

/* 生成打印/预览 HTML（保持物理打印类名与尺寸完全一致） */
export function buildSignHTML(cfg: SignConfig, people: Person[], ranks: RankItem[] = DEFAULT_RANKS): string {
  const font = signFont(cfg)
  const ppl = people.filter(p => !cfg.excluded.includes(p.id))
  const mk = (p: Person) => {
    const label = cfg.mode === 'seatcard' ? p.name : (p.name.length === 2 ? p.name[0] + '　' + p.name[1] : p.name)
    const size = cfg.size > 0 ? cfg.size : autoFontSize(label.length, cfg.mode, cfg.perPage)
    if (cfg.mode === 'seatcard')
      return `<div class="seat-col"><div class="sign-name" style="font-family:${font};font-size:${size}pt;font-weight:${cfg.bold ? 700 : 400}">${[...p.name].map(c => esc(c)).join('<br>')}</div></div>`
    const titleSize = cfg.mode === 'standard' ? Math.round(size * .22) + 'pt' : ''
    const subtitle = cfg.showTitle ? resolveSignSubtitle(p, cfg, ranks) : ''
    const inner = `<div class="inner">${subtitle ? `<div class="sign-title"${titleSize ? ` style="font-size:${titleSize}"` : ''}>${esc(subtitle)}</div>` : ''}<div class="sign-name" style="font-family:${font};font-size:${size}pt;font-weight:${cfg.bold ? 700 : 400}">${esc(label)}</div></div>`
    if (cfg.mode === 'standard') return `<div class="sheet"><div class="std-frame"><div class="std-half rev">${inner}</div><div class="std-half">${inner}</div></div></div>`
    if (cfg.mode === 'paper190') return `<div class="sheet" style="width:190mm;height:178mm"><div class="std-frame nofold" style="width:100%;height:100%"><div class="std-half rev">${inner}</div><div class="std-half">${inner}</div></div></div>`
    if (cfg.mode === 'qinchuan') return `<div class="sheet" style="width:195mm;height:175mm"><div class="std-frame nofold" style="width:100%;height:100%"><div class="std-half rev">${inner}</div><div class="std-half">${inner}</div></div></div>`
    if (cfg.mode === 'lianmengcun') return `<div class="sheet"><div class="std-frame" style="width:200mm;height:180mm"><div class="std-half rev" style="height:90mm">${inner}</div><div class="std-half" style="height:90mm">${inner}</div></div></div>`
    if (cfg.mode === 'table200x120') return `<div class="sheet t200-card" style="width:120mm;height:200mm"><div class="t200-blank"></div><div class="t200-name rev">${inner}</div><div class="t200-name">${inner}</div><div class="t200-blank"></div></div>`
    if (cfg.mode === 'fold') return `<div class="sheet"><div class="fold-half rev">${inner}</div><div class="fold-half">${inner}</div></div>`
    const rowH = (296 / cfg.perPage).toFixed(2), halfH = (148 / cfg.perPage).toFixed(2)
    return `<div class="strip-row" style="height:${rowH}mm"><div class="strip-half rev" style="height:${halfH}mm">${inner}</div><div class="strip-half" style="height:${halfH}mm">${inner}</div></div>`
  }
  if (cfg.mode !== 'seatcard' && cfg.mode !== 'strip') return ppl.map(mk).join('')
  if (cfg.mode === 'seatcard') {
    const pages = Math.ceil(ppl.length / 5)
    let out = ''
    for (let i = 0; i < pages; i++) {
      let inner = ''
      for (let j = 0; j < 5; j++) { const p = ppl[i * 5 + j]; if (p) inner += mk(p) }
      out += `<div class="sheet seat-sheet" style="width:297mm;height:209mm">${inner}</div>`
    }
    return out
  }
  const pages = Math.ceil(ppl.length / cfg.perPage)
  let out = ''
  for (let i = 0; i < pages; i++) {
    let inner = ''
    for (let j = 0; j < cfg.perPage; j++) {
      const p = ppl[i * cfg.perPage + j]
      if (p) inner += mk(p)
    }
    out += `<div class="sheet">${inner}</div>`
  }
  return out
}

/* 横向压缩：名字超宽时不换行，scaleX 压扁到框内 */
export function applySquash(root: HTMLElement | null) {
  if (!root) return
  const t200 = root.querySelector('.t200-card') as HTMLElement | null
  if (t200) squashNames(root, '.t200-name .sign-name', t200.offsetWidth - 15.1)
  const seatCol = root.querySelector('.seat-col') as HTMLElement | null
  if (seatCol) squashNames(root, '.seat-col .sign-name', seatCol.offsetWidth - 15.1)
  const frame = root.querySelector('.std-frame') as HTMLElement | null
  if (!frame) return
  squashNames(root, '.std-half .sign-name', frame.offsetWidth - 75.59)
}

function squashNames(root: HTMLElement, sel: string, avail: number) {
  root.querySelectorAll(sel).forEach(el => {
    const e = el as HTMLElement
    e.style.transform = ''
    e.style.transformOrigin = 'center center'
    const w = e.offsetWidth
    if (w > avail) e.style.transform = `scaleX(${(avail / w).toFixed(4)})`
  })
}
