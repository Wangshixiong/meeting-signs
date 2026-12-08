<script setup lang="ts">
import { ref } from 'vue'
import {
  ClipboardCheck,
  Download,
  LayoutGrid,
  Palette,
  Presentation,
  Printer,
  RotateCcw,
  Upload,
  Users,
} from '@lucide/vue'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { APP_NAME } from '@/constants'
import { useAppStore } from '@/store'
import { THEME_PRESETS, type ThemePresetKey } from '@/theme'
import { confirmDialog } from '@/composables/useConfirm'
import { exportBackup, importBackupFile } from '@/utils/backup'

const store = useAppStore()
const fileInput = ref<HTMLInputElement>()

const tabs = [
  { key: 'list', label: '名单与职级', icon: Users },
  { key: 'sign', label: '台签打印', icon: Printer },
  { key: 'seat', label: '座位示意图', icon: LayoutGrid },
  { key: 'banner', label: '会标大屏', icon: Presentation },
  { key: 'checkin', label: '会议签到', icon: ClipboardCheck },
] as const

const themeList = Object.values(THEME_PRESETS)

function onThemeChange(val: unknown) {
  const key = String(val || '') as ThemePresetKey
  if (key in THEME_PRESETS) store.setTheme(key)
}

function onImportFile(e: Event) {
  const input = e.target as HTMLInputElement
  const f = input.files?.[0]
  if (f) importBackupFile(f)
  input.value = ''
}

async function onReset() {
  const ok = await confirmDialog('恢复默认', '除名单与职级字典外的全部设置（台签样式、会场布局、排座结果、会标）将恢复默认，确定？')
  if (ok) store.restoreDefaults()
}
</script>

<template>
  <header class="border-b-2 border-[var(--header-accent)] bg-[var(--header-bg)] text-[var(--header-fg)]">
    <div class="mx-auto flex h-14 max-w-[1500px] items-center justify-between gap-6 px-4">
      <!-- Zone 1: 单行品牌标识 -->
      <div class="shrink-0 whitespace-nowrap text-[15px] font-semibold tracking-tight">
        {{ APP_NAME }}
      </div>

      <!-- Zone 2: 5 个核心模块导航 -->
      <nav aria-label="主导航" class="flex items-center gap-1 overflow-x-auto">
        <button
          v-for="t in tabs"
          :key="t.key"
          type="button"
          :data-tab="t.key"
          class="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-3 text-[13px] font-medium transition-colors"
          :class="store.activeTab === t.key
            ? 'bg-[var(--header-active-bg)] text-[var(--header-active-fg)] shadow-sm'
            : 'text-[var(--header-muted)] hover:bg-white/14 hover:text-[var(--header-fg)]'"
          @click="store.activeTab = t.key"
        >
          <component :is="t.icon" class="size-3.5 shrink-0" />
          <span>{{ t.label }}</span>
        </button>
      </nav>

      <!-- Zone 3: 主题切换与配置备份 -->
      <div class="flex shrink-0 items-center gap-1.5">
        <Select :model-value="store.themeKey" @update:model-value="onThemeChange">
          <SelectTrigger
            id="theme-select"
            aria-label="切换主题色"
            class="h-8 w-[142px] border-white/30 bg-white/12 text-xs font-medium text-white hover:bg-white/20 focus-visible:ring-white/40 [&_svg:not([class*='text-'])]:text-white [&_svg]:opacity-90"
          >
            <span class="flex items-center gap-1.5 whitespace-nowrap">
              <Palette class="size-3.5 shrink-0 text-white" />
              <SelectValue />
            </span>
          </SelectTrigger>
          <SelectContent align="end">
            <SelectItem v-for="th in themeList" :key="th.key" :value="th.key">
              <span class="flex items-center gap-2">
                <span class="inline-block size-2.5 rounded-sm" :style="{ background: th.swatch }" />
                <span>{{ th.name }}</span>
              </span>
            </SelectItem>
          </SelectContent>
        </Select>

        <Button
          id="btn-export-venue"
          variant="ghost"
          size="sm"
          class="h-8 whitespace-nowrap px-2.5 text-xs text-[var(--header-fg)] hover:bg-white/12 hover:text-[var(--header-fg)]"
          title="将职级字典、名单、会场布局、排座、会议室库与签到记录导出为 JSON 备份"
          @click="exportBackup()"
        >
          <Download class="size-3.5" />
          <span>导出备份</span>
        </Button>

        <Button
          id="btn-import-venue"
          variant="ghost"
          size="sm"
          class="h-8 whitespace-nowrap px-2.5 text-xs text-[var(--header-fg)] hover:bg-white/12 hover:text-[var(--header-fg)]"
          title="从 JSON 备份文件恢复会务数据"
          @click="fileInput?.click()"
        >
          <Upload class="size-3.5" />
          <span>导入备份</span>
        </Button>

        <Button
          id="btn-reset"
          variant="ghost"
          size="sm"
          class="h-8 whitespace-nowrap px-2.5 text-xs text-[var(--header-fg)] hover:bg-white/12 hover:text-[var(--header-fg)]"
          title="台签/座位/会标设置恢复默认（名单与职级保留）"
          @click="onReset"
        >
          <RotateCcw class="size-3.5" />
          <span>重置设置</span>
        </Button>

        <input ref="fileInput" type="file" id="venue-json-file" accept=".json,application/json" class="hidden" @change="onImportFile">
      </div>
    </div>
  </header>
</template>
