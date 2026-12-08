import { buildBannerSpecTool } from './banner-tools'
import { computeCheckinSummaryTool } from './checkin-tools'
import { parseAndImportRosterTool, sortRosterByRankTool } from './roster-tools'
import { autoAssignSeatsTool } from './seat-tools'
import { generateTableSignsTool } from './sign-tools'
import type { MeetingToolDefinition, ToolExecutionResult } from './types'

/* 统一工具注册表：前端 UI 与未来智能体（MCP / Function Calling）共用此注册中心 */
export const MEETING_TOOLS: Record<string, MeetingToolDefinition<any, any>> = {
  [parseAndImportRosterTool.name]: parseAndImportRosterTool,
  [sortRosterByRankTool.name]: sortRosterByRankTool,
  [generateTableSignsTool.name]: generateTableSignsTool,
  [autoAssignSeatsTool.name]: autoAssignSeatsTool,
  [buildBannerSpecTool.name]: buildBannerSpecTool,
  [computeCheckinSummaryTool.name]: computeCheckinSummaryTool,
}

export function listToolSchemas() {
  return Object.values(MEETING_TOOLS).map(tool => ({
    name: tool.name,
    title: tool.title,
    category: tool.category,
    description: tool.description,
    inputSchema: tool.inputSchema,
  }))
}

export function invokeMeetingTool<TOutput = unknown>(name: string, input: unknown): ToolExecutionResult<TOutput> {
  const tool = MEETING_TOOLS[name]
  if (!tool) {
    return {
      ok: false,
      tool: name,
      error: `未找到名为「${name}」的工具`,
      summary: `未知工具：${name}`,
    }
  }
  return tool.execute(input) as ToolExecutionResult<TOutput>
}

export {
  parseAndImportRosterTool,
  sortRosterByRankTool,
  generateTableSignsTool,
  autoAssignSeatsTool,
  buildBannerSpecTool,
  computeCheckinSummaryTool,
}
