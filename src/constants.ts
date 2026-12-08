import type { FontKey, RankItem, SignMode } from './types'

export const APP_NAME = '中粮会务助手'
export const APP_VERSION = 'v1.0.0'

export const LS_KEY = 'meeting-signs-v4'
export const VENUES_KEY = 'meeting-signs-venues'
export const IMPORT_AUTO_KEY = 'meeting-signs-import-auto'
export const COLLAPSED_KEY = 'meeting-signs-collapsed'
export const CHECKIN_KEY = 'meeting-signs-checkin'
export const RANKS_KEY = 'cofco-meeting-ranks-v1'

/**
 * 默认央企 A/B/C/D/E 职级字典（权重越小礼宾序越靠前）
 * 后续对接人大金仓 sys_rank_dict 表时可直接由后端下发覆盖
 */
export const DEFAULT_RANKS: RankItem[] = [
  { code: 'A1', name: '集团正职领导', group: 'A', weight: 10, description: '董事长 / 党组书记 / 总经理' },
  { code: 'A2', name: '集团副职领导', group: 'A', weight: 20, description: '党组副书记 / 副总经理 / 总会计师' },
  { code: 'B1', name: '部门 / 专业化公司正职', group: 'B', weight: 30, description: '职能部门总经理 / 二级单位负责人' },
  { code: 'B2', name: '部门 / 专业化公司副职', group: 'B', weight: 40, description: '职能部门副总经理 / 二级单位副职' },
  { code: 'C1', name: '高级经理 / 处长级', group: 'C', weight: 50, description: '业务单元及职能处室负责人' },
  { code: 'C2', name: '经理 / 副处级', group: 'C', weight: 60, description: '科室负责人 / 资深项目经理' },
  { code: 'D1', name: '主管 / 高级专员', group: 'D', weight: 70, description: '核心业务骨干' },
  { code: 'D2', name: '专员 / 员工', group: 'D', weight: 80, description: '一般参会人员' },
  { code: 'E', name: '特邀嘉宾 / 外部人员', group: 'E', weight: 90, description: '外部合作单位或列席代表' },
]

/** 示例参会名单（用于快速演示与空状态一键体验） */
export const SAMPLE_ROSTER_TEXT = [
  '王建国｜C1｜财务部',
  '张志明｜A1｜集团领导班子',
  '李雪梅｜B1｜战略部',
  '赵海洋｜A2｜集团领导班子',
  '陈思远｜B2｜党群工作部',
  '刘文博｜B1｜油脂专业化公司',
  '孙晓琳｜C2｜人力资源部',
  '周明哲｜D1｜信息部',
  '吴静怡｜B2｜财务部',
  '郑国强｜C1｜粮谷专业化公司',
].join('\n')

/* 字体回退串：每项自带引号，输出到 font-family 时不能整体再包引号 */
export const FONTS: Record<Exclude<FontKey, 'custom'>, string> = {
  zhongsong: "'WebZhongSong','STZhongsong','华文中宋','SimSun','Songti SC',serif",
  xinwei: "'STXinwei','华文新魏','XinWei',serif",
  fzqiu: "'FZQiuXinWeiBei','FZZJ-ZBQXWBJW','方正字迹-曾柏求新魏碑简体',serif",
  hei: "'SimHei','Heiti SC','Source Han Sans SC','PingFang SC',sans-serif",
  song: "'SimSun','Songti SC',serif",
  kai: "'KaiTi','Kaiti SC','STKaiti',serif",
  stkai: "'STKaiti','华文楷体','Kaiti SC','KaiTi',serif",
}

/* 台签纸 / 座位签模版 → @page 尺寸 */
export const PAGESIZE: Partial<Record<SignMode, string>> = {
  paper190: '190mm 178mm',
  qinchuan: '195mm 175mm',
  table200x120: '120mm 200mm',
  seatcard: 'A4 landscape',
}

/* 桌子几何常量（世界坐标单位 mm） */
export const V = { SEAT_W: 36, SEAT_H: 15, GAP: 4.2, DESK_LONG_H: 45, DESK_PODIUM_H: 30, PXM: 3.7795 }

export const KIND_NAME: Record<string, string> = { long: '长条桌', round: '圆桌', podium: '主席台' }
