/**
 * 前后端标准数据契约（面向后续后端服务 + 人大金仓 KingbaseES 数据库）
 *
 * 约定：
 * 1. 所有接口统一返回 ApiResponse<T> 信封结构
 * 2. 后端 / 数据库字段采用 snake_case（对齐人大金仓 PostgreSQL 风格字段命名）
 * 3. 前端领域模型采用 camelCase，通过本文件提供的 Mapper 进行双向转换
 */

import type {
  Banner,
  CheckinSession,
  Person,
  RankItem,
  SignConfig,
  VenueLibItem,
  VenueState,
  VTable,
} from '../types'

/* ================= 通用接口协议 ================= */

export interface ApiResponse<T> {
  code: number       // 0 表示成功，非 0 为业务错误码
  message: string
  data: T
  requestId?: string
  timestamp: string  // ISO-8601
}

export interface PageQuery {
  page: number
  pageSize: number
  keyword?: string
  department?: string
  rankCode?: string
}

export interface PageResult<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

/* ================= REST 端点契约 ================= */

export const API_ENDPOINTS = {
  // 职级字典（人大金仓表：sys_rank_dict）
  ranks: {
    list: '/api/v1/ranks',
    batchSave: '/api/v1/ranks/batch',
  },
  // 会议主表（人大金仓表：mt_meeting）
  meetings: {
    list: '/api/v1/meetings',
    detail: (meetingId: string) => `/api/v1/meetings/${encodeURIComponent(meetingId)}`,
    workspace: (meetingId: string) => `/api/v1/meetings/${encodeURIComponent(meetingId)}/workspace`,
  },
  // 参会人员（人大金仓表：mt_participant）
  participants: {
    list: (meetingId: string) => `/api/v1/meetings/${encodeURIComponent(meetingId)}/participants`,
    batchImport: (meetingId: string) => `/api/v1/meetings/${encodeURIComponent(meetingId)}/participants/import`,
    sortByRank: (meetingId: string) => `/api/v1/meetings/${encodeURIComponent(meetingId)}/participants/sort`,
  },
  // 会议室模板库（人大金仓表：mt_venue_template）
  venues: {
    list: '/api/v1/venue-templates',
    item: (venueId: string) => `/api/v1/venue-templates/${encodeURIComponent(venueId)}`,
  },
  // 排座（人大金仓表：mt_seat_assignment）
  seats: {
    saveLayout: (meetingId: string) => `/api/v1/meetings/${encodeURIComponent(meetingId)}/seats/layout`,
    autoAssign: (meetingId: string) => `/api/v1/meetings/${encodeURIComponent(meetingId)}/seats/auto-assign`,
  },
  // 会标（人大金仓表：mt_banner）
  banners: {
    list: (meetingId: string) => `/api/v1/meetings/${encodeURIComponent(meetingId)}/banners`,
  },
  // 签到（人大金仓表：mt_checkin_session / mt_checkin_record）
  checkins: {
    sessions: (meetingId: string) => `/api/v1/meetings/${encodeURIComponent(meetingId)}/checkin-sessions`,
    toggleCheckin: (sessionId: string, participantId: string) =>
      `/api/v1/checkin-sessions/${encodeURIComponent(sessionId)}/records/${encodeURIComponent(participantId)}`,
  },
  // 智能体工具网关（预留 MCP / Function Calling 后端代理入口）
  agentTools: {
    schemas: '/api/v1/agent/tools',
    invoke: (toolName: string) => `/api/v1/agent/tools/${encodeURIComponent(toolName)}/invoke`,
  },
} as const

/* ================= 人大金仓表对应 DTO（snake_case） ================= */

export interface RankDictDTO {
  rank_code: string
  rank_name: string
  rank_group: string
  sort_weight: number
  description: string | null
  updated_at?: string
}

export interface ParticipantDTO {
  id: string
  meeting_id: string
  person_name: string
  rank_code: string | null
  department_name: string | null
  display_title: string | null
  sort_order: number
  created_at?: string
  updated_at?: string
}

export interface VenueTemplateDTO {
  id: string
  venue_name: string
  show_protocol_no: boolean
  tables_json: VTable[]
  updated_at: string
}

export interface BannerDTO {
  id: string
  meeting_id: string
  title_text: string
  meeting_date: string
  bg_color: string
  fg_color: string
  config_json: Omit<Banner, 'id' | 'title' | 'date' | 'bg' | 'fg'>
  sort_order: number
}

export interface CheckinSessionDTO {
  id: string
  meeting_id: string
  session_title: string
  created_at: string
  roster_snapshot_json: CheckinSession['people']
  records: { participant_id: string; checked_in_at: string }[]
}

export interface MeetingWorkspaceDTO {
  meeting_id: string
  meeting_title: string
  ranks: RankDictDTO[]
  participants: ParticipantDTO[]
  sign_config: SignConfig
  venue_state: VenueState
  banners: BannerDTO[]
  banner_ratio: string
  banner_selected_idx: number
  updated_at: string
}

/* ================= 双向映射器（Frontend <-> KingbaseES DTO） ================= */

export function toRankDictDTO(r: RankItem): RankDictDTO {
  return {
    rank_code: r.code,
    rank_name: r.name,
    rank_group: r.group,
    sort_weight: r.weight,
    description: r.description ?? null,
  }
}

export function fromRankDictDTO(d: RankDictDTO): RankItem {
  return {
    code: d.rank_code,
    name: d.rank_name,
    group: d.rank_group,
    weight: d.sort_weight,
    description: d.description ?? undefined,
  }
}

export function toParticipantDTO(p: Person, meetingId: string, index: number): ParticipantDTO {
  return {
    id: p.id,
    meeting_id: meetingId,
    person_name: p.name,
    rank_code: p.rankCode || null,
    department_name: p.department || null,
    display_title: p.title || null,
    sort_order: p.sortOrder ?? index + 1,
  }
}

export function fromParticipantDTO(d: ParticipantDTO): Person {
  return {
    id: d.id,
    name: d.person_name,
    rankCode: d.rank_code ?? '',
    department: d.department_name ?? '',
    title: d.display_title ?? '',
    sortOrder: d.sort_order,
  }
}

export function toVenueTemplateDTO(v: VenueLibItem): VenueTemplateDTO {
  return {
    id: v.id,
    venue_name: v.name,
    show_protocol_no: v.showNo !== false,
    tables_json: v.tables,
    updated_at: new Date(v.savedAt || Date.now()).toISOString(),
  }
}

export function fromVenueTemplateDTO(d: VenueTemplateDTO): VenueLibItem {
  return {
    id: d.id,
    name: d.venue_name,
    showNo: d.show_protocol_no,
    tables: d.tables_json,
    savedAt: Date.parse(d.updated_at) || Date.now(),
  }
}

export function toCheckinSessionDTO(s: CheckinSession, meetingId: string): CheckinSessionDTO {
  return {
    id: s.id,
    meeting_id: meetingId,
    session_title: s.title,
    created_at: s.createdAt,
    roster_snapshot_json: s.people,
    records: Object.entries(s.checks).map(([participant_id, checked_in_at]) => ({
      participant_id,
      checked_in_at,
    })),
  }
}

export function fromCheckinSessionDTO(d: CheckinSessionDTO): CheckinSession {
  const checks: Record<string, string> = {}
  for (const r of d.records || []) {
    checks[r.participant_id] = r.checked_in_at
  }
  return {
    id: d.id,
    title: d.session_title,
    createdAt: d.created_at,
    people: d.roster_snapshot_json || [],
    checks,
  }
}
