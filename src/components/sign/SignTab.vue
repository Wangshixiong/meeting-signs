<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { Printer } from '@lucide/vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { useAppStore } from '@/store'
import { generateTableSignsTool } from '@/tools/registry'
import type { FontKey, SignMode, SignSubtitleSource } from '@/types'
import { applySquash, buildSignHTML } from '@/utils/sign'
import { clamp } from '@/utils/misc'
import { setPageStyle } from '@/utils/page-style'

const store = useAppStore()
const previewRef = ref<HTMLElement>()

const SIGN_MODES: { value: SignMode; label: string }[] = [
  { value: 'standard', label: '标准模版（190×178mm 方框，A4 居中）' },
  { value: 'paper190', label: '190×178mm 台签纸（1 人/页，纸张即台签）' },
  { value: 'qinchuan', label: '195×175mm 台签纸（1 人/页，定制尺寸）' },
  { value: 'lianmengcun', label: '200×180mm 方框台签（A4 裁切对折）' },
  { value: 'table200x120', label: '200×120mm 桌签（120mm 宽×200mm 高）' },
  { value: 'seatcard', label: '座位签（A4 横向，1 行 5 列竖排）' },
  { value: 'fold', label: '对折大台签（A4 纵向中线对折）' },
  { value: 'strip', label: '紧凑小台签（裁切条，对折立放）' },
]

const SIGN_FONTS: { value: FontKey; label: string }[] = [
  { value: 'xinwei', label: '华文新魏' },
  { value: 'fzqiu', label: '曾柏求新魏碑简体' },
  { value: 'stkai', label: '华文楷体' },
  { value: 'hei', label: '黑体' },
  { value: 'song', label: '宋体' },
  { value: 'kai', label: '楷体' },
  { value: 'custom', label: '自定义字体…' },
]

const SUBTITLE_SOURCES: { value: SignSubtitleSource; label: string }[] = [
  { value: 'title_or_dept', label: '部门 / 展示头衔' },
  { value: 'department', label: '仅部门 / 单位' },
  { value: 'rank', label: '职级名称' },
]

const selected = computed(() => store.people.filter(p => !store.sign.excluded.includes(p.id)))

const previewHTML = computed(() => {
  if (!store.people.length) return '<p class="p-5 text-[13px] text-muted-foreground">请先在「名单与职级」页导入人员。</p>'
  if (!selected.value.length) return '<p class="p-5 text-[13px] text-muted-foreground">未勾选任何打印人员，请在上方勾选。</p>'
  return `<div class="preview-scale">${buildSignHTML(store.sign, store.people, store.ranks)}</div>`
})

async function refreshMeasure() {
  await nextTick()
  const holder = previewRef.value
  if (!holder || !holder.offsetWidth) return
  const sc = holder.firstElementChild as HTMLElement | null
  if (sc?.classList.contains('preview-scale')) {
    if (store.sign.mode === 'seatcard') {
      sc.style.width = '297mm'
      sc.style.height = '210mm'
      sc.style.transform = 'scale(.22)'
    } else {
      sc.removeAttribute('style')
    }
  }
  applySquash(holder)
}

watch(previewHTML, refreshMeasure)
watch(() => store.activeTab, t => { if (t === 'sign') nextTick(() => requestAnimationFrame(refreshMeasure)) })
onMounted(() => {
  refreshMeasure()
  document.fonts.ready.then(refreshMeasure)
})

function commitSetting() {
  store.sign.perPage = clamp(+store.sign.perPage || 4, 2, 8)
  store.sign.size = clamp(+store.sign.size || 0, 0, 400)
  store.save()
}

function onModeChange(v: unknown) {
  if (!v) return
  store.sign.mode = String(v) as SignMode
  commitSetting()
}

function onFontChange(v: unknown) {
  if (!v) return
  store.sign.font = String(v) as FontKey
  commitSetting()
}

function onSubtitleSourceChange(v: unknown) {
  if (!v) return
  store.sign.subtitleSource = String(v) as SignSubtitleSource
  commitSetting()
}

function togglePerson(pid: string, checked: boolean | 'indeterminate') {
  const on = checked === true
  if (on) store.sign.excluded = store.sign.excluded.filter(x => x !== pid)
  else if (!store.sign.excluded.includes(pid)) store.sign.excluded.push(pid)
  store.save()
}

function printSigns() {
  const res = generateTableSignsTool.execute({
    config: store.sign,
    people: store.people,
    ranks: store.ranks,
  })
  if (!res.ok || !res.data) {
    toast.warning(res.error || '无法生成台签')
    return
  }
  const pa = document.getElementById('print-area')!
  pa.innerHTML = res.data.html
  applySquash(pa)
  setPageStyle(res.data.pageCssRule)
  document.body.classList.remove('print-seat', 'print-checkin')
  document.body.classList.add('print-sign')
  window.print()
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <Card>
      <CardHeader class="flex flex-row items-center justify-between space-y-0 pb-3">
        <CardTitle class="text-base font-semibold">台签样式与排版</CardTitle>
        <Button id="btn-print-sign" size="sm" @click="printSigns">
          <Printer class="size-3.5" />
          <span>打印台签（{{ selected.length }} 人）</span>
        </Button>
      </CardHeader>
      <CardContent class="space-y-4">
        <div class="flex flex-wrap items-center gap-x-4 gap-y-3 text-[13px]">
          <div class="flex items-center gap-2">
            <Label for="sign-mode" class="shrink-0">模版</Label>
            <Select :model-value="store.sign.mode" @update:model-value="onModeChange">
              <SelectTrigger id="sign-mode" aria-label="选择台签模版" class="h-8 w-[290px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem v-for="m in SIGN_MODES" :key="m.value" :value="m.value">{{ m.label }}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div v-show="store.sign.mode === 'strip'" class="flex items-center gap-2">
            <Label for="sign-perpage" class="shrink-0">每页条数</Label>
            <Input
              id="sign-perpage"
              type="number"
              min="2"
              max="8"
              v-model.number="store.sign.perPage"
              class="h-8 w-[64px] tabular-nums"
              @change="commitSetting"
            />
          </div>

          <div class="flex items-center gap-2">
            <Label for="sign-font" class="shrink-0">字体</Label>
            <Select :model-value="store.sign.font" @update:model-value="onFontChange">
              <SelectTrigger id="sign-font" aria-label="选择台签字体" class="h-8 w-[155px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem v-for="f in SIGN_FONTS" :key="f.value" :value="f.value">{{ f.label }}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div v-show="store.sign.font === 'custom'" class="flex items-center gap-2">
            <Label for="sign-customfont" class="shrink-0">字体名</Label>
            <Input
              id="sign-customfont"
              type="text"
              v-model="store.sign.customFont"
              placeholder="如 楷体、方正小标宋"
              class="h-8 w-[150px]"
              @input="commitSetting"
            />
          </div>

          <div class="flex items-center gap-2">
            <Label for="sign-size" class="shrink-0">字号 (pt)</Label>
            <Input
              id="sign-size"
              type="number"
              min="0"
              max="400"
              v-model.number="store.sign.size"
              class="h-8 w-[72px] tabular-nums"
              @change="commitSetting"
            />
          </div>

          <div class="flex items-center gap-2">
            <Switch
              id="sign-show-title"
              :model-value="store.sign.showTitle"
              @update:model-value="v => { store.sign.showTitle = v; commitSetting() }"
            />
            <Label for="sign-show-title" class="cursor-pointer font-normal">姓名上方显示小字</Label>
          </div>

          <div v-show="store.sign.showTitle" class="flex items-center gap-2">
            <Select :model-value="store.sign.subtitleSource || 'title_or_dept'" @update:model-value="onSubtitleSourceChange">
              <SelectTrigger id="sign-subtitle-source" aria-label="小字内容来源" class="h-8 w-[140px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem v-for="s in SUBTITLE_SOURCES" :key="s.value" :value="s.value">{{ s.label }}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div class="flex items-center gap-2">
            <Switch
              id="sign-bold"
              :model-value="store.sign.bold"
              @update:model-value="v => { store.sign.bold = v; commitSetting() }"
            />
            <Label for="sign-bold" class="cursor-pointer font-normal">加粗</Label>
          </div>
        </div>

        <p class="text-xs leading-relaxed text-muted-foreground">
          标准模版：190×178mm 方框（A4 居中），上倒下正对折立放，默认 155pt（字号填 0 即按模版默认，超宽自动横向压缩不换行）。专用台签纸模版打印时纸张请选择「默认 / 由打印机决定」；座位签为 A4 横向 5 列竖排裁切。
        </p>
      </CardContent>
    </Card>

    <div class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <Card>
        <CardHeader class="flex flex-row items-center justify-between space-y-0 pb-3">
          <div>
            <CardTitle class="text-base font-semibold">打印人员范围</CardTitle>
            <p class="mt-0.5 text-xs text-muted-foreground tabular-nums">
              已选 {{ selected.length }} / {{ store.people.length }} 人（按礼宾次序输出）
            </p>
          </div>
          <div class="flex items-center gap-2">
            <Button variant="outline" size="sm" @click="store.sign.excluded = []; store.save()">全选</Button>
            <Button variant="outline" size="sm" @click="store.sign.excluded = store.people.map(p => p.id); store.save()">全不选</Button>
          </div>
        </CardHeader>
        <CardContent>
          <div id="sign-person-chips" class="flex flex-wrap gap-2">
            <label
              v-for="p in store.people"
              :key="p.id"
              class="inline-flex cursor-pointer items-center gap-2 rounded-md border px-2.5 py-1.5 text-[13px] transition-colors"
              :class="!store.sign.excluded.includes(p.id)
                ? 'border-[var(--brand-border)] bg-[var(--brand-soft)] text-[var(--brand-text)] font-medium'
                : 'border-border bg-muted/30 text-muted-foreground'"
            >
              <Checkbox
                :data-pid="p.id"
                :model-value="!store.sign.excluded.includes(p.id)"
                @update:model-value="v => togglePerson(p.id, v)"
              />
              <span>{{ p.name }}</span>
              <span v-if="p.rankCode" class="text-[11px] opacity-75">{{ p.rankCode }}</span>
            </label>
            <span v-if="!store.people.length" class="text-[13px] text-muted-foreground">名单为空，请先导入参会人员。</span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader class="pb-3">
          <CardTitle class="text-base font-semibold">首页实时预览</CardTitle>
        </CardHeader>
        <CardContent>
          <div class="preview-wrap">
            <div class="preview-holder bg-white">
              <div id="sign-preview" ref="previewRef" v-html="previewHTML"></div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
