<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref } from 'vue'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  GripVertical,
  ListPlus,
  Settings2,
  Trash2,
  UserPlus,
} from '@lucide/vue'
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { IMPORT_AUTO_KEY, SAMPLE_ROSTER_TEXT } from '@/constants'
import { useAppStore } from '@/store'
import { confirmDialog } from '@/composables/useConfirm'
import { parseAndImportRosterTool, sortRosterByRankTool } from '@/tools/registry'
import type { SortTieBreaker } from '@/types'
import RankConfigDialog from './RankConfigDialog.vue'

const store = useAppStore()

const UNRANKED_VALUE = '__none__'

/* ---- 批量导入 ---- */
const importText = ref('')
const importAuto = ref(true)
try {
  const v = localStorage.getItem(IMPORT_AUTO_KEY)
  if (v !== null) importAuto.value = v === '1'
} catch { /* 忽略 */ }

function onAutoChange(val: boolean | 'indeterminate') {
  importAuto.value = val === true
  try { localStorage.setItem(IMPORT_AUTO_KEY, importAuto.value ? '1' : '0') } catch { /* 忽略 */ }
}

function loadSampleText() {
  importText.value = SAMPLE_ROSTER_TEXT
  toast.info('已填入示例名单，点击「追加导入」或「替换全部」即可导入')
}

function importPeople(replace: boolean) {
  const res = parseAndImportRosterTool.execute({
    rawText: importText.value,
    autoSplit: importAuto.value,
    ranks: store.ranks,
    startSeq: store.nextPid,
  })
  if (!res.ok || !res.data) {
    toast.warning(res.error || '请先输入名单')
    return
  }
  store.nextPid += res.data.people.length
  store.people = replace ? res.data.people : store.people.concat(res.data.people)
  importText.value = ''
  store.save()
  toast.success(res.summary)
}

/* ---- 快速添加单人 ---- */
const quickName = ref('')
const quickRank = ref<string>(UNRANKED_VALUE)
const quickDept = ref('')

function addSinglePerson() {
  const name = quickName.value.trim()
  if (!name) {
    toast.warning('请输入姓名')
    return
  }
  const rankCode = quickRank.value === UNRANKED_VALUE ? '' : quickRank.value
  const department = quickDept.value.trim()
  store.people.push({
    id: store.uid(),
    name,
    rankCode,
    department,
    title: department,
    sortOrder: store.people.length + 1,
  })
  quickName.value = ''
  quickDept.value = ''
  quickRank.value = UNRANKED_VALUE
  store.save()
  toast.success(`已添加「${name}」`)
}

/* ---- 职级自动排序与字典配置 ---- */
const tieBreaker = ref<SortTieBreaker>('keep_order')
const rankConfigOpen = ref(false)

const rankMap = computed(() => {
  const m = new Map<string, string>()
  for (const r of store.ranks) m.set(r.code, r.name)
  return m
})

const rankedCount = computed(() => store.people.filter(p => !!p.rankCode).length)

function sortByRank() {
  if (store.people.length < 2) {
    toast.info('名单不足 2 人，无需排序')
    return
  }
  const res = sortRosterByRankTool.execute({
    people: store.people,
    ranks: store.ranks,
    tieBreaker: tieBreaker.value,
  })
  if (!res.ok || !res.data) return
  store.people = res.data.people
  store.save()
  toast.success(res.summary)
}

function updatePersonRank(id: string, val: unknown) {
  const p = store.people.find(x => x.id === id)
  if (!p) return
  const next = String(val || '') === UNRANKED_VALUE ? '' : String(val || '')
  if (p.rankCode !== next) {
    p.rankCode = next
    store.save()
  }
}

async function clearPeople() {
  const ok = await confirmDialog('清空名单', '确定清空全部参会名单？排座记录将同步清空。', { danger: true })
  if (!ok) return
  store.people = []
  store.venue.assign = {}
  store.save()
}

/* ---- 行内编辑：双击姓名或部门直接编辑 ---- */
const editingCell = ref<{ id: string; field: 'name' | 'department' } | null>(null)
const editingVal = ref('')

function startEdit(id: string, field: 'name' | 'department', current: string) {
  editingCell.value = { id, field }
  editingVal.value = current
  nextTick(() => {
    const inp = document.querySelector('#people-table input.inline-edit-input') as HTMLInputElement | null
    inp?.focus()
    inp?.select()
  })
}

function commitEdit(ok: boolean) {
  const cell = editingCell.value
  if (!cell) return
  const p = store.people.find(x => x.id === cell.id)
  editingCell.value = null
  if (!p || !ok) return
  const v = editingVal.value.trim()
  if (cell.field === 'name') {
    if (v && v !== p.name) {
      p.name = v
      store.save()
    }
  } else {
    if (v !== p.department) {
      p.department = v
      if (!p.title || p.title === p.department) p.title = v
      store.save()
    }
  }
}

/* ---- 表格操作：↑ ↓ 删 ---- */
function onRowAction(act: 'up' | 'down' | 'del', id: string) {
  const i = store.people.findIndex(p => p.id === id)
  if (i < 0) return
  const ps = store.people
  if (act === 'up' && i > 0) {
    const a = ps[i - 1]!
    ps[i - 1] = ps[i]!
    ps[i] = a
  }
  if (act === 'down' && i < ps.length - 1) {
    const b = ps[i + 1]!
    ps[i + 1] = ps[i]!
    ps[i] = b
  }
  if (act === 'del') {
    ps.splice(i, 1)
    for (const k in store.venue.assign) if (store.venue.assign[k] === id) delete store.venue.assign[k]
  }
  store.save()
}

/* ---- 拖拽排序（仅通过拖拽手柄或非交互区触发，避免影响 Select/Input 点击） ---- */
let drag: { id: string; startY: number; started: boolean; tr: HTMLElement } | null = null
let dropTarget: { id: string; pos: 'before' | 'after' } | null = null
const dropHint = ref<{ id: string; pos: string } | null>(null)

function movePerson(dragId: string, targetId: string, pos: 'before' | 'after') {
  const ps = store.people
  const from = ps.findIndex(p => p.id === dragId)
  if (from < 0) return
  const [item] = ps.splice(from, 1)
  if (!item) return
  let to = ps.findIndex(p => p.id === targetId)
  if (to < 0) { ps.splice(from, 0, item); return }
  if (pos === 'after') to++
  ps.splice(to, 0, item)
}

function onPointerDown(e: PointerEvent) {
  const target = e.target as HTMLElement
  if (target.closest('button, input, [role="combobox"], [data-slot="select-trigger"]')) return
  const tr = target.closest('tr[data-id]') as HTMLElement | null
  if (!tr) return
  drag = { id: tr.dataset.id!, startY: e.clientY, started: false, tr }
  e.preventDefault()
  document.addEventListener('pointermove', onPointerMove)
  document.addEventListener('pointerup', onPointerUp)
  document.addEventListener('pointercancel', onPointerCancel)
}
function onPointerMove(e: PointerEvent) {
  if (!drag) return
  if (!drag.started) {
    if (Math.abs(e.clientY - drag.startY) < 6) return
    drag.started = true
    drag.tr.classList.add('dragging')
    document.body.classList.add('drag-active')
  }
  e.preventDefault()
  const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null
  const tr = el?.closest?.('#people-table tbody tr[data-id]') as HTMLElement | null
  dropHint.value = null
  if (tr && tr.dataset.id !== drag.id) {
    const rect = tr.getBoundingClientRect()
    const below = e.clientY > rect.top + rect.height / 2
    dropHint.value = { id: tr.dataset.id!, pos: below ? 'below' : 'above' }
    dropTarget = { id: tr.dataset.id!, pos: below ? 'after' : 'before' }
  } else {
    dropTarget = null
  }
}
function endDrag() {
  if (drag) drag.tr.classList.remove('dragging')
  document.body.classList.remove('drag-active')
  dropHint.value = null
  drag = null
  dropTarget = null
  document.removeEventListener('pointermove', onPointerMove)
  document.removeEventListener('pointerup', onPointerUp)
  document.removeEventListener('pointercancel', onPointerCancel)
}
function onPointerUp() {
  if (drag && drag.started && dropTarget) {
    movePerson(drag.id, dropTarget.id, dropTarget.pos)
    store.save()
  }
  endDrag()
}
function onPointerCancel() { endDrag() }
onUnmounted(endDrag)
</script>

<template>
  <div class="mx-auto flex max-w-5xl flex-col gap-5">
    <!-- 批量导入卡片 -->
    <Card>
      <CardHeader class="flex flex-row items-center justify-between space-y-0 pb-3">
        <CardTitle class="text-base font-semibold">批量导入参会名单</CardTitle>
        <Button id="btn-load-sample" variant="outline" size="sm" @click="loadSampleText">
          <ListPlus class="size-3.5" />
          <span>填入示例名单</span>
        </Button>
      </CardHeader>
      <CardContent class="space-y-3">
        <p class="text-[13px] leading-relaxed text-muted-foreground">
          支持每行一人，使用「｜」或 Tab 分隔字段：<code class="rounded bg-muted px-1.5 py-0.5 text-foreground">姓名｜职级｜部门/单位</code>
          （兼容 <code class="rounded bg-muted px-1.5 py-0.5 text-foreground">姓名｜部门</code> 或纯姓名批量粘贴；支持直接从 Excel 复制粘贴）。
        </p>
        <Textarea
          id="import-text"
          v-model="importText"
          :rows="4"
          placeholder="张志明｜A1｜集团领导班子&#10;李雪梅｜B1｜战略部&#10;王建国｜C1｜财务部"
        />
        <div class="flex flex-wrap items-center gap-3">
          <Label for="import-auto" class="mr-auto flex cursor-pointer items-center gap-2 text-[13px] font-normal">
            <Checkbox id="import-auto" :model-value="importAuto" @update:model-value="onAutoChange" />
            <span>自动识别顿号 / 逗号分行并去除多余空格</span>
          </Label>
          <Button id="btn-import-replace" size="sm" variant="outline" @click="importPeople(true)">替换全部</Button>
          <Button id="btn-import-append" size="sm" @click="importPeople(false)">追加导入</Button>
        </div>
      </CardContent>
    </Card>

    <!-- 礼宾名单与职级排序卡片 -->
    <Card>
      <CardHeader class="flex flex-wrap items-center justify-between gap-3 space-y-0 pb-3">
        <div>
          <CardTitle class="text-base font-semibold">参会名单与礼宾次序</CardTitle>
          <p class="mt-1 text-xs text-muted-foreground tabular-nums">
            共 {{ store.people.length }} 人 · 已定职级 {{ rankedCount }} 人 · 从上到下即为台签打印与自动排座次序
          </p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <Select v-model="tieBreaker">
            <SelectTrigger id="rank-tie-breaker" aria-label="同职级排序规则" class="h-8 w-[142px] text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="keep_order">同级保持原序</SelectItem>
              <SelectItem value="department">同级按部门归组</SelectItem>
              <SelectItem value="pinyin">同级按姓名拼音</SelectItem>
            </SelectContent>
          </Select>

          <Button id="btn-sort-by-rank" size="sm" @click="sortByRank">
            <ArrowUpDown class="size-3.5" />
            <span>按职级排序</span>
          </Button>

          <Button id="btn-open-rank-config" variant="outline" size="sm" @click="rankConfigOpen = true">
            <Settings2 class="size-3.5" />
            <span>职级配置</span>
          </Button>
        </div>
      </CardHeader>

      <CardContent class="space-y-4">
        <div class="rounded-md border">
          <Table id="people-table">
            <TableHeader>
              <TableRow class="bg-muted/50 text-xs">
                <TableHead class="w-[74px]">礼宾序</TableHead>
                <TableHead class="w-[140px]">姓名</TableHead>
                <TableHead class="w-[240px]">职级（A–E）</TableHead>
                <TableHead>部门 / 单位</TableHead>
                <TableHead class="w-[132px] text-right">次序调整</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody @pointerdown="onPointerDown">
              <TableRow
                v-for="(p, i) in store.people"
                :key="p.id"
                :data-id="p.id"
                class="select-none"
                :class="dropHint && dropHint.id === p.id ? (dropHint.pos === 'above' ? 'drop-above' : 'drop-below') : ''"
              >
                <TableCell class="py-2 text-muted-foreground tabular-nums">
                  <span class="inline-flex cursor-grab items-center gap-1.5">
                    <GripVertical class="size-3.5 opacity-45" />
                    <span>{{ i + 1 }}</span>
                  </span>
                </TableCell>

                <TableCell
                  class="pname py-2 font-medium"
                  title="双击修改姓名"
                  @dblclick="startEdit(p.id, 'name', p.name)"
                >
                  <Input
                    v-if="editingCell?.id === p.id && editingCell.field === 'name'"
                    v-model="editingVal"
                    class="inline-edit-input h-7 px-2 text-sm"
                    @keydown.enter.prevent="commitEdit(true)"
                    @keydown.escape.prevent="commitEdit(false)"
                    @blur="commitEdit(true)"
                  />
                  <span v-else>{{ p.name }}</span>
                </TableCell>

                <TableCell class="py-1.5">
                  <Select
                    :model-value="p.rankCode || UNRANKED_VALUE"
                    @update:model-value="val => updatePersonRank(p.id, val)"
                  >
                    <SelectTrigger
                      :aria-label="`${p.name} 的职级`"
                      class="h-8 w-[224px] text-xs"
                      :class="p.rankCode ? 'border-[var(--brand-border)] bg-[var(--brand-soft)] text-[var(--brand-text)] font-medium' : 'text-muted-foreground'"
                    >
                      <SelectValue>
                        {{ p.rankCode ? `${p.rankCode} · ${rankMap.get(p.rankCode) || p.rankCode}` : '未定级' }}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem :value="UNRANKED_VALUE">未定级</SelectItem>
                      <SelectItem v-for="r in store.ranks" :key="r.code" :value="r.code">
                        {{ r.code }} · {{ r.name }}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </TableCell>

                <TableCell
                  class="py-2 text-sm"
                  title="双击修改部门/单位"
                  @dblclick="startEdit(p.id, 'department', p.department)"
                >
                  <Input
                    v-if="editingCell?.id === p.id && editingCell.field === 'department'"
                    v-model="editingVal"
                    class="inline-edit-input h-7 px-2 text-sm"
                    @keydown.enter.prevent="commitEdit(true)"
                    @keydown.escape.prevent="commitEdit(false)"
                    @blur="commitEdit(true)"
                  />
                  <span v-else :class="p.department ? 'text-foreground' : 'text-muted-foreground'">
                    {{ p.department || '—' }}
                  </span>
                </TableCell>

                <TableCell class="py-1.5 text-right">
                  <div class="inline-flex items-center gap-1">
                    <Button
                      variant="outline"
                      size="sm"
                      class="size-7 p-0"
                      :disabled="i === 0"
                      :aria-label="`上移 ${p.name}`"
                      @click="onRowAction('up', p.id)"
                    >
                      <ArrowUp class="size-3.5" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      class="size-7 p-0"
                      :disabled="i === store.people.length - 1"
                      :aria-label="`下移 ${p.name}`"
                      @click="onRowAction('down', p.id)"
                    >
                      <ArrowDown class="size-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      class="size-7 p-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                      :aria-label="`删除 ${p.name}`"
                      @click="onRowAction('del', p.id)"
                    >
                      <Trash2 class="size-3.5" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>

              <TableRow v-if="!store.people.length">
                <TableCell colspan="5" class="py-8 text-center text-sm text-muted-foreground">
                  暂无参会人员。可在上方批量粘贴导入、点击「填入示例名单」，或通过下方表单单条添加。
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>

        <!-- 单条快速新增 + 底部操作栏 -->
        <div class="flex flex-wrap items-center gap-2 border-t pt-3">
          <Input
            id="quick-name"
            v-model="quickName"
            placeholder="姓名"
            class="h-8 w-[120px] text-sm"
            aria-label="新增人员姓名"
            @keydown.enter.prevent="addSinglePerson"
          />
          <Select v-model="quickRank">
            <SelectTrigger id="quick-rank" aria-label="新增人员职级" class="h-8 w-[170px] text-xs">
              <SelectValue placeholder="选择职级" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem :value="UNRANKED_VALUE">未定级</SelectItem>
              <SelectItem v-for="r in store.ranks" :key="r.code" :value="r.code">
                {{ r.code }} · {{ r.name }}
              </SelectItem>
            </SelectContent>
          </Select>
          <Input
            id="quick-dept"
            v-model="quickDept"
            placeholder="部门 / 单位（选填）"
            class="h-8 w-[180px] text-sm"
            aria-label="新增人员部门"
            @keydown.enter.prevent="addSinglePerson"
          />
          <Button id="btn-quick-add" variant="outline" size="sm" @click="addSinglePerson">
            <UserPlus class="size-3.5" />
            <span>添加人员</span>
          </Button>

          <div class="ml-auto flex items-center gap-3">
            <span class="hidden text-xs text-muted-foreground md:inline">双击姓名或部门可直接编辑，拖拽行可微调礼宾序</span>
            <Button id="btn-clear-people" variant="outline" size="sm" :disabled="!store.people.length" @click="clearPeople">
              清空名单
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>

    <RankConfigDialog v-model:open="rankConfigOpen" />
  </div>
</template>
