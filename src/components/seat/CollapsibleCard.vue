<script setup lang="ts">
import { ref } from 'vue'
import { ChevronDown } from '@lucide/vue'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { COLLAPSED_KEY } from '@/constants'

const props = defineProps<{ col: string; title: string }>()

function loadCollapsed(): string[] {
  try { return JSON.parse(localStorage.getItem(COLLAPSED_KEY) || '') || [] } catch { return [] }
}
const open = ref(!loadCollapsed().includes(props.col))

function onOpenChange(val: boolean) {
  open.value = val
  const cur = loadCollapsed()
  try {
    localStorage.setItem(COLLAPSED_KEY, JSON.stringify(val ? cur.filter(x => x !== props.col) : [...new Set([...cur, props.col])]))
  } catch { /* 忽略 */ }
}
</script>

<template>
  <Collapsible :open="open" @update:open="onOpenChange">
    <Card class="collapsible" :data-col="col">
      <CardHeader class="py-3">
        <CardTitle class="flex items-center gap-1.5 text-sm font-semibold">
          <CollapsibleTrigger class="flex flex-1 cursor-pointer items-center text-left outline-none">
            <span>{{ title }}</span>
          </CollapsibleTrigger>
          <slot name="title-right" />
          <CollapsibleTrigger class="inline-flex cursor-pointer items-center justify-center rounded p-0.5 text-muted-foreground hover:text-foreground outline-none" :aria-label="`展开或折叠 ${title}`">
            <ChevronDown class="size-4 transition-transform" :class="{ '-rotate-90': !open }" />
          </CollapsibleTrigger>
        </CardTitle>
      </CardHeader>
      <CollapsibleContent>
        <CardContent class="pt-0">
          <slot />
        </CardContent>
      </CollapsibleContent>
    </Card>
  </Collapsible>
</template>
