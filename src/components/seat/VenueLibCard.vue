<script setup lang="ts">
import { computed, inject, nextTick, ref } from 'vue'
import { FolderOpen, Save, Trash2 } from '@lucide/vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { loadVenues, saveVenues, useAppStore } from '@/store'
import { confirmDialog } from '@/composables/useConfirm'
import type { SeatApi } from './seat-api'

const store = useAppStore()
const seatApi = inject<SeatApi>('seatApi')!
const venueName = ref('')
const libVersion = ref(0)
const lib = computed(() => { void libVersion.value; return loadVenues() })

function refreshLib() { libVersion.value++ }

async function saveVenue() {
  const name = venueName.value.trim()
  if (!name) { toast.warning('请先输入会议室名称'); return }
  if (!store.venue.tables.length) { toast.warning('当前画布没有桌子，先添加并摆好桌子再保存'); return }
  const list = loadVenues()
  const old = list.find(v => v.name === name)
  const snap = JSON.parse(JSON.stringify(store.venue.tables))
  if (old) {
    const ok = await confirmDialog('覆盖保存', `已有同名会议室「${name}」，用当前布局覆盖它？`)
    if (!ok) return
    old.tables = snap; old.showNo = store.venue.showNo; old.savedAt = Date.now()
  } else {
    list.push({ id: 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, tables: snap, showNo: store.venue.showNo, savedAt: Date.now() })
  }
  saveVenues(list); refreshLib(); venueName.value = ''
  toast.success(`已保存会议室「${name}」`)
}

async function onLibAction(act: 'load' | 'del', id: string) {
  const list = loadVenues()
  const v = list.find(x => x.id === id)
  if (!v) return
  if (act === 'del') {
    const ok = await confirmDialog('删除会议室', `删除会议室「${v.name}」？`, { danger: true })
    if (!ok) return
    saveVenues(list.filter(x => x.id !== id)); refreshLib()
    return
  }
  if (store.venue.tables.length || Object.keys(store.venue.assign).length) {
    const ok = await confirmDialog('载入会议室', `载入「${v.name}」将替换当前会场布局并清空排座（名单保留）。确定？`)
    if (!ok) return
  }
  store.venue.tables = JSON.parse(JSON.stringify(v.tables))
  store.venue.assign = {}
  store.venue.disabled = []
  store.venue.sel = null
  store.venue.selSeat = null
  store.venue.showNo = v.showNo !== false
  store.save()
  seatApi.renderSeat()
  nextTick(() => requestAnimationFrame(() => { seatApi.zoomFit(); store.save() }))
}
</script>

<template>
  <div class="space-y-2.5">
    <div class="flex items-center gap-1.5">
      <Input id="venue-name-input" v-model="venueName" placeholder="如：中粮广场三楼报告厅" class="h-8 flex-1 text-xs" />
      <Button id="btn-save-venue" size="sm" class="h-8 shrink-0 px-2.5 text-xs" @click="saveVenue">
        <Save class="size-3.5" />
        <span>保存</span>
      </Button>
    </div>
    <p class="m-0 text-xs text-muted-foreground">保存当前桌型布局为复用模板（不含名单与排座）。</p>
    <div>
      <template v-if="lib.length">
        <div v-for="v in lib" :key="v.id" class="flex items-center gap-1.5 border-t py-1.5 text-[13px] first:border-t-0">
          <span class="flex-1 truncate font-medium">{{ v.name }}</span>
          <span class="text-xs text-muted-foreground tabular-nums">{{ v.tables.length }}桌</span>
          <Button size="sm" variant="outline" class="h-6 px-2 text-xs" data-act="load" @click="onLibAction('load', v.id)">
            <FolderOpen class="size-3" />
            <span>载入</span>
          </Button>
          <Button size="sm" variant="ghost" class="size-6 p-0 text-muted-foreground hover:text-destructive" data-act="del" :aria-label="`删除 ${v.name}`" @click="onLibAction('del', v.id)">
            <Trash2 class="size-3" />
          </Button>
        </div>
      </template>
      <p v-else class="py-1 text-xs text-muted-foreground">尚无保存的会议室模板</p>
    </div>
  </div>
</template>
