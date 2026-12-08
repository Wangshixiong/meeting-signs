<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import { Toaster } from '@/components/ui/sonner'
import { useAppStore } from '@/store'
import { ensurePageStyle } from '@/utils/page-style'
import AppHeader from '@/components/layout/AppHeader.vue'
import GlobalConfirm from '@/components/layout/GlobalConfirm.vue'
import PeopleTab from '@/components/people/PeopleTab.vue'
import SignTab from '@/components/sign/SignTab.vue'
import SeatTab from '@/components/seat/SeatTab.vue'
import BannerTab from '@/components/banner/BannerTab.vue'
import BnFull from '@/components/banner/BnFull.vue'
import CheckinTab from '@/components/checkin/CheckinTab.vue'

const store = useAppStore()

store.load()
store.save()
ensurePageStyle()

function onKeydown(e: KeyboardEvent) {
  if (store.activeTab === 'checkin') return
  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'z') {
    const el = e.target as HTMLElement | null
    const tag = el?.tagName || ''
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable) return
    e.preventDefault()
    if (e.shiftKey) store.redo()
    else store.undo()
  }
}
function onAfterprint() {
  document.body.classList.remove('print-sign', 'print-seat', 'print-checkin')
}

onMounted(() => {
  document.addEventListener('keydown', onKeydown)
  window.addEventListener('afterprint', onAfterprint)
})
onUnmounted(() => {
  document.removeEventListener('keydown', onKeydown)
  window.removeEventListener('afterprint', onAfterprint)
})
</script>

<template>
  <div id="app-main" class="flex min-h-screen flex-col bg-muted/40">
    <AppHeader />
    <main class="mx-auto w-full max-w-6xl flex-1 p-5" :class="store.activeTab === 'seat' ? 'max-w-[1500px]' : ''">
      <section id="tab-list" v-show="store.activeTab === 'list'"><PeopleTab /></section>
      <section id="tab-sign" v-show="store.activeTab === 'sign'"><SignTab /></section>
      <section id="tab-seat" v-show="store.activeTab === 'seat'"><SeatTab /></section>
      <section id="tab-banner" v-show="store.activeTab === 'banner'"><BannerTab /></section>
      <section id="tab-checkin" v-show="store.activeTab === 'checkin'"><CheckinTab /></section>
    </main>
    <footer class="mt-auto border-t bg-background py-3 text-center text-xs text-muted-foreground">
      <span>中粮会务助手 · 内部会务工作台</span>
    </footer>
  </div>
  <div id="print-area"></div>
  <BnFull />
  <GlobalConfirm />
  <Toaster position="bottom-center" :duration="2500" rich-colors />
</template>
