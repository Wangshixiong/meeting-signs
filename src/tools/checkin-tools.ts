import type { CheckinSession } from '../types'
import { deptOf, statsOf, type DeptStat } from '../utils/checkin'
import type { MeetingToolDefinition } from './types'

export interface CheckinSummaryInput {
  session: CheckinSession
}

export interface CheckinSummaryOutput {
  sessionId: string
  title: string
  total: number
  arrived: number
  absent: number
  attendanceRate: number
  byDept: DeptStat[]
  absentNames: { id: string; name: string; department: string; rankCode: string }[]
}

export const computeCheckinSummaryTool: MeetingToolDefinition<CheckinSummaryInput, CheckinSummaryOutput> = {
  name: 'compute_checkin_summary',
  title: '统计会议签到情况',
  category: 'checkin',
  description: '汇总当前签到表的应到、已到、未到人数、签到率、各部门出勤明细及未到人员清单。',
  inputSchema: {
    type: 'object',
    properties: {
      session: { type: 'object', description: '签到表对象（含 people 名单快照与 checks 签到时间映射）' },
    },
    required: ['session'],
  },
  execute(input) {
    const s = input?.session
    if (!s || !Array.isArray(s.people)) {
      return { ok: false, tool: 'compute_checkin_summary', error: '缺少有效签到表数据', summary: '无法统计签到情况' }
    }
    const st = statsOf(s.people, s.checks || {})
    const attendanceRate = st.total ? Number(((st.arrived / st.total) * 100).toFixed(1)) : 0
    const absentNames = s.people
      .filter(p => !s.checks?.[p.id])
      .map(p => ({ id: p.id, name: p.name, department: deptOf(p), rankCode: p.rankCode || '' }))

    return {
      ok: true,
      tool: 'compute_checkin_summary',
      data: {
        sessionId: s.id,
        title: s.title,
        total: st.total,
        arrived: st.arrived,
        absent: st.absent,
        attendanceRate,
        byDept: st.byDept,
        absentNames,
      },
      summary: `「${s.title}」应到 ${st.total} 人，已到 ${st.arrived} 人，未到 ${st.absent} 人（签到率 ${attendanceRate}%）`,
    }
  },
}
