<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, provide, ref, watch } from 'vue'
import {
  ArrowDownWideNarrow,
  Download,
  Eraser,
  Maximize2,
  Plus,
  Printer,
  Redo2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from '@lucide/vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { V } from '@/constants'
import { useAppStore } from '@/store'
import { getCanvasThemeColors } from '@/theme'
import { autoAssignSeatsTool } from '@/tools/registry'
import { confirmDialog } from '@/composables/useConfirm'
import { hitSeat, seatPerson, tableGeom, venueOrder } from '@/utils/venue'
import type { SeatBox, TableGeom } from '@/utils/venue'
import type { VTable } from '@/types'
import { setPageStyle } from '@/utils/page-style'
import CollapsibleCard from './CollapsibleCard.vue'
import VenueLibCard from './VenueLibCard.vue'
import TablePropCard from './TablePropCard.vue'
import TableFormCard from './TableFormCard.vue'
import SeatPeopleCard from './SeatPeopleCard.vue'

const store = useAppStore()
const canvasRef = ref<HTMLCanvasElement>()
const zoomLabel = computed(() => Math.round(store.venue.zoom * 100) + '%')
const assignedCount = computed(() => Object.keys(store.venue.assign).length)

/* ================= 渲染（跟随全局主题色变量） ================= */
let ctx: CanvasRenderingContext2D | null = null
let dragGhost: { x: number; y: number } | null = null

function fitCanvasDPR() {
  const canvas = canvasRef.value
  if (!canvas) return
  const r = canvas.parentElement!.getBoundingClientRect(), dpr = window.devicePixelRatio || 1
  canvas.width = Math.round(r.width * dpr)
  canvas.height = Math.round(r.height * dpr)
  canvas.style.width = r.width + 'px'
  canvas.style.height = r.height + 'px'
}
function screenToWorld(sx: number, sy: number) {
  const v = store.venue
  return { x: (sx - v.view.x) / (v.zoom * V.PXM), y: (sy - v.view.y) / (v.zoom * V.PXM) }
}
function canvasPos(e: { clientX: number; clientY: number }) {
  const r = canvasRef.value!.getBoundingClientRect()
  return { sx: e.clientX - r.left, sy: e.clientY - r.top }
}

function drawSeatBox(c: CanvasRenderingContext2D, s: SeatBox, no: number | undefined, theme: ReturnType<typeof getCanvasThemeColors>) {
  const v = store.venue
  const p = seatPerson(v.assign, store.people, s.key)
  const dis = v.disabled.includes(s.key)
  c.fillStyle = p ? theme.seatFill : dis ? '#e6e6e6' : '#fff'
  c.fillRect(s.x - s.w / 2, s.y - s.h / 2, s.w, s.h)
  if (dis) {
    c.save(); c.beginPath(); c.rect(s.x - s.w / 2, s.y - s.h / 2, s.w, s.h); c.clip()
    c.strokeStyle = '#c8c8c8'; c.lineWidth = .25
    c.beginPath()
    for (let x = -s.w / 2; x < s.w / 2 + s.h; x += 2.6) { c.moveTo(s.x + x, s.y + s.h / 2); c.lineTo(s.x + x - s.h, s.y - s.h / 2) }
    c.stroke(); c.restore()
    c.font = '4px sans-serif'; c.fillStyle = '#aaa'; c.textAlign = 'center'; c.textBaseline = 'middle'
    c.fillText('×', s.x, s.y)
  }
  c.strokeStyle = dis ? '#bbb' : (v.selSeat === s.key ? theme.accent : '#333')
  c.lineWidth = v.selSeat === s.key && !dis ? .55 : .25
  c.strokeRect(s.x - s.w / 2, s.y - s.h / 2, s.w, s.h)
  if (p) {
    let fs = s.h * .62
    const name = p.name.length === 2 ? p.name[0] + ' ' + p.name[1] : p.name
    c.font = `${fs}px "SimHei","Heiti SC","PingFang SC",sans-serif`
    while (c.measureText(name).width > s.w - 3 && fs > 4) { fs -= .5; c.font = `${fs}px "SimHei","Heiti SC","PingFang SC",sans-serif` }
    c.fillStyle = '#111'; c.textAlign = 'center'; c.textBaseline = 'middle'
    if (v.flipNames) { c.save(); c.translate(s.x, s.y + .3); c.rotate(Math.PI); c.fillText(name, 0, 0); c.restore() }
    else c.fillText(name, s.x, s.y + .3)
  }
  if (store.venue.showNo && no && !dis) {
    c.font = '3.6px sans-serif'; c.fillStyle = theme.accent; c.textAlign = 'center'; c.textBaseline = 'bottom'
    c.fillText(String(no), s.x, s.y - s.h / 2 - .6)
  }
}
function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath(); c.moveTo(x + r, y)
  c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r)
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath()
}
function noMapForTable(): Record<string, number> {
  const m: Record<string, number> = {}
  venueOrder(store.venue).forEach(o => (m[o.key] = o.no))
  return m
}
function drawTable(c: CanvasRenderingContext2D, t: VTable, nos?: Record<string, number>, themeOverride?: ReturnType<typeof getCanvasThemeColors>) {
  const theme = themeOverride ?? getCanvasThemeColors()
  const g: TableGeom = tableGeom(t), sel = store.venue.sel === t.id
  const noMap = nos ?? noMapForTable()
  c.save(); c.translate(t.x, t.y); c.rotate(t.rot * Math.PI / 180)
  c.fillStyle = theme.deskFill; c.strokeStyle = sel ? theme.accent : '#444'; c.lineWidth = sel ? .65 : .35
  if (t.kind === 'round') { c.beginPath(); c.arc(0, 0, g.desk.r!, 0, 7); c.fill(); c.stroke() }
  else { roundRect(c, -g.desk.w! / 2, -g.desk.h! / 2, g.desk.w!, g.desk.h!, 3); c.fill(); c.stroke() }
  c.font = '8px "SimHei","Heiti SC",sans-serif'; c.fillStyle = theme.deskText; c.textAlign = 'center'; c.textBaseline = 'middle'
  c.fillText(String(t.no), 0, 0)
  g.seats.filter(s => s.side !== 'a' && s.side !== 'p').forEach(s => drawSeatBox(c, s, noMap[s.key], theme))
  g.seats.filter(s => s.side === 'a' || s.side === 'p').forEach(s => drawSeatBox(c, s, noMap[s.key], theme))
  c.restore()
}
function renderSeat() {
  const canvas = canvasRef.value
  if (!canvas) return
  if (!ctx) ctx = canvas.getContext('2d')
  if (!ctx) return
  const c2 = ctx
  const v = store.venue, dpr = window.devicePixelRatio || 1
  const theme = getCanvasThemeColors()
  fitCanvasDPR()
  if (!canvas.width || !canvas.height) return
  c2.setTransform(1, 0, 0, 1, 0, 0)
  c2.fillStyle = theme.bg; c2.fillRect(0, 0, canvas.width, canvas.height)
  c2.setTransform(dpr * v.zoom * V.PXM, 0, 0, dpr * v.zoom * V.PXM, dpr * v.view.x, dpr * v.view.y)
  c2.strokeStyle = 'rgba(0,0,0,.05)'; c2.lineWidth = .15
  const gw = canvas.width / (dpr * v.zoom * V.PXM)
  for (let x = 0; x < gw; x += 20) { c2.beginPath(); c2.moveTo(x, 0); c2.lineTo(x, canvas.height / (dpr * v.zoom * V.PXM)); c2.stroke() }
  for (let y = 0; y < canvas.height / (dpr * v.zoom * V.PXM); y += 20) { c2.beginPath(); c2.moveTo(0, y); c2.lineTo(gw, y); c2.stroke() }
  const nos = noMapForTable()
  ;[...v.tables].sort((a, b) => a.no - b.no).forEach(t => drawTable(c2, t, nos, theme))
  if (dragGhost) {
    c2.setTransform(dpr * v.zoom * V.PXM, 0, 0, dpr * v.zoom * V.PXM, dpr * v.view.x, dpr * v.view.y)
    c2.fillStyle = theme.accentSoft; c2.strokeStyle = theme.accent; c2.lineWidth = .4
    c2.fillRect(dragGhost.x - 18, dragGhost.y - 7.5, 36, 15); c2.strokeRect(dragGhost.x - 18, dragGhost.y - 7.5, 36, 15)
  }
}

watch(() => [store.venue, store.people, store.themeKey], () => requestAnimationFrame(renderSeat), { deep: true })
watch(() => store.activeTab, t => { if (t === 'seat') nextTick(() => requestAnimationFrame(renderSeat)) })

function zoomFit() {
  const v = store.venue
  const canvas = canvasRef.value
  if (!canvas) return
  if (!v.tables.length) { v.zoom = 1; v.view = { x: 40, y: 30 }; renderSeat(); return }
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9
  for (const t of v.tables) {
    const g = tableGeom(t), dw = g.desk.w || 2 * (g.desk.r || 0), dh = g.desk.h || 2 * (g.desk.r || 0)
    const a = Math.abs(Math.cos(t.rot * Math.PI / 180)), b = Math.abs(Math.sin(t.rot * Math.PI / 180))
    const ex = (a * dw + b * dh) / 2 + 45, ey = (b * dw + a * dh) / 2 + 45
    x0 = Math.min(x0, t.x - ex); y0 = Math.min(y0, t.y - ey); x1 = Math.max(x1, t.x + ex); y1 = Math.max(y1, t.y + ey)
  }
  const r = canvas.getBoundingClientRect()
  v.zoom = Math.min(4, Math.max(.01, Math.min(r.width / ((x1 - x0) * V.PXM), r.height / ((y1 - y0) * V.PXM)) * .95))
  v.view.x = (r.width - (x0 + x1) * v.zoom * V.PXM) / 2
  v.view.y = (r.height - (y0 + y1) * v.zoom * V.PXM) / 2
  renderSeat()
}

/* ================= 画布交互 ================= */
type CanvasDrag =
  | { mode: 'pan'; sx: number; sy: number; vx: number; vy: number }
  | { mode: 'table'; id: string; ox: number; oy: number }
  | { mode: 'person'; fromKey: string }
let canvasDrag: CanvasDrag | null = null

function onCanvasMousedown(e: MouseEvent) { if (e.button === 1) e.preventDefault() }

function onCanvasPointerdown(e: PointerEvent) {
  const canvas = canvasRef.value
  if (!canvas || e.button === 2) return
  try { canvas.setPointerCapture(e.pointerId) } catch { /* 忽略 */ }
  const { sx, sy } = canvasPos(e), w = screenToWorld(sx, sy)
  if (e.button !== 1) {
    const hs = hitSeat(store.venue.tables, w.x, w.y)
    if (hs && store.venue.assign[hs.s.key]) { canvasDrag = { mode: 'person', fromKey: hs.s.key }; store.venue.selSeat = hs.s.key; renderSeat(); return }
    const ht = hitTableLocal(w.x, w.y)
    if (ht) { canvasDrag = { mode: 'table', id: ht.id, ox: w.x - ht.x, oy: w.y - ht.y }; if (store.venue.sel !== ht.id) store.venue.sel = ht.id; renderSeat(); return }
    store.venue.sel = null
  }
  canvasDrag = { mode: 'pan', sx, sy, vx: store.venue.view.x, vy: store.venue.view.y }
  canvas.style.cursor = 'grabbing'; renderSeat()
}
function hitTableLocal(wx: number, wy: number): VTable | null {
  for (const t of [...store.venue.tables].sort((a, b) => b.no - a.no)) {
    const a = -t.rot * Math.PI / 180, dx = wx - t.x, dy = wy - t.y
    const lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a)
    const g = tableGeom(t)
    if (t.kind === 'round') { if (lx * lx + ly * ly <= (g.desk.r! + 4) ** 2) return t }
    else if (Math.abs(lx) <= g.desk.w! / 2 + 3 && Math.abs(ly) <= g.desk.h! / 2 + 3) return t
  }
  return null
}
function onContextmenu(e: MouseEvent) {
  e.preventDefault()
  const { sx, sy } = canvasPos(e), w = screenToWorld(sx, sy), hs = hitSeat(store.venue.tables, w.x, w.y)
  if (!hs) return
  const D = store.venue.disabled, i = D.indexOf(hs.s.key)
  if (i >= 0) D.splice(i, 1)
  else { D.push(hs.s.key); delete store.venue.assign[hs.s.key]; if (store.venue.selSeat === hs.s.key) store.venue.selSeat = null }
  store.save(); renderSeat()
}
function onCanvasPointermove(e: PointerEvent) {
  if (!canvasDrag) return
  const { sx, sy } = canvasPos(e), w = screenToWorld(sx, sy)
  if (canvasDrag.mode === 'pan') {
    store.venue.view.x = canvasDrag.vx + (sx - canvasDrag.sx)
    store.venue.view.y = canvasDrag.vy + (sy - canvasDrag.sy)
    renderSeat()
  } else if (canvasDrag.mode === 'table') {
    const dg = canvasDrag
    const t = store.venue.tables.find(x => x.id === dg.id)
    if (t) { t.x = Math.round(w.x - dg.ox); t.y = Math.round(w.y - dg.oy); renderSeat() }
  } else if (canvasDrag.mode === 'person') {
    dragGhost = w
    let hs = hitSeat(store.venue.tables, w.x, w.y)
    if (hs && store.venue.disabled.includes(hs.s.key)) hs = null
    store.venue.selSeat = hs ? hs.s.key : null
    renderSeat()
  }
}
function onCanvasPointerup(e: PointerEvent) {
  if (!canvasDrag) return
  const { sx, sy } = canvasPos(e), w = screenToWorld(sx, sy)
  if (canvasDrag.mode === 'person') {
    let hs = hitSeat(store.venue.tables, w.x, w.y)
    if (hs && store.venue.disabled.includes(hs.s.key)) hs = null
    const A = store.venue.assign
    if (hs && hs.s.key !== canvasDrag.fromKey) {
      const pf = A[canvasDrag.fromKey], pt = A[hs.s.key]
      if (pt) A[canvasDrag.fromKey] = pt; else delete A[canvasDrag.fromKey]
      if (pf) A[hs.s.key] = pf
    } else if (!hs) { delete store.venue.assign[canvasDrag.fromKey] }
    dragGhost = null; store.save(); renderSeat()
  } else if (canvasDrag.mode === 'pan') { canvasRef.value!.style.cursor = 'grab'; store.save() }
  else store.save()
  canvasDrag = null
}
function onCanvasDblclick(e: MouseEvent) {
  const { sx, sy } = canvasPos(e), w = screenToWorld(sx, sy), hs = hitSeat(store.venue.tables, w.x, w.y)
  if (hs) { delete store.venue.assign[hs.s.key]; store.save(); renderSeat() }
}
function onWheel(e: WheelEvent) {
  e.preventDefault()
  const v = store.venue, { sx, sy } = canvasPos(e)
  v.zoom = Math.min(4, Math.max(.01, v.zoom * Math.exp(-e.deltaY * .0012)))
  const w = screenToWorld(sx, sy)
  v.view.x = sx - w.x * v.zoom * V.PXM
  v.view.y = sy - w.y * v.zoom * V.PXM
  renderSeat()
}

function onKeydown(e: KeyboardEvent) {
  if (store.activeTab !== 'seat') return
  const tag = (e.target as HTMLElement)?.tagName
  if ((e.key === 'Delete' || e.key === 'Backspace') && store.venue.sel && tag !== 'INPUT' && tag !== 'TEXTAREA')
    delTable(store.venue.sel)
}
function onResize() { if (store.activeTab === 'seat') renderSeat() }

onMounted(() => {
  const canvas = canvasRef.value!
  ctx = canvas.getContext('2d')
  canvas.addEventListener('mousedown', onCanvasMousedown)
  canvas.addEventListener('pointerdown', onCanvasPointerdown)
  canvas.addEventListener('pointermove', onCanvasPointermove)
  canvas.addEventListener('pointerup', onCanvasPointerup)
  canvas.addEventListener('dblclick', onCanvasDblclick)
  canvas.addEventListener('contextmenu', onContextmenu)
  canvas.addEventListener('wheel', onWheel, { passive: false })
  document.addEventListener('keydown', onKeydown)
  window.addEventListener('resize', onResize)
  canvas.style.cursor = 'grab'
  requestAnimationFrame(renderSeat)
})
onUnmounted(() => {
  const canvas = canvasRef.value
  if (canvas) {
    canvas.removeEventListener('mousedown', onCanvasMousedown)
    canvas.removeEventListener('pointerdown', onCanvasPointerdown)
    canvas.removeEventListener('pointermove', onCanvasPointermove)
    canvas.removeEventListener('pointerup', onCanvasPointerup)
    canvas.removeEventListener('dblclick', onCanvasDblclick)
    canvas.removeEventListener('contextmenu', onContextmenu)
    canvas.removeEventListener('wheel', onWheel)
  }
  document.removeEventListener('keydown', onKeydown)
  window.removeEventListener('resize', onResize)
})

/* ================= 桌子 CRUD ================= */
let nextTid = 1
function addTable(kind: 'long' | 'round' | 'podium') {
  const no = store.venue.tables.reduce((m, t) => Math.max(m, t.no), 0) + 1
  const t: VTable = {
    id: 't' + (nextTid++) + '_' + Date.now().toString(36), no, kind, x: 80, y: 70, rot: 0, flip: false,
    seatsA: kind === 'round' ? 10 : kind === 'podium' ? 7 : 6, seatsB: kind === 'long' ? 6 : 0,
  }
  const half = (tb: VTable) => {
    const g = tableGeom(tb), w = g.desk.w || 2 * (g.desk.r || 0), h = g.desk.h || 2 * (g.desk.r || 0)
    return [w / 2 + 50, h / 2 + 50] as const
  }
  const [hw, hh] = half(t)
  let ok = !store.venue.tables.length
  for (let row = 0; row < 60 && !ok; row++) for (let col = 0; col < 4 && !ok; col++) {
    const x = 80 + col * (2 * hw + 60), y = 70 + row * (2 * hh + 60)
    if (!store.venue.tables.some(o => { const [ow, oh] = half(o); return Math.abs(o.x - x) < hw + ow && Math.abs(o.y - y) < hh + oh })) {
      t.x = Math.round(x); t.y = Math.round(y); ok = true
    }
  }
  store.venue.tables.push(t)
  store.venue.sel = t.id
  store.save()
  renderSeat()
  requestAnimationFrame(() => {
    const r = canvasRef.value?.getBoundingClientRect()
    if (!r) return
    store.venue.view.x = Math.round(r.width / 2 - t.x * store.venue.zoom * V.PXM)
    store.venue.view.y = Math.round(r.height / 2 - t.y * store.venue.zoom * V.PXM)
    renderSeat()
  })
}
function normalizeNos() {
  const ts = [...store.venue.tables].sort((a, b) => (a.no - b.no) || ((a.id < b.id) ? -1 : 1))
  ts.forEach((t, i) => (t.no = i + 1))
}
function delTable(id: string) {
  const i = store.venue.tables.findIndex(t => t.id === id)
  if (i < 0) return
  store.venue.tables.splice(i, 1)
  for (const k in store.venue.assign) if (k.startsWith(id + ':')) delete store.venue.assign[k]
  store.venue.disabled = store.venue.disabled.filter(k => !k.startsWith(id + ':'))
  if (store.venue.sel === id) store.venue.sel = null
  normalizeNos(); store.save(); renderSeat()
}
function moveNo(id: string, dir: number) {
  const ts = [...store.venue.tables].sort((a, b) => a.no - b.no)
  const i = ts.findIndex(t => t.id === id), j = i + dir
  if (i < 0 || j < 0 || j >= ts.length) return
  const tmp = ts[i]!.no
  ts[i]!.no = ts[j]!.no
  ts[j]!.no = tmp
  normalizeNos(); store.save(); renderSeat()
}

/* ================= 一键排座（通过工具层执行） ================= */
function autoSeat() {
  const res = autoAssignSeatsTool.execute({ people: store.people, venue: store.venue })
  if (!res.ok || !res.data) {
    toast.warning(res.error || '无法排座')
    return
  }
  store.venue.assign = res.data.assign
  store.save()
  renderSeat()
  toast.success(res.summary)
}
function clearSeat() { store.venue.assign = {}; store.save(); renderSeat() }
async function clearTables() {
  if (!store.venue.tables.length) return
  const ok = await confirmDialog('清除全部桌子', '确定清除全部桌子？排座与禁用状态将一并清除（名单保留）。', { danger: true })
  if (!ok) return
  store.venue.tables = []; store.venue.assign = {}; store.venue.disabled = []
  store.venue.sel = null; store.venue.selSeat = null
  store.save(); renderSeat()
}

/* ================= 打印 / 导出 PNG ================= */
function renderHiRes(ppmm: number, mode: 'print' | 'png'): HTMLCanvasElement & { _wmm?: number; _hmm?: number } {
  const c = document.createElement('canvas') as HTMLCanvasElement & { _wmm?: number; _hmm?: number }
  if (!store.venue.tables.length) {
    c.width = 297 * ppmm; c.height = 210 * ppmm; c._wmm = 297; c._hmm = 210
    const g = c.getContext('2d')!
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height)
    g.fillStyle = '#999'; g.font = 20 * ppmm + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'
    g.fillText('（空会场）', c.width / 2, c.height / 2)
    return c
  }
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9
  for (const t of store.venue.tables) {
    const gm = tableGeom(t), dw = gm.desk.w || 2 * (gm.desk.r || 0), dh = gm.desk.h || 2 * (gm.desk.r || 0)
    const m = Math.hypot(dw, dh) / 2 + 45
    x0 = Math.min(x0, t.x - m); y0 = Math.min(y0, t.y - m); x1 = Math.max(x1, t.x + m); y1 = Math.max(y1, t.y + m)
  }
  const w = x1 - x0, h = y1 - y0, z = store.venue.zoom || 1
  const sFit = Math.min((297 - 8 - 8) / w, (210 - 8 - 8) / h)
  const s = mode === 'png' ? z : Math.max(z, sFit)
  const wmm = w * s + 8, hmm = h * s + 8
  if (mode === 'png') ppmm = Math.max(3, Math.min(ppmm, 9000 / Math.max(wmm, hmm)))
  c.width = Math.round(wmm * ppmm); c.height = Math.round(hmm * ppmm); c._wmm = wmm; c._hmm = hmm
  const g = c.getContext('2d')!
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height)
  const ox = (4 - x0 * s) * ppmm, oy = (4 - y0 * s) * ppmm, k = s * ppmm
  const nos = noMapForTable()
  const theme = getCanvasThemeColors()
  for (const t of [...store.venue.tables].sort((a, b) => a.no - b.no)) {
    g.translate(ox, oy); g.scale(k, k); drawTable(g, t, nos, theme); g.setTransform(1, 0, 0, 1, 0, 0)
  }
  return c
}
function printSeat() {
  setPageStyle('@page{size:A4 landscape;margin:8mm}')
  const pa = document.getElementById('print-area')!
  pa.innerHTML = ''
  const c = renderHiRes(8, 'print')
  const sc = Math.min(1, 281 / (c._wmm || 1), 194 / (c._hmm || 1))
  c.style.cssText = `width:${((c._wmm || 0) * sc).toFixed(1)}mm;max-width:100%;display:block;margin:0 auto`
  pa.appendChild(c)
  document.body.classList.remove('print-sign', 'print-checkin')
  document.body.classList.add('print-seat')
  window.print()
}
function exportPNG() {
  renderHiRes(10, 'png').toBlob(b => {
    if (!b) return
    const a = document.createElement('a')
    a.href = URL.createObjectURL(b); a.download = '会场座位示意图.png'; a.click()
  })
}

provide('seatApi', {
  renderSeat, zoomFit, delTable, moveNo,
  worldFromClient(clientX: number, clientY: number) {
    const r = canvasRef.value!.getBoundingClientRect()
    return screenToWorld(clientX - r.left, clientY - r.top)
  },
  inCanvas(clientX: number, clientY: number) {
    const r = canvasRef.value?.getBoundingClientRect()
    if (!r) return false
    return clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom
  },
  hitSeatWorld(wx: number, wy: number) { return hitSeat(store.venue.tables, wx, wy) },
  setSelSeat(key: string | null) { store.venue.selSeat = key },
  setDragGhost(w: { x: number; y: number } | null) { dragGhost = w },
})
</script>

<template>
  <div class="seat-layout flex items-start gap-4">
    <div class="flex min-w-0 flex-1 flex-col gap-3">
      <Card>
        <CardHeader class="flex flex-row items-center justify-between space-y-0 pb-3">
          <div>
            <CardTitle class="text-base font-semibold">会场布局与礼宾排座</CardTitle>
            <p class="mt-0.5 text-xs text-muted-foreground tabular-nums">
              桌子 {{ store.venue.tables.length }} 张 · 已入座 {{ assignedCount }} / {{ store.people.length }} 人
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <Button id="btn-auto-seat" size="sm" @click="autoSeat">
              <ArrowDownWideNarrow class="size-3.5" />
              <span>按名单顺序一键排座</span>
            </Button>
            <Button id="btn-clear-seat" variant="outline" size="sm" @click="clearSeat">
              <Eraser class="size-3.5" />
              <span>清空座位</span>
            </Button>
            <Button id="btn-print-seat" variant="outline" size="sm" @click="printSeat">
              <Printer class="size-3.5" />
              <span>打印示意图</span>
            </Button>
            <Button id="btn-export-png" variant="outline" size="sm" @click="exportPNG">
              <Download class="size-3.5" />
              <span>导出 PNG</span>
            </Button>
          </div>
        </CardHeader>
        <CardContent class="space-y-3">
          <div class="flex flex-wrap items-center gap-x-3 gap-y-2 text-[13px]">
            <div class="flex items-center gap-1.5">
              <Button id="btn-add-podium" variant="outline" size="sm" @click="addTable('podium')">
                <Plus class="size-3.5" />
                <span>主席台</span>
              </Button>
              <Button id="btn-add-long" variant="outline" size="sm" @click="addTable('long')">
                <Plus class="size-3.5" />
                <span>长条桌</span>
              </Button>
              <Button id="btn-add-round" variant="outline" size="sm" @click="addTable('round')">
                <Plus class="size-3.5" />
                <span>圆桌</span>
              </Button>
            </div>

            <div class="flex items-center gap-1 border-l pl-3">
              <Button id="btn-zoom-out" variant="outline" size="sm" class="size-8 p-0" aria-label="缩小画布"
                @click="store.venue.zoom = Math.max(.01, store.venue.zoom / 1.25); renderSeat(); store.save()">
                <ZoomOut class="size-3.5" />
              </Button>
              <span class="min-w-[48px] text-center text-xs font-medium tabular-nums">{{ zoomLabel }}</span>
              <Button id="btn-zoom-in" variant="outline" size="sm" class="size-8 p-0" aria-label="放大画布"
                @click="store.venue.zoom = Math.min(4, store.venue.zoom * 1.25); renderSeat(); store.save()">
                <ZoomIn class="size-3.5" />
              </Button>
              <Button id="btn-zoom-fit" variant="outline" size="sm" @click="zoomFit(); store.save()">
                <Maximize2 class="size-3.5" />
                <span>适应画布</span>
              </Button>
            </div>

            <div class="flex items-center gap-4 border-l pl-3">
              <div class="flex items-center gap-2">
                <Switch
                  id="seat-show-no"
                  :model-value="store.venue.showNo"
                  @update:model-value="v => { store.venue.showNo = v; store.save(); renderSeat() }"
                />
                <Label for="seat-show-no" class="cursor-pointer text-xs font-normal">礼宾序号</Label>
              </div>
              <div class="flex items-center gap-2">
                <Switch
                  id="seat-flip-names"
                  :model-value="!!store.venue.flipNames"
                  @update:model-value="v => { store.venue.flipNames = v; store.save(); renderSeat() }"
                />
                <Label for="seat-flip-names" class="cursor-pointer text-xs font-normal">翻转姓名</Label>
              </div>
            </div>
          </div>

          <p class="text-xs leading-relaxed text-muted-foreground">
            拖拽桌子调整布局，滚轮缩放，拖空白平移；点击或拖拽右侧名单入座，互拖座位可调换，双击清空座位，右键禁用/恢复座位。
          </p>
        </CardContent>
      </Card>

      <div
        class="seat-canvas-wrap relative overflow-hidden rounded-lg border"
        data-testid="seat-canvas-wrap"
        :data-tables="store.venue.tables.length"
        :data-assigned="assignedCount"
        style="height:640px;max-height:calc(100vh - 230px);background:var(--canvas-bg)"
      >
        <canvas id="seat-canvas" ref="canvasRef" class="block h-full w-full touch-none"></canvas>
        <div class="canvas-ops absolute right-3 top-3 flex gap-1.5">
          <Button
            id="btn-undo"
            variant="outline"
            size="sm"
            class="size-8 bg-background/95 p-0 shadow-xs"
            title="撤销（Ctrl/Cmd+Z）"
            aria-label="撤销"
            :disabled="!store.canUndo"
            @click="store.undo()"
          >
            <Undo2 class="size-4" />
          </Button>
          <Button
            id="btn-redo"
            variant="outline"
            size="sm"
            class="size-8 bg-background/95 p-0 shadow-xs"
            title="重做（Ctrl/Cmd+Shift+Z）"
            aria-label="重做"
            :disabled="!store.canRedo"
            @click="store.redo()"
          >
            <Redo2 class="size-4" />
          </Button>
        </div>
      </div>
    </div>

    <aside class="seat-side sticky top-4 flex w-[290px] flex-shrink-0 flex-col gap-3"
      style="max-height:calc(100vh - 32px);overflow-y:auto">
      <CollapsibleCard col="venue" title="会议室模板库">
        <VenueLibCard />
      </CollapsibleCard>
      <CollapsibleCard col="tableprop" title="桌子属性">
        <TablePropCard />
      </CollapsibleCard>
      <CollapsibleCard col="tables" title="桌子管理（礼宾编号）">
        <template #title-right>
          <Button variant="ghost" size="sm" class="h-6 px-2 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive" @click.stop="clearTables">
            全清
          </Button>
        </template>
        <TableFormCard />
      </CollapsibleCard>
      <CollapsibleCard col="people" title="参会名单（点击/拖拽入座）">
        <SeatPeopleCard />
      </CollapsibleCard>
    </aside>
  </div>
</template>
