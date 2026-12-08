<script setup lang="ts">
import { computed, inject } from 'vue'
import { useAppStore } from '@/store'
import { getCanvasThemeColors } from '@/theme'
import { venueOrder } from '@/utils/venue'
import type { SeatApi } from './seat-api'

const store = useAppStore()
const seatApi = inject<SeatApi>('seatApi')!

const seatInfo = computed(() => {
  const order = venueOrder(store.venue)
  const map: Record<string, string> = {}
  for (const p of store.people) {
    const seatKey = Object.keys(store.venue.assign).find(k => store.venue.assign[k] === p.id)
    if (!seatKey) { map[p.id] = ''; continue }
    const t = store.venue.tables.find(x => x.id === seatKey.split(':')[0])
    if (!t) { map[p.id] = ''; continue }
    const o = order.find(x => x.key === seatKey)
    map[p.id] = `${t.no}号桌${o ? ' · ' + o.no + '号位' : ''}`
  }
  return map
})
const assigned = computed(() => new Set(Object.values(store.venue.assign)))

function onClickChip(pid: string, chip: EventTarget | null) {
  const el = chip as HTMLElement | null
  const D = store.venue.disabled, sel = store.venue.selSeat
  if (sel && !D.includes(sel)) {
    for (const k in store.venue.assign) if (store.venue.assign[k] === pid) delete store.venue.assign[k]
    store.venue.assign[sel] = pid
    store.venue.selSeat = null
    store.save(); seatApi.renderSeat(); return
  }
  const target = venueOrder(store.venue).find(o => !store.venue.assign[o.key])
  if (!target) { el?.classList.add('flash'); setTimeout(() => el?.classList.remove('flash'), 600); return }
  for (const k in store.venue.assign) if (store.venue.assign[k] === pid) delete store.venue.assign[k]
  store.venue.assign[target.key] = pid
  store.save(); seatApi.renderSeat()
}

function onChipPointerdown(e: PointerEvent, pid: string, name: string) {
  e.preventDefault()
  let ghost: HTMLElement | null = null
  let moved = false
  const startX = e.clientX, startY = e.clientY
  const accent = getCanvasThemeColors().accent
  const mv = (ev: PointerEvent) => {
    if (!moved && Math.hypot(ev.clientX - startX, ev.clientY - startY) < 5) return
    moved = true
    if (!ghost) {
      ghost = document.createElement('div')
      ghost.textContent = name
      ghost.style.cssText = `position:fixed;z-index:99;padding:3px 10px;background:${accent};color:#fff;border-radius:6px;font-size:13px;pointer-events:none;box-shadow:0 4px 12px rgba(0,0,0,.15)`
      document.body.appendChild(ghost)
    }
    ghost.style.left = ev.clientX + 10 + 'px'
    ghost.style.top = ev.clientY - 8 + 'px'
    if (seatApi.inCanvas(ev.clientX, ev.clientY)) {
      const w = seatApi.worldFromClient(ev.clientX, ev.clientY)
      const hs = seatApi.hitSeatWorld(w.x, w.y)
      seatApi.setSelSeat(hs ? hs.s.key : null)
      seatApi.setDragGhost(hs ? w : null)
      seatApi.renderSeat()
    }
  }
  const up = (ev: PointerEvent) => {
    window.removeEventListener('pointermove', mv)
    window.removeEventListener('pointerup', up)
    ghost?.remove()
    seatApi.setDragGhost(null)
    if (!moved) return
    if (seatApi.inCanvas(ev.clientX, ev.clientY)) {
      const w = seatApi.worldFromClient(ev.clientX, ev.clientY)
      const hs = seatApi.hitSeatWorld(w.x, w.y)
      if (hs && !store.venue.disabled.includes(hs.s.key)) store.venue.assign[hs.s.key] = pid
    }
    store.save(); seatApi.renderSeat()
  }
  window.addEventListener('pointermove', mv)
  window.addEventListener('pointerup', up)
}
</script>

<template>
  <div id="seat-people" class="plist flex flex-col gap-1.5">
    <button
      v-for="p in store.people"
      :key="p.id"
      type="button"
      class="pchip flex w-full cursor-grab select-none items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-left text-[13px] transition-colors"
      :class="assigned.has(p.id) ? 'on' : 'hover:bg-muted/40'"
      :data-pid="p.id"
      @click="onClickChip(p.id, $event.currentTarget)"
      @pointerdown="onChipPointerdown($event, p.id, p.name)"
    >
      <span class="min-w-0 truncate">
        <span class="font-medium text-foreground">{{ p.name }}</span>
        <span v-if="p.rankCode || p.department" class="ml-1.5 text-xs text-muted-foreground">
          {{ [p.rankCode, p.department].filter(Boolean).join(' · ') }}
        </span>
      </span>
      <span v-if="seatInfo[p.id]" class="shrink-0 text-[11px] font-medium text-[var(--brand-text)] tabular-nums">
        {{ seatInfo[p.id] }}
      </span>
    </button>
    <span v-if="!store.people.length" class="text-[13px] text-muted-foreground">名单为空</span>
  </div>
</template>
