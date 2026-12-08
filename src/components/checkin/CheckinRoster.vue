<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Check, Printer } from '@lucide/vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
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
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { CheckinPerson, CheckinSession } from '@/types'
import { deptOf, fmtStamp, fmtTime, statsOf } from '@/utils/checkin'
import { esc } from '@/utils/misc'
import { setPageStyle } from '@/utils/page-style'

const props = defineProps<{ session: CheckinSession }>()
const emit = defineEmits<{ (e: 'toggle', id: string): void }>()

const ALL = '__all__'
const NONE = '__none__'
const keyOf = (p: CheckinPerson) => deptOf(p) || NONE
const status = ref<'all' | 'absent' | 'arrived'>('all')
const dept = ref<string>(ALL)

const deptList = computed(() => {
  const seen = new Set<string>(), out: string[] = []
  for (const p of props.session.people) {
    const d = deptOf(p)
    if (d && !seen.has(d)) { seen.add(d); out.push(d) }
  }
  return out
})
const hasNone = computed(() => props.session.people.some(p => !deptOf(p)))

const counts = computed(() => {
  const s = props.session
  const inDept = dept.value !== ALL ? s.people.filter(p => keyOf(p) === dept.value) : s.people
  let arrived = 0
  for (const p of inDept) if (s.checks[p.id]) arrived++
  return { total: inDept.length, arrived, absent: inDept.length - arrived }
})

interface RRow { p: CheckinPerson; t: string }
const groups = computed(() => {
  const s = props.session
  const inDept = dept.value !== ALL ? s.people.filter(p => keyOf(p) === dept.value) : s.people
  const test = status.value === 'arrived' ? (t: string) => !!t : status.value === 'absent' ? (t: string) => !t : () => true
  const tot = new Map<string, [number, number]>()
  for (const p of inDept) {
    const dk = deptOf(p)
    const e = tot.get(dk) || [0, 0]
    e[0]++
    if (s.checks[p.id]) e[1]++
    tot.set(dk, e)
  }
  const out: { name: string; total: number; arrived: number; start: number; rows: RRow[] }[] = []
  const byName = new Map<string, (typeof out)[number]>()
  for (const p of inDept) {
    const t = s.checks[p.id] || ''
    if (!test(t)) continue
    const dk = deptOf(p)
    let g = byName.get(dk)
    if (!g) {
      const [total, arrived] = tot.get(dk)!
      g = { name: dk, total, arrived, start: 0, rows: [] }
      byName.set(dk, g); out.push(g)
    }
    g.rows.push({ p, t })
  }
  let n = 1
  for (const g of out) { g.start = n; n += g.rows.length }
  return out
})
const rowCount = computed(() => groups.value.reduce((n, g) => n + g.rows.length, 0))

watch(() => props.session.id, () => { status.value = 'all'; dept.value = ALL })

function printRoster() {
  const s = props.session
  if (!s.people.length) { toast.warning('名单为空'); return }
  const inDept = dept.value !== ALL ? s.people.filter(p => keyOf(p) === dept.value) : s.people
  const test = status.value === 'arrived' ? (t?: string) => !!t : status.value === 'absent' ? (t?: string) => !t : () => true
  let rows = '', n = 0
  for (const p of inDept) {
    const t = s.checks[p.id]
    if (!test(t)) continue
    n++
    rows += `<tr><td>${n}</td><td>${esc(deptOf(p))}</td><td>${esc(p.rankCode || '')}</td><td>${esc(p.name)}</td><td>${t ? '已到' : '未到'}</td><td>${t ? fmtTime(t) : ''}</td></tr>`
  }
  const st = statsOf(s.people, s.checks)
  const scope = (dept.value === NONE ? '部门：（未填写）' : dept.value !== ALL ? `部门：${esc(dept.value)}` : '全部部门')
    + '，' + (status.value === 'all' ? '全部人员' : status.value === 'arrived' ? '仅已到' : '仅未到')
  document.getElementById('print-area')!.innerHTML = `<div class="ck-print"><h1>${esc(s.title)}</h1>`
    + `<div class="p-meta">应到 ${st.total} 人　已到 ${st.arrived} 人　未到 ${st.absent} 人　　打印范围：${scope}（${n} 人）　　打印时间：${fmtStamp(new Date().toISOString())}</div>`
    + '<table><thead><tr><th style="width:7%">序号</th><th style="width:26%">部门 / 单位</th><th style="width:11%">职级</th><th style="width:18%">姓名</th>'
    + '<th style="width:13%">签到状态</th><th style="width:25%">签到时间</th></tr></thead>'
    + `<tbody>${rows}</tbody></table></div>`
  setPageStyle('@page{size:A4 portrait;margin:14mm}')
  document.body.classList.remove('print-sign', 'print-seat')
  document.body.classList.add('print-checkin')
  window.print()
}
</script>

<template>
  <Card class="gap-0 overflow-hidden py-0">
    <CardContent class="flex flex-wrap items-center gap-3 border-b py-3">
      <Tabs :model-value="status" @update:model-value="v => { status = String(v) as 'all' | 'absent' | 'arrived' }">
        <TabsList class="h-8">
          <TabsTrigger data-status="all" value="all" class="h-6 px-3 text-xs tabular-nums">全部 {{ counts.total }}</TabsTrigger>
          <TabsTrigger data-status="absent" value="absent" class="h-6 px-3 text-xs tabular-nums">未到 {{ counts.absent }}</TabsTrigger>
          <TabsTrigger data-status="arrived" value="arrived" class="h-6 px-3 text-xs tabular-nums">已到 {{ counts.arrived }}</TabsTrigger>
        </TabsList>
      </Tabs>

      <Select :model-value="dept" @update:model-value="v => { dept = String(v || ALL) }">
        <SelectTrigger id="ck-roster-dept" aria-label="按部门筛选" class="h-8 w-[220px] text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem :value="ALL">全部部门 / 单位</SelectItem>
          <SelectItem v-if="hasNone" :value="NONE">（未填写部门 / 单位）</SelectItem>
          <SelectItem v-for="d in deptList" :key="d" :value="d">{{ d }}</SelectItem>
        </SelectContent>
      </Select>

      <span class="ml-auto text-xs text-muted-foreground">点击任意行即可切换签到状态</span>
      <Button id="ck-print" size="sm" @click="printRoster">
        <Printer class="size-3.5" />
        <span>打印签到表</span>
      </Button>
    </CardContent>

    <Table id="ck-roster">
      <TableHeader>
        <TableRow class="bg-muted/50 text-xs">
          <TableHead class="w-[54px] pl-6"></TableHead>
          <TableHead class="w-[64px]">序号</TableHead>
          <TableHead>姓名</TableHead>
          <TableHead class="w-[100px]">职级</TableHead>
          <TableHead class="w-[110px]">签到状态</TableHead>
          <TableHead class="w-[140px] pr-6">签到时间</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <template v-for="g in groups" :key="g.name">
          <TableRow class="bg-muted/35 hover:bg-muted/35">
            <TableCell colspan="6" class="px-6 py-2 text-[13px] font-semibold">
              {{ g.name || '（未填写部门 / 单位）' }}
              <span class="float-right font-normal text-muted-foreground tabular-nums">已到 {{ g.arrived }} / 应到 {{ g.total }}</span>
            </TableCell>
          </TableRow>
          <TableRow
            v-for="(r, i) in g.rows"
            :key="r.p.id"
            class="ck-rrow cursor-pointer select-none"
            :class="{ arrived: !!r.t }"
            :data-id="r.p.id"
            :aria-label="`${r.p.name}，${r.t ? '已到' : '未到'}`"
            @click="emit('toggle', r.p.id)"
          >
            <TableCell class="py-2.5 pl-6">
              <span
                class="grid size-5 place-items-center rounded border transition-colors"
                :class="r.t ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-background text-transparent'"
                role="checkbox"
                :aria-checked="!!r.t"
              >
                <Check class="size-3.5" />
              </span>
            </TableCell>
            <TableCell class="py-2.5 text-muted-foreground tabular-nums">{{ g.start + i }}</TableCell>
            <TableCell class="py-2.5 text-[15px] font-medium">{{ r.p.name }}</TableCell>
            <TableCell class="py-2.5 text-xs font-medium text-muted-foreground">{{ r.p.rankCode || '—' }}</TableCell>
            <TableCell class="py-2.5 text-xs font-medium" :class="r.t ? 'text-[var(--status-ok-text)]' : 'text-muted-foreground'">
              {{ r.t ? '已到' : '未到' }}
            </TableCell>
            <TableCell class="py-2.5 pr-6 text-xs tabular-nums" :class="r.t ? 'text-[var(--status-ok-text)]' : 'text-muted-foreground'">
              {{ r.t ? fmtTime(r.t) : '—' }}
            </TableCell>
          </TableRow>
        </template>
        <TableRow v-if="!rowCount">
          <TableCell colspan="6" class="px-6 py-10 text-center text-sm text-muted-foreground">没有符合条件的人员</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  </Card>
</template>
