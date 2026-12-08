/**
 * 面向智能体（MCP / Function Calling / 后端 Agent）的标准工具协议定义
 * 前端界面与未来智能体共用同一套纯业务工具函数和 JSON Schema 契约。
 */

export interface JsonSchemaProperty {
  type: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object'
  description: string
  enum?: string[]
  items?: JsonSchemaProperty | Record<string, unknown>
  properties?: Record<string, JsonSchemaProperty>
  required?: string[]
  default?: unknown
}

export interface ToolJsonSchema {
  type: 'object'
  properties: Record<string, JsonSchemaProperty>
  required?: string[]
}

export interface ToolExecutionResult<TOutput> {
  ok: boolean
  tool: string
  data?: TOutput
  error?: string
  summary: string
}

export interface MeetingToolDefinition<TInput = unknown, TOutput = unknown> {
  name: string
  title: string
  category: 'roster' | 'sign' | 'seat' | 'banner' | 'checkin'
  description: string
  inputSchema: ToolJsonSchema
  execute: (input: TInput) => ToolExecutionResult<TOutput>
}
