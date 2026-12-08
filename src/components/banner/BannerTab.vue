<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { Download, Maximize2, Plus, X } from '@lucide/vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { clamp } from '@/utils/misc'
import { bnRenderStage, dateToISO, exportBannerPng, hexNorm } from '@/utils/banner'
import { useAppStore } from '@/store'
import { buildBannerSpecTool } from '@/tools/registry'
import type { FontKey } from '@/types'
import { requestBannerFullscreen } from './bn-full'

const store = useAppStore()
const previewEl = ref<HTMLElement>()
const tipVisible = ref(false)
const tipText = ref('')

const BANNER_FONTS: { value: FontKey; label: string }[] = [
  { value: 'zhongsong', label: '华文中宋' },
  { value: 'hei', label: '黑体' },
  { value: 'song', label: '宋体' },
  { value: 'kai', label: '楷体' },
  { value: 'xinwei', label: '华文新魏' },
  { value: 'stkai', label: '华文楷体' },
  { value: 'custom', label: '自定义字体…' },
]

const cur = computed(() => store.banners.list[Math.min(store.banners.sel, store.banners.list.length - 1)]!)
const ratioVal = computed(() => (store.banners.ratio === '4-3' ? '4-3' : '16-9'))
const r43 = computed(() => ratioVal.value === '4-3')

function renderPreview() {
  if (!previewEl.value || !previewEl.value.clientWidth) return
  bnRenderStage(previewEl.value, cur.value)
}
watch(() => [store.banners, store.banners.ratio], () => nextTick(renderPreview), { deep: true })
watch(() => store.activeTab, t => { if (t === 'banner') nextTick(() => requestAnimationFrame(renderPreview)) })

let ro: ResizeObserver | null = null
onMounted(() => {
  const b = cur.value
  const iso = dateToISO(b.date)
  if (iso && iso !== b.date) b.date = iso
  ro = new ResizeObserver(() => renderPreview())
  if (previewEl.value) ro.observe(previewEl.value)
  nextTick(renderPreview)
})
onUnmounted(() => ro?.disconnect())

function selectBanner(i: number) { store.banners.sel = i; store.save() }
function delBanner(i: number) {
  if (store.banners.list.length <= 1) { toast.warning('至少保留一个会标'); return }
  store.banners.list.splice(i, 1)
  if (store.banners.sel >= store.banners.list.length) store.banners.sel = store.banners.list.length - 1
  store.save()
}
function addBanner() {
  const b = JSON.parse(JSON.stringify(cur.value))
  b.id = 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
  store.banners.list.push(b)
  store.banners.sel = store.banners.list.length - 1
  store.save()
}

function commit() { store.save() }
function onFontChange(val: unknown) {
  if (!val) return
  cur.value.font = String(val) as FontKey
  commit()
}
function onRatioChange(val: string | number) {
  store.banners.ratio = String(val) === '4-3' ? '4-3' : '16-9'
  store.save()
}
function clampNum(key: 'titleSize' | 'dateSize' | 'spacing' | 'lineH' | 'scaleX', min: number, max: number, fb: number) {
  cur.value[key] = clamp(Number(cur.value[key]) || fb, min, max)
  store.save()
}
function setBg(hex: string) { cur.value.bg = hexNorm(hex, cur.value.bg); store.save() }
function setFg(hex: string) { cur.value.fg = hexNorm(hex, cur.value.fg); store.save() }

function exportPng() {
  try {
    const spec = buildBannerSpecTool.execute({ banner: cur.value, ratio: ratioVal.value })
    exportBannerPng(spec.data?.banner || cur.value, r43.value)
    toast.success('已导出高清 PNG 图片（2160p）')
  } catch {
    toast.error('导出失败，请重试')
  }
}

/* ---- 预览拖动微调纵向偏移 ---- */
let drag: { key: 'titleOff' | 'dateOff'; startY: number; start: number } | null = null
let lastTap = { t: 0, key: '' }

function updateTip() {
  const el = previewEl.value
  if (!el || !drag) return
  const t = el.querySelector(drag.key === 'titleOff' ? '.bn-title' : '.bn-date')
  if (!t) return
  const sr = el.getBoundingClientRect(), er = t.getBoundingClientRect()
  const top = Math.max(0, (er.top - sr.top) / sr.height * 100)
  const bot = Math.max(0, (sr.bottom - er.bottom) / sr.height * 100)
  tipText.value = `上 ${top.toFixed(0)}% ｜ 下 ${bot.toFixed(0)}%`
}
function onPreviewPointerdown(e: PointerEvent) {
  const el = previewEl.value!
  const t = (e.target as HTMLElement).closest('.bn-title,.bn-date') as HTMLElement | null
  if (!t) return
  e.preventDefault()
  const isTitle = t.classList.contains('bn-title')
  const key: 'titleOff' | 'dateOff' = isTitle ? 'titleOff' : 'dateOff'
  drag = { key, startY: e.clientY, start: cur.value[key] || 0 }
  try { el.setPointerCapture(e.pointerId) } catch { /* 忽略 */ }
  tipVisible.value = true
  updateTip()
}
function onPreviewPointermove(e: PointerEvent) {
  const el = previewEl.value
  if (!el || !drag) return
  const k = el.clientHeight / 1080
  const dyPt = (e.clientY - drag.startY) / (4 / 3 * k)
  cur.value[drag.key] = Math.round(drag.start + dyPt)
  renderPreview()
  updateTip()
}
function onPreviewPointerup(e: PointerEvent) {
  tipVisible.value = false
  if (!drag) return
  const moved = Math.abs(e.clientY - drag.startY)
  if (moved < 4) {
    const now = Date.now()
    if (lastTap.key === drag.key && now - lastTap.t < 400) {
      cur.value[drag.key] = 0
      drag = null
      lastTap = { t: 0, key: '' }
      store.save(); renderPreview()
      return
    }
    lastTap = { t: now, key: drag.key }
  }
  drag = null
  store.save()
}
function onPreviewPointercancel() { drag = null; tipVisible.value = false }
</script>

<template>
  <div class="bn-layout flex flex-col items-start gap-4 lg:flex-row">
    <div class="flex w-full flex-shrink-0 flex-col gap-3 lg:w-[340px]">
      <Card>
        <CardHeader class="flex flex-row items-center justify-between space-y-0 pb-3">
          <CardTitle class="text-base font-semibold">会标列表</CardTitle>
          <Button id="btn-bn-add" size="sm" @click="addBanner">
            <Plus class="size-3.5" />
            <span>新增会标</span>
          </Button>
        </CardHeader>
        <CardContent class="space-y-2">
          <div class="blist flex flex-col gap-1.5">
            <div
              v-for="(b, i) in store.banners.list"
              :key="b.id"
              class="flex cursor-pointer items-center gap-2 rounded-md border px-2.5 py-1.5 transition-colors"
              :class="i === store.banners.sel ? 'border-[var(--brand-border)] bg-[var(--brand-soft)]' : 'bg-background hover:bg-muted/40'"
              @click="selectBanner(i)"
            >
              <span class="bswatch h-3.5 w-[22px] flex-shrink-0 rounded border border-black/20" :style="{ background: b.bg }"></span>
              <span class="bname min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-nowrap text-[13px] font-medium">
                {{ i + 1 }}. {{ (b.title || '（未命名）').split('\n')[0] }}
              </span>
              <Button
                variant="ghost"
                size="sm"
                class="bdel size-6 p-0 text-muted-foreground hover:text-destructive"
                :aria-label="`删除会标 ${i + 1}`"
                @click.stop="delBanner(i)"
              >
                <X class="size-3.5" />
              </Button>
            </div>
          </div>
          <p class="text-xs text-muted-foreground">全屏投放时可用 ↑↓ / 滚轮 / PgUp PgDn 按列表顺序切换。</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader class="pb-3"><CardTitle class="text-base font-semibold">内容与视觉参数</CardTitle></CardHeader>
        <CardContent class="space-y-3 text-[13px]">
          <div>
            <Label for="bn-title" class="text-xs">会议名称（回车换行生效）</Label>
            <Textarea id="bn-title" :rows="3" v-model="cur.title" placeholder="中粮集团年度工作会议" class="mt-1" @input="commit" />
          </div>
          <div>
            <Label for="bn-date" class="text-xs">会议日期</Label>
            <Input
              id="bn-date"
              type="date"
              :model-value="dateToISO(cur.date)"
              class="mt-1 h-8 w-44 tabular-nums"
              @update:model-value="(v: string | number) => { const s = String(v); if (s) { cur.date = s; commit() } }"
            />
          </div>

          <div class="grid grid-cols-2 gap-2">
            <Label class="flex items-center justify-between gap-1 text-xs">名称字号
              <Input id="bn-size-title" type="number" min="8" max="300" v-model.number="cur.titleSize" class="h-8 w-[68px] tabular-nums"
                @change="clampNum('titleSize', 8, 300, 32)" /></Label>
            <Label class="flex items-center justify-between gap-1 text-xs">日期字号
              <Input id="bn-size-date" type="number" min="8" max="300" v-model.number="cur.dateSize" class="h-8 w-[68px] tabular-nums"
                @change="clampNum('dateSize', 8, 300, 24)" /></Label>
            <Label class="flex items-center justify-between gap-1 text-xs">字间距 (pt)
              <Input id="bn-spacing" type="number" min="-50" max="100" step="0.5" v-model.number="cur.spacing" class="h-8 w-[68px] tabular-nums"
                @change="clampNum('spacing', -50, 100, 0)" /></Label>
            <Label class="flex items-center justify-between gap-1 text-xs">行距 (倍)
              <Input id="bn-lineh" type="number" min="0.5" max="5" step="0.1" v-model.number="cur.lineH" class="h-8 w-[68px] tabular-nums"
                @change="clampNum('lineH', 0.5, 5, 1.5)" /></Label>
            <Label class="col-span-2 flex items-center justify-between gap-1 text-xs">横向缩放 (%)
              <Input id="bn-scalex" type="number" min="30" max="300" step="5" :model-value="cur.scaleX ?? 80" class="h-8 w-[84px] tabular-nums"
                @update:model-value="(v: string | number) => { cur.scaleX = Number(v); commit() }"
                @change="clampNum('scaleX', 30, 300, 80)" /></Label>
          </div>

          <div class="space-y-2">
            <div class="flex items-center gap-2">
              <Label for="bn-font" class="shrink-0 text-xs">名称字体</Label>
              <Select :model-value="cur.font" @update:model-value="onFontChange">
                <SelectTrigger id="bn-font" aria-label="选择会标字体" class="h-8 flex-1 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem v-for="f in BANNER_FONTS" :key="f.value" :value="f.value">{{ f.label }}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div v-show="cur.font === 'custom'" class="flex items-center gap-2">
              <Label for="bn-customfont" class="shrink-0 text-xs">字体名</Label>
              <Input id="bn-customfont" type="text" v-model="cur.customFont" placeholder="如：方正小标宋简体" class="h-8 flex-1 text-xs" @input="commit" />
            </div>
          </div>

          <div>
            <Label class="text-xs font-medium">背景色</Label>
            <div class="mt-1.5 flex items-center gap-2">
              <button id="sw-bg-1" type="button" class="sw" title="国旗红 #DE2910" style="background:#DE2910" aria-label="背景色 国旗红" @click="setBg('#DE2910')"></button>
              <button id="sw-bg-2" type="button" class="sw" title="政务红 #A52615" style="background:#A52615" aria-label="背景色 政务红" @click="setBg('#A52615')"></button>
              <button id="sw-bg-3" type="button" class="sw" title="中粮生态绿 #123B2B" style="background:#123B2B" aria-label="背景色 生态绿" @click="setBg('#123B2B')"></button>
              <input type="color" id="bn-bg-picker" title="拾色器" aria-label="背景色拾色器" class="h-7 w-8 cursor-pointer rounded border border-input bg-background p-0.5"
                :value="hexNorm(cur.bg, '#DE2910')" @input="setBg(($event.target as HTMLInputElement).value)">
              <Input id="bn-bg-hex" type="text" placeholder="#DE2910" class="h-8 w-24 font-mono text-xs" spellcheck="false"
                :model-value="cur.bg" @change="setBg(($event.target as HTMLInputElement).value)" />
            </div>
          </div>

          <div>
            <Label class="text-xs font-medium">文字颜色</Label>
            <div class="mt-1.5 flex items-center gap-2">
              <button id="sw-fg-1" type="button" class="sw" title="明黄 #FFFF00" style="background:#FFFF00" aria-label="文字颜色 明黄" @click="setFg('#FFFF00')"></button>
              <button id="sw-fg-2" type="button" class="sw" title="金黄 #FFD700" style="background:#FFD700" aria-label="文字颜色 金黄" @click="setFg('#FFD700')"></button>
              <button id="sw-fg-3" type="button" class="sw" title="纯白 #FFFFFF" style="background:#FFFFFF" aria-label="文字颜色 纯白" @click="setFg('#FFFFFF')"></button>
              <input type="color" id="bn-fg-picker" title="拾色器" aria-label="文字色拾色器" class="h-7 w-8 cursor-pointer rounded border border-input bg-background p-0.5"
                :value="hexNorm(cur.fg, '#FFFF00')" @input="setFg(($event.target as HTMLInputElement).value)">
              <Input id="bn-fg-hex" type="text" placeholder="#FFFF00" class="h-8 w-24 font-mono text-xs" spellcheck="false"
                :model-value="cur.fg" @change="setFg(($event.target as HTMLInputElement).value)" />
            </div>
          </div>

          <div>
            <Label class="text-xs font-medium">文字阴影</Label>
            <div class="mt-1.5 grid grid-cols-2 gap-2">
              <div class="col-span-2 flex items-center gap-2">
                <input type="color" id="bn-sh-color" title="阴影颜色" aria-label="阴影颜色" class="h-7 w-8 cursor-pointer rounded border border-input bg-background p-0.5"
                  :value="hexNorm(cur.shadow.color, '#000000')"
                  @input="cur.shadow.color = hexNorm(($event.target as HTMLInputElement).value, '#000000'); commit()">
                <span class="text-xs text-muted-foreground">颜色 · 透明 / 角度 / 距离 / 模糊</span>
              </div>
              <Label class="flex items-center justify-between gap-1 text-xs">透明 (%)
                <Input id="bn-sh-opacity" type="number" min="0" max="100" v-model.number="cur.shadow.opacity" class="h-7 w-16 tabular-nums"
                  @change="cur.shadow.opacity = clamp(cur.shadow.opacity || 0, 0, 100); commit()" /></Label>
              <Label class="flex items-center justify-between gap-1 text-xs">角度 (°)
                <Input id="bn-sh-angle" type="number" min="0" max="360" v-model.number="cur.shadow.angle" class="h-7 w-16 tabular-nums"
                  @change="cur.shadow.angle = clamp(cur.shadow.angle || 0, 0, 360); commit()" /></Label>
              <Label class="flex items-center justify-between gap-1 text-xs">距离 (pt)
                <Input id="bn-sh-dist" type="number" min="0" max="100" step="0.5" v-model.number="cur.shadow.dist" class="h-7 w-16 tabular-nums"
                  @change="cur.shadow.dist = clamp(cur.shadow.dist || 0, 0, 100); commit()" /></Label>
              <Label class="flex items-center justify-between gap-1 text-xs">模糊 (pt)
                <Input id="bn-sh-blur" type="number" min="0" max="200" step="0.5" v-model.number="cur.shadow.blur" class="h-7 w-16 tabular-nums"
                  @change="cur.shadow.blur = clamp(cur.shadow.blur || 0, 0, 200); commit()" /></Label>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>

    <div class="bn-main w-full min-w-0 flex-1">
      <Card>
        <CardHeader class="flex flex-wrap items-center justify-between gap-2 space-y-0 pb-3">
          <CardTitle class="text-base font-semibold">大屏预览（{{ r43 ? '4:3' : '16:9' }}）</CardTitle>
          <div class="flex flex-wrap items-center gap-2">
            <Tabs :model-value="ratioVal" @update:model-value="onRatioChange">
              <TabsList class="h-8">
                <TabsTrigger id="bn-r169" value="16-9" class="h-6 px-2.5 text-xs">16:9</TabsTrigger>
                <TabsTrigger id="bn-r43" value="4-3" class="h-6 px-2.5 text-xs">4:3</TabsTrigger>
              </TabsList>
            </Tabs>
            <Button id="btn-bn-export" variant="outline" size="sm" @click="exportPng">
              <Download class="size-3.5" />
              <span>导出 PNG</span>
            </Button>
            <Button id="btn-bn-full" size="sm" @click="requestBannerFullscreen()">
              <Maximize2 class="size-3.5" />
              <span>全屏投放</span>
            </Button>
          </div>
        </CardHeader>
        <CardContent class="space-y-2.5">
          <div class="relative mx-auto">
            <div
              id="bn-preview"
              ref="previewEl"
              class="bn-stage mx-auto max-h-[72vh] cursor-default border"
              :style="{ aspectRatio: r43 ? '4 / 3' : '16 / 9', maxWidth: r43 ? 'calc(72vh * 4 / 3)' : 'calc(72vh * 16 / 9)' }"
              @pointerdown="onPreviewPointerdown"
              @pointermove="onPreviewPointermove"
              @pointerup="onPreviewPointerup"
              @pointercancel="onPreviewPointercancel"
            ></div>
            <div class="bn-drag-tip" :style="{ display: tipVisible ? 'block' : 'none' }">{{ tipText }}</div>
          </div>
          <p class="text-xs text-muted-foreground">
            预览画面支持直接上下拖动标题与日期微调位置（双击复位）；字号单位与 PPT 字号（pt）一致。
          </p>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
