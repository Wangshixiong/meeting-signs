<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  AlertTriangle,
  Check,
  Download,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  X,
} from '@lucide/vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAppStore } from '@/store'
import { CHECKIN_KEY } from '@/constants'
import { confirmDialog } from '@/composables/useConfirm'
import { computeCheckinSummaryTool } from '@/tools/registry'
import type { CheckinPerson, CheckinSession } from '@/types'
import {
  deptOf,
  describeDiff,
  diffRoster,
  fileSafe,
  fmtStamp,
  fmtTime,
  keysOf,
  normQ,
  rankOf,
  toCheckinPerson,
  today,
  uid,
} from '@/utils/checkin'
import { cellWidth, exportXlsx } from '@/utils/xlsx'
import CheckinRoster from './CheckinRoster.vue'
import CheckinManageDialog from './CheckinManageDialog.vue'

const store = useAppStore()
const UNDO_MAX = 30, MAX_ROWS = 80, UNDO_TOAST = 'ck-undo'
const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || '')

const view = ref<'checkin' | 'roster'>('checkin')
const q = ref('')
const deptIdx = ref(-1)
const hi = ref(0)
const nav = ref(false)
const freshId = ref<string | null>(null)
const manageOpen = ref(false)
const resultsRef = ref<HTMLElement>()
const undoStack: { id: string; prev: string | undefined }[] = []
let freshTimer: ReturnType<typeof setTimeout> | undefined

const session = computed<CheckinSession | null>(() => store.checkin.sessions.find(s => s.id === store.checkin.currentId) || null)
const summary = computed(() => {
  const s = session.value
  if (!s) return null
  return computeCheckinSummaryTool.execute({ session: s }).data ?? null
})
const rosterDiff = computed(() => { const s = session.value; return s ? diffRoster(store.people, s.people, s.checks) : null })
const deptName = computed(() => deptIdx.value >= 0 ? (summary.value?.byDept[deptIdx.value]?.name ?? null) : null)
const inDept = computed(() => deptName.value !== null)
const rate = computed(() => summary.value && summary.value.total ? summary.value.arrived / summary.value.total : 0)

function onSwitchSession(v: unknown) {
  const id = String(v || '')
  if (id) switchSession(id)
}
function switchSession(id: string) {
  store.checkin.currentId = id
  resetUi()
  store.saveCheckin()
}
function resetUi() {
  q.value = ''; deptIdx.value = -1; hi.value = 0; nav.value = false; freshId.value = null
  undoStack.length = 0
}

interface Row { p: CheckinPerson; t: string }
interface RowList { kind: 'search' | 'dept' | 'recent'; rows: Row[]; more: number; title: string; count: string }
const list = computed<RowList>(() => {
  const s = session.value
  if (!s) return { kind: 'recent', rows: [], more: 0, title: '', count: '' }
  const query = normQ(q.value), dn = deptName.value, people = s.people
  const mk = (p: CheckinPerson): Row => ({ p, t: s.checks[p.id] || '' })
  let rows: Row[], kind: RowList['kind'], title = '', count = ''
  if (query) {
    const hits: { p: CheckinPerson; r: number; i: number; ok: boolean }[] = []
    for (let i = 0; i < people.length; i++) {
      const p = people[i]!
      if (dn !== null && deptOf(p) !== dn) continue
      const r = rankOf(p, keysOf(p.name), query)
      if (r > 0) hits.push({ p, r, i, ok: !!s.checks[p.id] })
    }
    hits.sort((a, b) => Number(a.ok) - Number(b.ok) || a.r - b.r || a.i - b.i)
    rows = hits.map(h => mk(h.p))
    kind = 'search'; title = `搜索「${q.value.trim()}」`; count = `${rows.length} 人`
  } else if (dn !== null) {
    rows = people.filter(p => deptOf(p) === dn).map(mk)
    rows.sort((a, b) => Number(!!a.t) - Number(!!b.t))
    kind = 'dept'; title = dn || '未填写部门 / 单位'; count = `${rows.length} 人 · 已到 ${rows.filter(r => r.t).length}`
  } else {
    rows = people.filter(p => !!s.checks[p.id]).map(mk)
    rows.sort((a, b) => (a.t < b.t ? 1 : a.t > b.t ? -1 : 0))
    kind = 'recent'; title = '最近签到'; count = rows.length ? `${rows.length} 人已到` : ''
  }
  return { kind, rows: rows.slice(0, MAX_ROWS), more: Math.max(0, rows.length - MAX_ROWS), title, count }
})
const hasHi = () => !!normQ(q.value) || nav.value

function togglePerson(id: string, clearQuery: boolean, guard: boolean) {
  const s = session.value
  const p = s?.people.find(x => x.id === id)
  if (!s || !p) return
  const prev = s.checks[id]
  if (prev && guard && normQ(q.value)) {
    toast.warning(`「${p.name}」已于 ${fmtTime(prev)} 签到，请勿重复签到。如需取消，请点击该行`)
    return
  }
  let msg: string
  if (prev) {
    delete s.checks[id]
    undoStack.push({ id, prev })
    msg = `已取消「${p.name}」的签到`
  } else {
    const t = new Date().toISOString()
    s.checks[id] = t
    undoStack.push({ id, prev: undefined })
    freshId.value = id
    clearTimeout(freshTimer)
    freshTimer = setTimeout(() => { freshId.value = null }, 1000)
    msg = `「${p.name}」已签到 ${fmtTime(t)}`
    if (clearQuery && q.value) q.value = ''
  }
  nav.value = false
  hi.value = 0
  if (undoStack.length > UNDO_MAX) undoStack.shift()
  store.saveCheckin()
  const undo = { label: '撤销', onClick: undoClick }
  if (prev) toast(msg, { id: UNDO_TOAST, duration: 4500, action: undo })
  else toast.success(msg, { id: UNDO_TOAST, duration: 4500, action: undo })
}

function undoClick(e: MouseEvent) {
  e.preventDefault()
  doUndo()
  focusSearch()
}
function doUndo() {
  const a = undoStack.pop()
  const s = session.value, p = s && a && s.people.find(x => x.id === a.id)
  if (!s || !a || !p) return
  if (a.prev === undefined) delete s.checks[a.id]
  else s.checks[a.id] = a.prev
  store.saveCheckin()
  toast.info(`已撤销对「${p.name}」的操作`, {
    id: UNDO_TOAST,
    duration: 2500,
    action: undoStack.length ? { label: '撤销', onClick: undoClick } : undefined,
  })
}

function getSearchInput(): HTMLInputElement | null {
  return document.getElementById('ck-q') as HTMLInputElement | null
}
function focusSearch() {
  if (store.activeTab === 'checkin' && view.value === 'checkin' && session.value) getSearchInput()?.focus()
}
function scrollToHi() {
  nextTick(() => resultsRef.value?.querySelector('.ck-row.hi')?.scrollIntoView({ block: 'nearest' }))
}
function onSearchKeydown(e: KeyboardEvent) {
  if (e.isComposing || e.keyCode === 229) return
  if (e.ctrlKey || e.metaKey || e.altKey) return
  const rows = list.value.rows
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    if (!rows.length) return
    e.preventDefault()
    hi.value = hasHi() ? (hi.value + (e.key === 'ArrowDown' ? 1 : rows.length - 1)) % rows.length : (e.key === 'ArrowDown' ? 0 : rows.length - 1)
    nav.value = true
    scrollToHi()
  } else if (e.key === 'Enter') {
    const r = hasHi() ? rows[hi.value] : undefined
    if (r) { e.preventDefault(); togglePerson(r.p.id, true, true) }
  } else if (/^[1-9]$/.test(e.key)) {
    const r = hasHi() ? rows[Number(e.key) - 1] : undefined
    if (r) { e.preventDefault(); togglePerson(r.p.id, true, true) }
  } else if (e.key === 'Escape') {
    e.preventDefault()
    nav.value = false
    hi.value = 0
    if (q.value) q.value = ''
    else if (deptIdx.value >= 0) deptIdx.value = -1
  }
}
function onResultsClick(e: MouseEvent) {
  const row = (e.target as HTMLElement).closest<HTMLElement>('.ck-row')
  if (row?.dataset.id) togglePerson(row.dataset.id, true, false)
}
function clearQuery() { q.value = ''; hi.value = 0; nav.value = false; focusSearch() }
function toggleDept(i: number) {
  deptIdx.value = deptIdx.value === i ? -1 : i
  q.value = ''; hi.value = 0; nav.value = false
  focusSearch()
}

function onDocKeydown(e: KeyboardEvent) {
  if (store.activeTab !== 'checkin') return
  const t = e.target as HTMLElement | null
  const editing = !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)
  const dialogOpen = !!document.querySelector('[role="dialog"]')
  if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.key === 'z' || e.key === 'Z') && !e.shiftKey) {
    if (undoStack.length && (t === getSearchInput() || (!editing && !dialogOpen))) { e.preventDefault(); doUndo() }
    return
  }
  if (view.value !== 'checkin' || e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return
  if (editing || dialogOpen) return
  getSearchInput()?.focus()
}

function uniqueTitle(base: string) {
  let t = base, n = 2
  while (store.checkin.sessions.some(s => s.title === t)) t = `${base}（${n++}）`
  return t
}
function createSession(auto = false) {
  if (!store.people.length) { toast.warning('名单为空，请先到「名单与职级」导入人员'); return }
  const cur = session.value
  if (cur && !Object.keys(cur.checks).length && diffRoster(store.people, cur.people, cur.checks).same) {
    toast.info('当前签到表就是这份名单，且尚无签到记录，可直接签到')
    return
  }
  const s: CheckinSession = {
    id: uid('s'),
    title: uniqueTitle(`会议签到 ${today()}`),
    createdAt: new Date().toISOString(),
    people: store.people.map(toCheckinPerson),
    checks: {},
  }
  store.checkin.sessions.unshift(s)
  store.checkin.currentId = s.id
  resetUi()
  view.value = 'checkin'
  store.saveCheckin()
  toast.success(auto ? `已按当前名单新建「${s.title}」（${s.people.length} 人）` : `已新建「${s.title}」，共 ${s.people.length} 人`)
  nextTick(focusSearch)
}
function renameSession(title: string) {
  const s = session.value
  if (!s) return
  s.title = title
  store.saveCheckin()
  manageOpen.value = false
  toast.success('名称已保存')
}
async function syncRoster() {
  const s = session.value
  if (!s) return
  const d = diffRoster(store.people, s.people, s.checks)
  if (d.same) { toast.info('名单与签到表已一致，无需同步'); return }
  if (d.removed) {
    const ok = await confirmDialog(
      '同步名单到签到表',
      `将按「名单与职级」更新本签到表：新增 ${d.added} 人、移除 ${d.removed} 人${d.removedChecked ? `（其中已签到 ${d.removedChecked} 人，记录一并删除）` : ''}、更新 ${d.changed} 人的信息。\n已有签到记录保留，确定？`,
      { danger: d.removedChecked > 0, confirmText: '同步' },
    )
    if (!ok) return
  }
  const checks: Record<string, string> = {}
  s.people = store.people.map(p => {
    if (s.checks[p.id]) checks[p.id] = s.checks[p.id]!
    return toCheckinPerson(p)
  })
  s.checks = checks
  deptIdx.value = -1
  undoStack.length = 0
  manageOpen.value = false
  store.saveCheckin()
  toast.success('签到表名单已同步，已有签到记录保留')
}
function deleteSession() {
  const s = session.value
  if (!s) return
  store.checkin.sessions = store.checkin.sessions.filter(x => x.id !== s.id)
  store.checkin.currentId = store.checkin.sessions[0]?.id ?? null
  resetUi()
  manageOpen.value = false
  store.saveCheckin()
  toast.success(`已删除「${s.title}」`)
}

function exportExcel() {
  const s = session.value
  if (!s) return
  if (!s.people.length) { toast.warning('名单为空'); return }
  const st = summary.value!
  const detail: (string | number)[][] = [['序号', '姓名', '职级', '部门 / 单位', '签到状态', '签到时间']]
  s.people.forEach((p, i) => {
    const t = s.checks[p.id]
    detail.push([i + 1, p.name, p.rankCode || '', deptOf(p), t ? '已到' : '未到', t ? fmtStamp(t) : ''])
  })
  const line = (name: string, total: number, arrived: number) => [name, total, arrived, total - arrived, total ? arrived / total : 0]
  const deptSummary: (string | number)[][] = [
    ['部门 / 单位', '应到', '已到', '未到', '签到率'],
    line('合计', st.total, st.arrived),
    ...st.byDept.map(d => line(d.name || '（未填写部门/单位）', d.total, d.arrived)),
  ]
  const widths = (rows: (string | number)[][]) => rows[0]!.map((_, c) => Math.min(42, Math.max(...rows.slice(0, 300).map(r => cellWidth(r[c]))) + 2))
  exportXlsx([
    { name: '签到明细', rows: detail, widths: widths(detail) },
    { name: '部门统计', rows: deptSummary, widths: [24, 8, 8, 8, 10], percentCols: [4] },
  ], `${fileSafe(s.title)}.xlsx`)
  toast.success(`已导出「${s.title}」（含签到明细与部门统计）`)
}

let firstUse = false
try { firstUse = localStorage.getItem(CHECKIN_KEY) === null } catch { /* 忽略 */ }
watch(() => store.activeTab, t => {
  if (t !== 'checkin') return
  if (firstUse && !store.checkin.sessions.length && store.people.length) { firstUse = false; createSession(true) }
  else nextTick(focusSearch)
  setTimeout(() => session.value?.people.forEach(p => keysOf(p.name)), 0)
}, { immediate: true })
watch(() => [store.checkin.currentId, store.checkin], () => { undoStack.length = 0 })

onMounted(() => document.addEventListener('keydown', onDocKeydown))
onUnmounted(() => {
  document.removeEventListener('keydown', onDocKeydown)
  clearTimeout(freshTimer)
})
</script>

<template>
  <div class="flex flex-col gap-4">
    <!-- 空状态 -->
    <Card v-if="!session" class="mx-auto max-w-xl py-10">
      <CardContent class="flex flex-col items-center gap-3 text-center">
        <template v-if="store.people.length">
          <p class="text-[15px] font-semibold">尚未创建签到表</p>
          <p class="text-[13px] text-muted-foreground">用「名单与职级」里的 {{ store.people.length }} 人快速建表，支持首字母与汉字快速签到。</p>
          <Button id="ck-new-empty" @click="createSession(true)">用当前名单新建签到表</Button>
        </template>
        <template v-else>
          <p class="text-[15px] font-semibold">参会名单为空</p>
          <p class="text-[13px] text-muted-foreground">请先在「名单与职级」导入参会人员（姓名｜职级｜部门），再返回开启签到。</p>
          <Button variant="outline" @click="store.activeTab = 'list'">前往「名单与职级」</Button>
        </template>
      </CardContent>
    </Card>

    <template v-else>
      <!-- 工具栏 -->
      <Card class="py-3">
        <CardContent class="flex flex-wrap items-center gap-x-3 gap-y-2 px-4">
          <div class="flex min-w-0 items-center gap-1.5">
            <Select :model-value="store.checkin.currentId ?? ''" @update:model-value="onSwitchSession">
              <SelectTrigger id="ck-session" aria-label="切换签到表" class="h-8 w-[220px] text-xs font-medium">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem v-for="s in store.checkin.sessions" :key="s.id" :value="s.id">
                  {{ s.title }}（{{ s.people.length }} 人）
                </SelectItem>
              </SelectContent>
            </Select>
            <Button id="ck-new" variant="outline" size="sm" @click="createSession()">
              <Plus class="size-3.5" />
              <span>新建</span>
            </Button>
            <Button id="ck-manage" variant="outline" size="sm" @click="manageOpen = true">
              <Settings2 class="size-3.5" />
              <span>管理</span>
            </Button>
          </div>

          <div
            v-if="rosterDiff && !rosterDiff.same"
            class="inline-flex items-center gap-2 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs text-amber-900"
          >
            <AlertTriangle class="size-3.5 shrink-0" />
            <span>名单变动：{{ describeDiff(rosterDiff) }}</span>
            <Button id="ck-sync-roster" variant="outline" size="sm" class="h-6 border-amber-300 bg-white px-2 text-xs hover:bg-amber-100" @click="syncRoster">
              <RefreshCw class="size-3" />
              <span>同步</span>
            </Button>
          </div>

          <Tabs :model-value="view" @update:model-value="v => { view = String(v) as 'checkin' | 'roster'; if (view === 'checkin') nextTick(focusSearch) }">
            <TabsList class="h-8">
              <TabsTrigger id="ck-view-checkin" value="checkin" class="h-6 px-3 text-xs">快速签到</TabsTrigger>
              <TabsTrigger id="ck-view-roster" value="roster" class="h-6 px-3 text-xs">签到明细</TabsTrigger>
            </TabsList>
          </Tabs>

          <div class="ml-auto flex items-center gap-3">
            <div class="flex items-center gap-3 text-xs text-muted-foreground tabular-nums xl:hidden">
              <span>应到 <b class="text-foreground">{{ summary?.total ?? 0 }}</b></span>
              <span>·</span>
              <span>已到 <b class="text-[var(--status-ok-text)]">{{ summary?.arrived ?? 0 }}</b></span>
              <span>·</span>
              <span>未到 <b class="text-[var(--status-warn-text)]">{{ summary?.absent ?? 0 }}</b></span>
            </div>
            <Button id="ck-export" size="sm" @click="exportExcel">
              <Download class="size-3.5" />
              <span>导出 Excel</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      <!-- 快速签到视图 -->
      <div v-show="view === 'checkin'" class="ck-main">
        <Card class="flex min-h-0 flex-col gap-0 overflow-hidden py-0">
          <div class="relative mx-4 mt-4 flex items-center">
            <Search class="pointer-events-none absolute left-3.5 size-5 text-muted-foreground" />
            <Input
              id="ck-q"
              v-model="q"
              type="text"
              autocomplete="off"
              autocapitalize="off"
              autocorrect="off"
              spellcheck="false"
              placeholder="输入姓名首字母或汉字签到，如 zm → 张明"
              aria-label="按姓名首字母或部门搜索"
              class="h-13 pl-11 pr-10 text-lg"
              @input="hi = 0; nav = false"
              @keydown="onSearchKeydown"
            />
            <Button
              v-if="q"
              variant="ghost"
              size="sm"
              class="absolute right-2 size-7 p-0 text-muted-foreground"
              aria-label="清空搜索"
              @mousedown.prevent
              @click="clearQuery"
            >
              <X class="size-4" />
            </Button>
          </div>

          <div class="flex min-h-[42px] items-center gap-2.5 px-4 pb-1 pt-2.5 text-xs text-muted-foreground">
            <span class="truncate font-semibold text-foreground">{{ list.title }}</span>
            <span v-if="inDept" class="inline-flex items-center gap-1 rounded-md border border-[var(--brand-border)] bg-[var(--brand-soft)] px-2 py-0.5 text-[var(--brand-text)]">
              <span>部门：{{ deptName || '未填写' }}</span>
              <button type="button" class="hover:opacity-75" aria-label="取消部门筛选" @mousedown.prevent @click="deptIdx = -1; focusSearch()">
                <X class="size-3" />
              </button>
            </span>
            <span class="ml-auto shrink-0 tabular-nums">{{ list.count }}</span>
          </div>

          <div
            id="ck-results"
            ref="resultsRef"
            class="min-h-0 flex-1 overflow-y-auto px-2 pb-2 pt-1"
            role="listbox"
            aria-label="签到结果"
            @mousedown.prevent
            @click="onResultsClick"
          >
            <div
              v-for="(r, i) in list.rows"
              :key="r.p.id"
              class="ck-row relative flex h-12 cursor-pointer select-none items-center gap-3 rounded-lg px-3 transition-colors hover:bg-muted/60"
              :data-id="r.p.id"
              role="option"
              :class="{ arrived: !!r.t, hi: i === hi && hasHi(), fresh: r.p.id === freshId }"
              :aria-selected="i === hi && hasHi()"
              :aria-label="`${r.p.name}，${r.t ? '已到 ' + fmtTime(r.t) : '未到'}${deptOf(r.p) ? '，' + deptOf(r.p) : ''}`"
            >
              <span
                class="grid size-5 shrink-0 place-items-center rounded border transition-colors"
                :class="r.t ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-background text-transparent'"
                role="checkbox"
                :aria-checked="!!r.t"
              >
                <Check class="size-3.5" />
              </span>
              <span class="truncate text-[16px] font-medium" :class="r.t ? 'text-[var(--status-ok-text)]' : 'text-foreground'">
                {{ r.p.name }}
              </span>
              <span v-if="r.p.rankCode || deptOf(r.p)" class="truncate text-xs text-muted-foreground">
                {{ [r.p.rankCode, deptOf(r.p)].filter(Boolean).join(' · ') }}
              </span>
              <span class="ml-auto shrink-0 text-xs font-medium text-[var(--status-ok-text)] tabular-nums">
                {{ r.t ? fmtTime(r.t) : '' }}
              </span>
            </div>

            <div v-if="list.more" class="py-2.5 text-center text-xs text-muted-foreground">
              还有 {{ list.more }} 人未显示，请继续输入缩小范围
            </div>
            <div v-if="!session.people.length" class="px-6 py-10 text-center text-muted-foreground">
              <div class="text-sm font-medium text-foreground">当前签到表还没有名单</div>
              <div class="mt-1 text-xs">{{ store.people.length ? '点击上方「同步」从「名单与职级」拉取人员' : '请先到「名单与职级」导入人员' }}</div>
            </div>
            <div v-else-if="!list.rows.length" class="px-6 py-10 text-center text-muted-foreground">
              <template v-if="list.kind === 'search'">
                <div class="text-sm font-medium text-foreground">未找到「{{ q.trim() }}」</div>
                <div class="mt-1 text-xs">可输入姓氏首字母、全拼、汉字或部门名称</div>
              </template>
              <template v-else>
                <div class="text-sm font-medium text-foreground">暂无签到记录</div>
                <div class="mt-1 text-xs">在上方输入参会人姓名首字母，按回车或点击列表即可完成签到</div>
              </template>
            </div>
          </div>

          <div class="border-t px-4 py-2 text-xs text-muted-foreground">
            <b class="font-medium text-foreground">↑↓</b> 选择　
            <b class="font-medium text-foreground">Enter</b> 签到　
            <b class="font-medium text-foreground">1-9</b> 快捷签到　
            <b class="font-medium text-foreground">Esc</b> 清空　
            <b class="font-medium text-foreground">{{ IS_MAC ? '⌘' : 'Ctrl+' }}Z</b> 撤销
          </div>
        </Card>

        <!-- 右侧实时统计卡片 -->
        <Card class="flex min-h-0 flex-col gap-0 overflow-hidden py-0">
          <CardContent class="flex min-h-0 flex-1 flex-col p-4">
            <h3 class="mb-3 text-[15px] font-semibold">实时签到统计</h3>
            <div class="grid grid-cols-3 gap-2">
              <div class="rounded-lg bg-muted/60 px-3 py-2.5">
                <div class="text-2xl font-semibold leading-tight tabular-nums">{{ summary?.total ?? 0 }}</div>
                <div class="mt-0.5 text-xs text-muted-foreground">应到</div>
              </div>
              <div class="rounded-lg px-3 py-2.5" style="background:var(--status-ok-bg)">
                <div class="text-2xl font-semibold leading-tight tabular-nums" style="color:var(--status-ok-text)">{{ summary?.arrived ?? 0 }}</div>
                <div class="mt-0.5 text-xs text-muted-foreground">已到</div>
              </div>
              <div class="rounded-lg px-3 py-2.5" style="background:var(--status-warn-bg)">
                <div class="text-2xl font-semibold leading-tight tabular-nums" style="color:var(--status-warn-text)">{{ summary?.absent ?? 0 }}</div>
                <div class="mt-0.5 text-xs text-muted-foreground">未到</div>
              </div>
            </div>

            <div class="mt-3.5 h-2 overflow-hidden rounded-full bg-secondary">
              <div class="h-full rounded-full bg-primary transition-all duration-300" :style="{ width: (rate * 100).toFixed(1) + '%' }" />
            </div>
            <div class="mt-1.5 flex justify-between text-xs text-muted-foreground tabular-nums">
              <span>{{ summary?.total ? `签到率 ${(rate * 100).toFixed(1)}%` : '暂无名单' }}</span>
              <span v-if="summary?.total">{{ summary.arrived }} / {{ summary.total }}</span>
            </div>

            <div class="mb-1 mt-4 flex justify-between px-2 text-xs text-muted-foreground">
              <span>按部门 / 单位筛选</span>
              <span>已到 / 应到</span>
            </div>
            <div id="ck-depts" class="min-h-0 flex-1 space-y-0.5 overflow-y-auto pb-2">
              <button
                v-for="(d, i) in summary?.byDept ?? []"
                :key="i"
                type="button"
                class="ck-dept grid h-10 w-full cursor-pointer grid-cols-[minmax(0,1fr)_48px_68px] items-center gap-2 rounded-md px-2 text-left text-[13px] transition-colors hover:bg-muted/70"
                :data-i="i"
                :class="{ active: deptIdx === i }"
                @click="toggleDept(i)"
              >
                <span class="truncate" :class="!d.name ? 'italic text-muted-foreground' : ''">
                  {{ d.name || '未填写部门 / 单位' }}
                </span>
                <span class="text-right text-xs text-muted-foreground tabular-nums">
                  <b class="font-semibold text-foreground">{{ d.arrived }}</b>/{{ d.total }}
                </span>
                <span class="h-1.5 overflow-hidden rounded-full bg-secondary">
                  <span
                    class="block h-full rounded-full bg-primary transition-all duration-300"
                    :style="{ width: (d.total ? d.arrived / d.total * 100 : 0).toFixed(1) + '%' }"
                  />
                </span>
              </button>
              <div v-if="!summary?.byDept.length" class="py-8 text-center text-xs text-muted-foreground">名单为空</div>
            </div>
          </CardContent>
        </Card>
      </div>

      <!-- 签到明细视图 -->
      <CheckinRoster v-show="view === 'roster'" :session="session" @toggle="id => togglePerson(id, false, false)" />

      <CheckinManageDialog
        v-model:open="manageOpen"
        :diff="rosterDiff ?? undefined"
        @create="createSession()"
        @rename="renameSession"
        @sync="syncRoster"
        @delete="deleteSession"
      />
    </template>
  </div>
</template>
