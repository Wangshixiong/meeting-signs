import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_RANKS } from '../constants'
import { fromParticipantDTO, toParticipantDTO } from '../services/contracts'
import type { CheckinSession, Person, SignConfig, VenueState } from '../types'
import { normalizePerson } from '../utils/people'
import { diffRoster } from '../utils/checkin'
import {
  autoAssignSeatsTool,
  buildBannerSpecTool,
  computeCheckinSummaryTool,
  generateTableSignsTool,
  invokeMeetingTool,
  listToolSchemas,
  parseAndImportRosterTool,
  sortRosterByRankTool,
} from './registry'

test('parse_and_import_roster recognizes ABCD ranks, departments, and legacy lines', () => {
  const res = parseAndImportRosterTool.execute({
    rawText: '王强｜C1｜财务部\n张明｜A1｜集团领导班子\n李华｜战略部\n赵敏｜B2｜人力资源部｜副总经理',
    autoSplit: true,
    ranks: DEFAULT_RANKS,
  })
  assert.equal(res.ok, true)
  assert.equal(res.data?.count, 4)
  assert.equal(res.data?.recognizedRanks, 3)

  const [p1, p2, p3, p4] = res.data!.people
  assert.equal(p1!.rankCode, 'C1')
  assert.equal(p1!.department, '财务部')
  assert.equal(p2!.rankCode, 'A1')
  assert.equal(p3!.rankCode, '')
  assert.equal(p3!.department, '战略部')
  assert.equal(p4!.rankCode, 'B2')
  assert.equal(p4!.department, '人力资源部')
  assert.equal(p4!.title, '副总经理')
})

test('normalizePerson migrates legacy {id, name, title} objects safely', () => {
  const legacyDept = normalizePerson({ id: 'p1', name: '张三', title: '战略部' }, DEFAULT_RANKS)
  assert.equal(legacyDept.department, '战略部')
  assert.equal(legacyDept.rankCode, '')

  const legacyRank = normalizePerson({ id: 'p2', name: '李四', title: 'B1' }, DEFAULT_RANKS)
  assert.equal(legacyRank.rankCode, 'B1')
})

test('sort_roster_by_rank orders by rank weight ascending with unassigned last', () => {
  const people: Person[] = [
    { id: 'p1', name: '陈刚', rankCode: 'D1', department: '信息部', title: '' },
    { id: 'p2', name: '未定级甲', rankCode: '', department: '外部', title: '' },
    { id: 'p3', name: '张明', rankCode: 'A1', department: '集团班子', title: '' },
    { id: 'p4', name: '李华', rankCode: 'B1', department: '战略部', title: '' },
    { id: 'p5', name: '赵海洋', rankCode: 'A2', department: '集团班子', title: '' },
  ]
  const res = sortRosterByRankTool.execute({ people, ranks: DEFAULT_RANKS, tieBreaker: 'keep_order' })
  assert.equal(res.ok, true)
  assert.deepEqual(
    res.data!.people.map(p => p.name),
    ['张明', '赵海洋', '李华', '陈刚', '未定级甲'],
  )
  assert.deepEqual(
    res.data!.people.map(p => p.sortOrder),
    [1, 2, 3, 4, 5],
  )
})

test('auto_assign_seats follows courtesy order and skips disabled seats', () => {
  const people: Person[] = [
    { id: 'p1', name: '一号', rankCode: 'A1', department: '集团', title: '' },
    { id: 'p2', name: '二号', rankCode: 'A2', department: '集团', title: '' },
    { id: 'p3', name: '三号', rankCode: 'B1', department: '战略部', title: '' },
  ]
  const venue: VenueState = {
    tables: [
      { id: 't1', no: 1, kind: 'podium', x: 0, y: 0, rot: 0, flip: false, seatsA: 3, seatsB: 0 },
    ],
    assign: {},
    disabled: ['t1:p:2'],
    sel: null,
    selSeat: null,
    showNo: true,
    zoom: 1,
    view: { x: 0, y: 0 },
  }
  const res = autoAssignSeatsTool.execute({ people, venue })
  assert.equal(res.ok, true)
  assert.equal(res.data!.availableSeats, 2)
  assert.equal(res.data!.assignedCount, 2)
  // Podium 3 seats: center index 1 is #1; index 2 is disabled; index 0 becomes #2
  assert.equal(res.data!.assign['t1:p:1'], 'p1')
  assert.equal(res.data!.assign['t1:p:0'], 'p2')
  assert.deepEqual(res.data!.unassignedPeopleIds, ['p3'])
})

test('generate_table_signs formats 2-char names, filters excluded, and computes page count', () => {
  const people: Person[] = [
    { id: 'p1', name: '张明', rankCode: 'A1', department: '集团领导班子', title: '' },
    { id: 'p2', name: '王建国', rankCode: 'B1', department: '财务部', title: '' },
  ]
  const config: SignConfig = {
    mode: 'standard',
    perPage: 4,
    size: 0,
    font: 'xinwei',
    customFont: '',
    showTitle: true,
    subtitleSource: 'department',
    bold: false,
    excluded: ['p2'],
  }
  const res = generateTableSignsTool.execute({ config, people, ranks: DEFAULT_RANKS })
  assert.equal(res.ok, true)
  assert.equal(res.data!.includedCount, 1)
  assert.equal(res.data!.pageCount, 1)
  assert.ok(res.data!.html.includes('张　明'))
  assert.ok(res.data!.html.includes('集团领导班子'))
  assert.ok(!res.data!.html.includes('王建国'))
})

test('build_banner_spec normalizes Chinese date and clamps invalid sizes', () => {
  const res = buildBannerSpecTool.execute({
    banner: { title: '中粮集团工作会议', date: '2026年12月7日', bg: '1b6b4a', titleSize: 999 },
    ratio: '16-9',
  })
  assert.equal(res.ok, true)
  assert.equal(res.data!.banner.date, '2026-12-07')
  assert.equal(res.data!.displayDateCN, '2026年12月7日')
  assert.equal(res.data!.banner.bg, '#1B6B4A')
  assert.equal(res.data!.banner.titleSize, 300)
  assert.equal(res.data!.resolution.width, 3840)
})

test('compute_checkin_summary and diffRoster work with department and rankCode', () => {
  const session: CheckinSession = {
    id: 's1',
    title: '年度会议签到',
    createdAt: '2026-12-07T08:00:00.000Z',
    people: [
      { id: 'p1', name: '张明', rankCode: 'A1', department: '集团班子', title: '集团班子' },
      { id: 'p2', name: '李华', rankCode: 'B1', department: '战略部', title: '战略部' },
    ],
    checks: { p1: '2026-12-07T08:30:00.000Z' },
  }
  const res = computeCheckinSummaryTool.execute({ session })
  assert.equal(res.ok, true)
  assert.equal(res.data!.arrived, 1)
  assert.equal(res.data!.absent, 1)
  assert.equal(res.data!.attendanceRate, 50)
  assert.equal(res.data!.absentNames[0]!.name, '李华')

  const diff = diffRoster(
    [
      { id: 'p1', name: '张明', rankCode: 'A2', department: '集团班子', title: '' },
      { id: 'p2', name: '李华', rankCode: 'B1', department: '战略部', title: '' },
    ],
    session.people,
    session.checks,
  )
  assert.equal(diff.changed, 1)
  assert.equal(diff.same, false)
})

test('tool registry lists all 6 tools and KingbaseES DTO roundtrip preserves fields', () => {
  const schemas = listToolSchemas()
  assert.equal(schemas.length, 6)
  const unknown = invokeMeetingTool('non_existent', {})
  assert.equal(unknown.ok, false)

  const p: Person = { id: 'p9', name: '刘洋', rankCode: 'B1', department: '战略部', title: '总经理', sortOrder: 3 }
  const dto = toParticipantDTO(p, 'm_2026', 2)
  assert.equal(dto.meeting_id, 'm_2026')
  assert.equal(dto.rank_code, 'B1')
  assert.equal(dto.department_name, '战略部')
  assert.equal(dto.sort_order, 3)

  const back = fromParticipantDTO(dto)
  assert.deepEqual(back, p)
})
