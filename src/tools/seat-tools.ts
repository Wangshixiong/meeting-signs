import type { Person, VenueState } from '../types'
import { venueOrder } from '../utils/venue'
import type { MeetingToolDefinition } from './types'

export interface AutoAssignSeatsInput {
  people: Person[]
  venue: VenueState
}

export interface AutoAssignSeatsOutput {
  assign: Record<string, string>
  assignedCount: number
  availableSeats: number
  unassignedPeopleIds: string[]
  protocolOrder: { key: string; no: number; personId?: string }[]
}

export const autoAssignSeatsTool: MeetingToolDefinition<AutoAssignSeatsInput, AutoAssignSeatsOutput> = {
  name: 'auto_assign_seats',
  title: '会场礼宾序自动排座',
  category: 'seat',
  description: '按会议室桌型（主席台、长条桌、圆桌）礼宾位次规则（居中为尊、左高右低、跳过禁用座），将有序名单自动分配至各座位。',
  inputSchema: {
    type: 'object',
    properties: {
      people: { type: 'array', description: '已按礼宾次序排好的人员列表' },
      venue: { type: 'object', description: '会场布局状态（tables、disabled 等）' },
    },
    required: ['people', 'venue'],
  },
  execute(input) {
    const people = Array.isArray(input?.people) ? input.people : []
    const venue = input?.venue
    if (!people.length) {
      return { ok: false, tool: 'auto_assign_seats', error: '名单为空', summary: '无法排座：参会名单为空' }
    }
    if (!venue || !Array.isArray(venue.tables) || !venue.tables.length) {
      return { ok: false, tool: 'auto_assign_seats', error: '会场尚无桌子', summary: '无法排座：请先添加会场桌子' }
    }

    const order = venueOrder(venue)
    if (!order.length) {
      return { ok: false, tool: 'auto_assign_seats', error: '没有可用座位', summary: '当前所有座位均被禁用或座位数为 0' }
    }

    const assign: Record<string, string> = {}
    const protocolOrder = order.map((o, idx) => {
      const person = people[idx]
      if (person) assign[o.key] = person.id
      return { key: o.key, no: o.no, personId: person?.id }
    })

    const assignedCount = Math.min(people.length, order.length)
    const unassignedPeopleIds = people.slice(order.length).map(p => p.id)

    return {
      ok: true,
      tool: 'auto_assign_seats',
      data: {
        assign,
        assignedCount,
        availableSeats: order.length,
        unassignedPeopleIds,
        protocolOrder,
      },
      summary: unassignedPeopleIds.length
        ? `已安排 ${assignedCount} 人入座（可用座位 ${order.length} 个，尚有 ${unassignedPeopleIds.length} 人未分配）`
        : `已为全部 ${assignedCount} 人完成礼宾序排座（可用座位 ${order.length} 个）`,
    }
  },
}
