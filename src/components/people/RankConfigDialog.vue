<script setup lang="ts">
import { ref, watch } from 'vue'
import { Plus, RotateCcw, Trash2 } from '@lucide/vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { DEFAULT_RANKS } from '@/constants'
import { useAppStore } from '@/store'
import type { RankItem } from '@/types'

const open = defineModel<boolean>('open', { default: false })
const store = useAppStore()
const draft = ref<RankItem[]>([])

watch(open, v => {
  if (v) draft.value = store.ranks.map(r => ({ ...r }))
})

function addRankRow() {
  const maxWeight = draft.value.reduce((m, r) => Math.max(m, r.weight), 0)
  draft.value.push({
    code: `F${draft.value.length + 1}`,
    name: '新增职级',
    group: 'F',
    weight: maxWeight + 10,
    description: '',
  })
}

function removeRankRow(index: number) {
  if (draft.value.length <= 1) {
    toast.warning('至少保留一个职级配置')
    return
  }
  draft.value.splice(index, 1)
}

function restoreDefaultRanks() {
  draft.value = DEFAULT_RANKS.map(r => ({ ...r }))
}

function saveChanges() {
  const cleaned: RankItem[] = []
  const seen = new Set<string>()
  for (const r of draft.value) {
    const code = r.code.trim().toUpperCase()
    const name = r.name.trim()
    if (!code || !name) {
      toast.warning('职级编码和名称不能为空')
      return
    }
    if (seen.has(code)) {
      toast.warning(`职级编码「${code}」重复，请修改`)
      return
    }
    seen.add(code)
    cleaned.push({
      code,
      name,
      group: (r.group.trim() || code.charAt(0) || 'E').toUpperCase(),
      weight: Number.isFinite(Number(r.weight)) ? Number(r.weight) : 100,
      description: r.description?.trim() || undefined,
    })
  }
  store.saveRanks(cleaned)
  open.value = false
  toast.success(`已保存 ${cleaned.length} 项职级字典（权重越小礼宾序越靠前）`)
}
</script>

<template>
  <Dialog :open="open" @update:open="v => (open = v)">
    <DialogContent id="rank-config-dialog" class="sm:max-w-[840px]">
      <DialogHeader>
        <DialogTitle>职级字典与排序权重配置</DialogTitle>
        <DialogDescription>
          采用 A/B/C/D/E 分级体系，排序权重数值越小，礼宾位次越靠前。后续对接人大金仓时将对应 sys_rank_dict 表。
        </DialogDescription>
      </DialogHeader>

      <div class="max-h-[55vh] overflow-y-auto rounded-md border">
        <Table>
          <TableHeader>
            <TableRow class="bg-muted/50">
              <TableHead class="w-[84px]">编码</TableHead>
              <TableHead class="w-[72px]">大类</TableHead>
              <TableHead class="w-[92px]">排序权重</TableHead>
              <TableHead class="min-w-[180px]">职级名称</TableHead>
              <TableHead class="min-w-[220px]">说明（可选）</TableHead>
              <TableHead class="w-[60px] text-center">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow v-for="(r, idx) in draft" :key="idx">
              <TableCell class="py-1.5">
                <Input v-model="r.code" class="h-8 font-mono text-xs uppercase" placeholder="A1" aria-label="职级编码" />
              </TableCell>
              <TableCell class="py-1.5">
                <Input v-model="r.group" class="h-8 font-mono text-xs uppercase" placeholder="A" aria-label="职级大类" />
              </TableCell>
              <TableCell class="py-1.5">
                <Input v-model.number="r.weight" type="number" class="h-8 tabular-nums text-xs" aria-label="排序权重" />
              </TableCell>
              <TableCell class="py-1.5">
                <Input v-model="r.name" class="h-8 text-xs" placeholder="如：部门正职" aria-label="职级名称" />
              </TableCell>
              <TableCell class="py-1.5">
                <Input v-model="r.description" class="h-8 text-xs" placeholder="岗位说明" aria-label="职级说明" />
              </TableCell>
              <TableCell class="py-1.5 text-center">
                <Button
                  variant="ghost"
                  size="sm"
                  class="size-7 p-0 text-muted-foreground hover:text-destructive"
                  :aria-label="`删除职级 ${r.code}`"
                  @click="removeRankRow(idx)"
                >
                  <Trash2 class="size-3.5" />
                </Button>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>

      <DialogFooter class="flex flex-wrap items-center justify-between gap-2 sm:justify-between">
        <div class="flex items-center gap-2">
          <Button variant="outline" size="sm" @click="addRankRow">
            <Plus class="size-3.5" />
            <span>新增职级</span>
          </Button>
          <Button variant="outline" size="sm" @click="restoreDefaultRanks">
            <RotateCcw class="size-3.5" />
            <span>恢复默认 A-E 体系</span>
          </Button>
        </div>
        <div class="flex items-center gap-2">
          <Button variant="outline" size="sm" @click="open = false">取消</Button>
          <Button id="btn-save-ranks" size="sm" @click="saveChanges">保存职级配置</Button>
        </div>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
