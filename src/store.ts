import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import { CHECKIN_KEY, DEFAULT_RANKS, LS_KEY, RANKS_KEY, VENUES_KEY } from './constants'
import { applyThemePreset, loadThemeKey, type ThemePresetKey } from './theme'
import type { Banner, BannersState, CheckinPerson, CheckinSession, CheckinState, Person, RankItem, SignConfig, VenueLibItem, VenueState } from './types'
import { normalizePerson } from './utils/people'

/* 首个会标 75/30 大字号，其余默认 32/24 */
export function defaultBanner(titleSize?: number, dateSize?: number): Banner {
  const t = new Date()
  return {
    id: 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    title: '中粮集团年度工作会议',
    date: `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`,
    bg: '#DE2910', fg: '#FFFF00', titleSize: titleSize || 32, dateSize: dateSize || 24,
    font: 'zhongsong', customFont: '', titleOff: 0, dateOff: 0, spacing: 0, lineH: 1.5, scaleX: 80,
    shadow: { color: '#000000', opacity: 60, angle: 45, dist: 8, blur: 3 },
  }
}

export function defaultSign(): SignConfig {
  return {
    mode: 'standard',
    perPage: 4,
    size: 0,
    font: 'xinwei',
    customFont: '',
    showTitle: false,
    subtitleSource: 'title_or_dept',
    bold: false,
    excluded: [],
  }
}

export function defaultVenue(): VenueState {
  return { tables: [], assign: {}, disabled: [], sel: null, selSeat: null, showNo: true, flipNames: false, zoom: 1, view: { x: 40, y: 30 } }
}

export function defaultBanners(): BannersState {
  return { list: [defaultBanner(75, 30), defaultBanner()], sel: 0 }
}

export function loadRanks(): RankItem[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(RANKS_KEY) || '')
    if (Array.isArray(parsed) && parsed.length) {
      return parsed
        .filter((r): r is RankItem => !!r && typeof r.code === 'string' && typeof r.name === 'string')
        .map(r => ({
          code: r.code.trim(),
          name: r.name.trim(),
          group: (r.group || r.code.charAt(0) || 'E').toUpperCase(),
          weight: Number(r.weight) || 100,
          description: typeof r.description === 'string' ? r.description : undefined,
        }))
        .sort((a, b) => a.weight - b.weight)
    }
  } catch { /* ignore */ }
  return DEFAULT_RANKS.map(r => ({ ...r }))
}

export function saveRanksStorage(ranks: RankItem[]) {
  try { localStorage.setItem(RANKS_KEY, JSON.stringify(ranks)) } catch { /* ignore */ }
}

export function loadVenues(): VenueLibItem[] {
  try { return JSON.parse(localStorage.getItem(VENUES_KEY) || '') || [] } catch { return [] }
}
export function saveVenues(v: VenueLibItem[]) {
  try { localStorage.setItem(VENUES_KEY, JSON.stringify(v)) } catch { /* 忽略配额/隐私模式错误 */ }
}

const emptyCheckin = (): CheckinState => ({ currentId: null, sessions: [] })

export function normalizeCheckin(d: any): CheckinState {
  if (!d || typeof d !== 'object' || !Array.isArray(d.sessions)) return emptyCheckin()
  const sessions: CheckinSession[] = []
  for (const s of d.sessions) {
    if (!s || typeof s.id !== 'string' || !Array.isArray(s.people)) continue
    const people: CheckinPerson[] = []
    for (const p of s.people) {
      if (!p || typeof p.id !== 'string' || typeof p.name !== 'string' || !p.name) continue
      const department = typeof p.department === 'string' ? p.department : (typeof p.title === 'string' ? p.title : '')
      people.push({
        id: p.id,
        name: p.name,
        rankCode: typeof p.rankCode === 'string' ? p.rankCode : '',
        department,
        title: typeof p.title === 'string' ? p.title : department,
      })
    }
    const ids = new Set(people.map(p => p.id)), checks: Record<string, string> = {}
    if (s.checks && typeof s.checks === 'object') {
      for (const k of Object.keys(s.checks)) {
        const v = s.checks[k]
        if (ids.has(k) && typeof v === 'string' && !isNaN(Date.parse(v))) checks[k] = v
      }
    }
    sessions.push({
      id: s.id, title: typeof s.title === 'string' && s.title.trim() ? s.title.trim() : '未命名签到表',
      createdAt: typeof s.createdAt === 'string' ? s.createdAt : new Date().toISOString(),
      people, checks,
    })
  }
  return { currentId: sessions.some(s => s.id === d.currentId) ? d.currentId : (sessions[0]?.id ?? null), sessions }
}
export function loadCheckin(): CheckinState {
  try { return normalizeCheckin(JSON.parse(localStorage.getItem(CHECKIN_KEY) || '')) } catch { return emptyCheckin() }
}
export function saveCheckinState(v: CheckinState) {
  try { localStorage.setItem(CHECKIN_KEY, JSON.stringify(v)) } catch { /* 忽略配额/隐私模式错误 */ }
}

const UNDO_MAX = 50

export const useAppStore = defineStore('app', () => {
  const ranks = ref<RankItem[]>(loadRanks())
  const people = ref<Person[]>([])
  const sign = ref<SignConfig>(defaultSign())
  const venue = ref<VenueState>(defaultVenue())
  const banners = ref<BannersState>(defaultBanners())
  const checkin = ref<CheckinState>(loadCheckin())
  const nextPid = ref(1)
  const activeTab = ref<'list' | 'sign' | 'seat' | 'banner' | 'checkin'>('list')
  const themeKey = ref<ThemePresetKey>(loadThemeKey())

  function setTheme(key: ThemePresetKey) {
    themeKey.value = key
    applyThemePreset(key)
  }

  function saveRanks(next?: RankItem[]) {
    if (next) ranks.value = [...next].sort((a, b) => a.weight - b.weight)
    else ranks.value = [...ranks.value].sort((a, b) => a.weight - b.weight)
    saveRanksStorage(ranks.value)
  }

  function resetRanks() {
    ranks.value = DEFAULT_RANKS.map(r => ({ ...r }))
    saveRanksStorage(ranks.value)
  }

  /* ---- 撤销/重做：状态快照栈 ---- */
  let undoStack: string[] = []
  let redoStack: string[] = []
  let lastSnap: string | null = null
  const undoLen = ref(0)
  const redoLen = ref(0)
  const canUndo = computed(() => undoLen.value > 0)
  const canRedo = computed(() => redoLen.value > 0)

  function stateJSON() {
    return JSON.stringify({ people: people.value, sign: sign.value, venue: venue.value, banners: banners.value, nextPid: nextPid.value })
  }
  function syncLens() { undoLen.value = undoStack.length; redoLen.value = redoStack.length }

  function save() {
    const now = stateJSON()
    if (lastSnap !== null && now !== lastSnap) {
      undoStack.push(lastSnap); redoStack = []
      if (undoStack.length > UNDO_MAX) undoStack.shift()
    }
    lastSnap = now
    syncLens()
    try { localStorage.setItem(LS_KEY, now) } catch { /* 忽略 */ }
  }

  function applyState(json: string) {
    const d = JSON.parse(json)
    people.value = Array.isArray(d.people) ? d.people.map((p: any) => normalizePerson(p, ranks.value)) : []
    nextPid.value = d.nextPid || 1
    Object.assign(sign.value, defaultSign(), d.sign || {})
    venue.value = d.venue
    if (d.banners && Array.isArray(d.banners.list) && d.banners.list.length) banners.value = d.banners
    lastSnap = stateJSON()
    try { localStorage.setItem(LS_KEY, lastSnap) } catch { /* 忽略 */ }
    syncLens()
  }

  function undo() { if (!undoStack.length) return; redoStack.push(stateJSON()); applyState(undoStack.pop()!) }
  function redo() { if (!redoStack.length) return; undoStack.push(stateJSON()); applyState(redoStack.pop()!) }

  function load() {
    applyThemePreset(themeKey.value)
    try {
      const v4 = localStorage.getItem(LS_KEY)
      const v3 = localStorage.getItem('meeting-signs-v3')
      const v2 = localStorage.getItem('meeting-signs-v2')
      const v1 = localStorage.getItem('meeting-signs-v1')
      const d = JSON.parse(v4 || v3 || v2 || v1 || '')
      if (d && Array.isArray(d.people)) {
        people.value = d.people.map((p: any) => normalizePerson(p, ranks.value))
        nextPid.value = d.nextPid || d.people.length + 1
        if (v4) {
          Object.assign(sign.value, defaultSign(), d.sign || {})
          Object.assign(venue.value, d.venue || {})
        } else if (v3) {
          Object.assign(sign.value, defaultSign(), d.sign || {})
        }
      }
      if (d && d.banners && Array.isArray(d.banners.list) && d.banners.list.length) banners.value = d.banners
    } catch { /* 无数据或损坏：保持默认 */ }
  }

  function uid() { return 'p' + (nextPid.value++) }

  function saveCheckin() { saveCheckinState(checkin.value) }

  function restoreDefaults() {
    sign.value = defaultSign()
    venue.value = defaultVenue()
    banners.value = defaultBanners()
    save()
  }

  return {
    ranks, people, sign, venue, banners, checkin, nextPid, activeTab, themeKey,
    canUndo, canRedo,
    setTheme, saveRanks, resetRanks,
    save, load, undo, redo, uid, applyState, restoreDefaults, saveCheckin,
  }
})
