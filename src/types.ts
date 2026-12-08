/* 核心领域类型定义（兼容旧版 localStorage / 备份 JSON，并对齐后续后端与人大金仓表模型） */

/** 职级字典项：用于按权重进行礼宾次序自动排序 */
export interface RankItem {
  code: string         // 职级编码，如 A1 / A2 / B1 / B2 / C1 / C2 / D1 / D2 / E
  name: string         // 职级中文名称，如 集团班子正职、部门正职
  group: string        // 职级大类：A / B / C / D / E
  weight: number       // 排序权重（数值越小礼宾位次越靠前）
  description?: string // 可选说明
}

/** 参会人员 */
export interface Person {
  id: string
  name: string
  rankCode: string     // 职级编码（关联 RankItem.code；'' 表示未定级）
  department: string   // 部门/单位（用于签到按部门统计、人员筛选与归组）
  title: string        // 可选台签展示头衔/职务（兼容旧版字段，缺省时可回退显示部门或职级）
  sortOrder?: number   // 显式礼宾序号（1-based，供后端/人大金仓 sort_order 持久化）
}

export type SortTieBreaker = 'keep_order' | 'department' | 'pinyin'

export type SignMode =
  | 'standard'
  | 'paper190'
  | 'qinchuan'
  | 'lianmengcun'
  | 'table200x120'
  | 'seatcard'
  | 'fold'
  | 'strip'

export type FontKey =
  | 'zhongsong'
  | 'xinwei'
  | 'fzqiu'
  | 'hei'
  | 'song'
  | 'kai'
  | 'stkai'
  | 'custom'

export type SignSubtitleSource = 'title_or_dept' | 'department' | 'rank' | 'title'

export interface SignConfig {
  mode: SignMode
  perPage: number
  size: number
  font: FontKey
  customFont: string
  showTitle: boolean
  subtitleSource?: SignSubtitleSource // 台签上方小字来源（旧数据缺省为 title_or_dept）
  bold: boolean
  excluded: string[]
}

export type TableKind = 'long' | 'round' | 'podium'

export interface VTable {
  id: string
  no: number
  kind: TableKind
  x: number
  y: number
  rot: number
  flip: boolean
  seatsA: number
  seatsB: number
  seatsL?: number
  seatsR?: number
  seatsE?: number // 旧数据兼容：左右端面座位数
}

export interface VenueState {
  tables: VTable[]
  assign: Record<string, string> // 座位 key -> 人员 id
  disabled: string[] // 禁用座位 key
  sel: string | null
  selSeat: string | null
  showNo: boolean
  flipNames?: boolean // 姓名显示翻转 180°（旧数据缺省视为 false）
  zoom: number
  view: { x: number; y: number }
}

export interface BannerShadow {
  color: string
  opacity: number
  angle: number
  dist: number
  blur: number
}

export interface Banner {
  id: string
  title: string
  date: string
  bg: string
  fg: string
  titleSize: number
  dateSize: number
  font: FontKey
  customFont: string
  titleOff: number
  dateOff: number
  spacing: number
  lineH: number
  scaleX?: number // 横向缩放百分比（竖向不变，<100 瘦长、>100 扁宽；旧数据缺省视为 100）
  shadow: BannerShadow
}

export interface BannersState {
  list: Banner[]
  sel: number
  ratio?: string
}

export interface VenueLibItem {
  id: string
  name: string
  tables: VTable[]
  showNo?: boolean
  savedAt?: number
}

/* ===== 签到：多张签到表，各存建表时的名单快照 ===== */
export interface CheckinPerson {
  id: string
  name: string
  rankCode?: string
  department?: string
  title: string // 兼容旧版：始终保持 string（新数据中与 department/title 同步）
}

export interface CheckinSession {
  id: string
  title: string
  createdAt: string // ISO
  people: CheckinPerson[] // 建表 / 同步时取自「① 名单」
  checks: Record<string, string> // 人员 id -> 签到时间 ISO
}

export interface CheckinState {
  currentId: string | null
  sessions: CheckinSession[]
}

/* 备份 JSON（format: 'venue'，向后兼容 v4 并扩展 ranks 职级字典） */
export interface VenueBackup {
  app: string
  format: string
  version: number
  exportedAt: string
  meetingId?: string
  meetingTitle?: string
  ranks?: RankItem[]
  people: Person[]
  nextPid?: number
  venue: {
    tables: VTable[]
    assign: Record<string, string>
    disabled: string[]
    showNo: boolean
    flipNames?: boolean
    zoom: number
    view: { x: number; y: number }
  }
  banners?: BannersState
  venueLib?: VenueLibItem[]
  checkin?: CheckinState
}
