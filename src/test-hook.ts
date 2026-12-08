import type { useAppStore } from './store'
import { APP_VERSION, V } from './constants'
import { invokeMeetingTool, listToolSchemas } from './tools/registry'

/* 测试与智能体桥接钩子：保持 __MS__ 兼容，同时暴露标准 __MEETING_TOOLS__ 注册中心 */
declare global {
  interface Window {
    __MS__?: {
      store: ReturnType<typeof useAppStore>
      V: typeof V
      APP_VERSION: string
    }
    __MEETING_TOOLS__?: {
      listToolSchemas: typeof listToolSchemas
      invokeMeetingTool: typeof invokeMeetingTool
    }
  }
}

export function installTestHook(store: ReturnType<typeof useAppStore>) {
  window.__MS__ = { store, V, APP_VERSION }
  window.__MEETING_TOOLS__ = { listToolSchemas, invokeMeetingTool }
}
