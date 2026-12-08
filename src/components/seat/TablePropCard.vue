<script setup lang="ts">
import { computed, inject } from 'vue'
import { FlipHorizontal2, RotateCw, Trash2 } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { KIND_NAME } from '@/constants'
import { useAppStore } from '@/store'
import { clamp } from '@/utils/misc'
import { tableGeom } from '@/utils/venue'
import type { SeatApi } from './seat-api'

const store = useAppStore()
const seatApi = inject<SeatApi>('seatApi')!

const t = computed(() => store.venue.tables.find(x => x.id === store.venue.sel))

function upd() {
  const tb = t.value
  if (!tb) return
  const long = tb.kind === 'long'
  tb.seatsA = clamp(tb.seatsA || 0, long ? 0 : tb.kind === 'round' ? 4 : 3, 50)
  if (long) {
    tb.seatsB = clamp(tb.seatsB || 0, 0, 50)
    tb.seatsL = clamp(tb.seatsL ?? 0, 0, 50)
    tb.seatsR = clamp(tb.seatsR ?? 0, 0, 50)
  }
  const keep = new Set(tableGeom(tb).seats.map(s => s.key))
  for (const k in store.venue.assign) if (k.startsWith(tb.id + ':') && !keep.has(k)) delete store.venue.assign[k]
  store.venue.disabled = store.venue.disabled.filter(k => !k.startsWith(tb.id + ':') || keep.has(k))
  store.save(); seatApi.renderSeat()
}
function rotate() { const tb = t.value!; tb.rot = (tb.rot + 90) % 360; store.save(); seatApi.renderSeat() }
function flip() { const tb = t.value!; tb.flip = !tb.flip; store.save(); seatApi.renderSeat() }
</script>

<template>
  <div v-if="!t" class="text-[13px] text-muted-foreground">点击画布中的桌子以调整座位数与朝向。</div>
  <div v-else class="space-y-3 text-[13px]">
    <div class="font-medium text-foreground">{{ KIND_NAME[t.kind] }} #{{ t.no }}</div>
    <div class="grid grid-cols-2 gap-2">
      <template v-if="t.kind === 'long'">
        <Label class="flex items-center justify-between gap-1 text-xs">上侧
          <Input type="number" min="0" max="50" v-model.number="t.seatsA" class="h-7 w-14 tabular-nums" @change="upd" /></Label>
        <Label class="flex items-center justify-between gap-1 text-xs">下侧
          <Input type="number" min="0" max="50" v-model.number="t.seatsB" class="h-7 w-14 tabular-nums" @change="upd" /></Label>
        <Label class="flex items-center justify-between gap-1 text-xs">左端
          <Input type="number" min="0" max="50" :model-value="t.seatsL ?? t.seatsE ?? 0" class="h-7 w-14 tabular-nums"
            @update:model-value="v => { if (t) t.seatsL = Number(v) }" @change="upd" /></Label>
        <Label class="flex items-center justify-between gap-1 text-xs">右端
          <Input type="number" min="0" max="50" :model-value="t.seatsR ?? t.seatsE ?? 0" class="h-7 w-14 tabular-nums"
            @update:model-value="v => { if (t) t.seatsR = Number(v) }" @change="upd" /></Label>
      </template>
      <Label v-else class="col-span-2 flex items-center justify-between gap-2 text-xs">座位数
        <Input type="number" :min="t.kind === 'round' ? 4 : 3" max="50" v-model.number="t.seatsA" class="h-7 w-20 tabular-nums" @change="upd" /></Label>
    </div>
    <div class="flex flex-wrap gap-1.5">
      <Button size="sm" variant="outline" class="h-7 text-xs" @click="rotate">
        <RotateCw class="size-3.5" />
        <span>旋转 {{ t.rot }}°</span>
      </Button>
      <Button size="sm" variant="outline" class="h-7 text-xs" @click="flip">
        <FlipHorizontal2 class="size-3.5" />
        <span>翻转{{ t.flip ? '（开）' : '' }}</span>
      </Button>
      <Button size="sm" variant="destructive" class="h-7 text-xs" @click="seatApi.delTable(t.id)">
        <Trash2 class="size-3.5" />
        <span>删除</span>
      </Button>
    </div>
  </div>
</template>
