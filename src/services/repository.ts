/**
 * 数据仓储抽象层（Repository Pattern）
 *
 * 当前阶段默认使用 LocalStorageRepository 实现离线即开即用；
 * 后续后端（Spring Boot / FastAPI / Node）与人大金仓数据库上线后，
 * 只需设置环境变量 VITE_DATA_SOURCE=api 与 VITE_API_BASE_URL 即可无缝切换。
 */

import { CHECKIN_KEY, DEFAULT_RANKS, LS_KEY, RANKS_KEY, VENUES_KEY } from '../constants'
import type { BannersState, CheckinState, Person, RankItem, SignConfig, VenueLibItem, VenueState } from '../types'
import {
  API_ENDPOINTS,
  fromRankDictDTO,
  fromVenueTemplateDTO,
  toParticipantDTO,
  toRankDictDTO,
  toVenueTemplateDTO,
  type ApiResponse,
  type RankDictDTO,
  type VenueTemplateDTO,
} from './contracts'

export interface WorkspaceSnapshot {
  meetingId: string
  people: Person[]
  sign: SignConfig
  venue: VenueState
  banners: BannersState
  nextPid: number
}

export interface MeetingDataRepository {
  readonly mode: 'local' | 'api'
  loadRanks(): Promise<RankItem[]>
  saveRanks(ranks: RankItem[]): Promise<void>
  loadVenues(): Promise<VenueLibItem[]>
  saveVenues(list: VenueLibItem[]): Promise<void>
  loadCheckin(): Promise<CheckinState | null>
  saveCheckin(state: CheckinState): Promise<void>
  syncParticipants(meetingId: string, people: Person[]): Promise<void>
}

/* ================= 本地存储实现（当前默认） ================= */

export class LocalStorageRepository implements MeetingDataRepository {
  readonly mode = 'local' as const

  async loadRanks(): Promise<RankItem[]> {
    try {
      const raw = localStorage.getItem(RANKS_KEY)
      if (!raw) return DEFAULT_RANKS.map(r => ({ ...r }))
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed) && parsed.length) return parsed
    } catch { /* ignore */ }
    return DEFAULT_RANKS.map(r => ({ ...r }))
  }

  async saveRanks(ranks: RankItem[]): Promise<void> {
    try {
      localStorage.setItem(RANKS_KEY, JSON.stringify(ranks))
    } catch { /* ignore */ }
  }

  async loadVenues(): Promise<VenueLibItem[]> {
    try {
      return JSON.parse(localStorage.getItem(VENUES_KEY) || '') || []
    } catch {
      return []
    }
  }

  async saveVenues(list: VenueLibItem[]): Promise<void> {
    try {
      localStorage.setItem(VENUES_KEY, JSON.stringify(list))
    } catch { /* ignore */ }
  }

  async loadCheckin(): Promise<CheckinState | null> {
    try {
      const raw = localStorage.getItem(CHECKIN_KEY)
      return raw ? JSON.parse(raw) : null
    } catch {
      return null
    }
  }

  async saveCheckin(state: CheckinState): Promise<void> {
    try {
      localStorage.setItem(CHECKIN_KEY, JSON.stringify(state))
    } catch { /* ignore */ }
  }

  async syncParticipants(_meetingId: string, _people: Person[]): Promise<void> {
    // 本地模式下由 Pinia store.save() 统一写入 LS_KEY，此处保持幂等空操作
    void LS_KEY
  }
}

/* ================= 远端 HTTP API 实现（预留对接后端 + 人大金仓） ================= */

export class HttpApiRepository implements MeetingDataRepository {
  readonly mode = 'api' as const
  private readonly baseUrl: string

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, '')
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers || {}),
      },
      ...init,
    })
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${res.statusText}`)
    }
    const payload = (await res.json()) as ApiResponse<T>
    if (payload.code !== 0) {
      throw new Error(payload.message || `业务请求失败（code=${payload.code}）`)
    }
    return payload.data
  }

  async loadRanks(): Promise<RankItem[]> {
    const list = await this.request<RankDictDTO[]>(API_ENDPOINTS.ranks.list)
    return list.map(fromRankDictDTO)
  }

  async saveRanks(ranks: RankItem[]): Promise<void> {
    await this.request<null>(API_ENDPOINTS.ranks.batchSave, {
      method: 'PUT',
      body: JSON.stringify({ items: ranks.map(toRankDictDTO) }),
    })
  }

  async loadVenues(): Promise<VenueLibItem[]> {
    const list = await this.request<VenueTemplateDTO[]>(API_ENDPOINTS.venues.list)
    return list.map(fromVenueTemplateDTO)
  }

  async saveVenues(list: VenueLibItem[]): Promise<void> {
    await this.request<null>(API_ENDPOINTS.venues.list, {
      method: 'PUT',
      body: JSON.stringify({ items: list.map(toVenueTemplateDTO) }),
    })
  }

  async loadCheckin(): Promise<CheckinState | null> {
    return null
  }

  async saveCheckin(_state: CheckinState): Promise<void> {
    // 对接后端时按 sessionId 增量提交签到记录
  }

  async syncParticipants(meetingId: string, people: Person[]): Promise<void> {
    await this.request<null>(API_ENDPOINTS.participants.batchImport(meetingId), {
      method: 'PUT',
      body: JSON.stringify({
        meeting_id: meetingId,
        participants: people.map((p, idx) => toParticipantDTO(p, meetingId, idx)),
      }),
    })
  }
}

export function createRepository(): MeetingDataRepository {
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
  if (env?.VITE_DATA_SOURCE === 'api' && env.VITE_API_BASE_URL) {
    return new HttpApiRepository(env.VITE_API_BASE_URL)
  }
  return new LocalStorageRepository()
}

export const meetingRepository = createRepository()
