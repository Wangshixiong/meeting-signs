import { toast } from 'vue-sonner'
import { defaultVenue, loadVenues, normalizeCheckin, saveVenues, useAppStore } from '../store'
import type { VenueBackup } from '../types'
import { confirmDialog } from '../composables/useConfirm'
import { normalizePerson } from './people'

/* 导出会场配置 JSON（含职级字典、名单、布局、排座、会议室库、签到记录） */
export function exportBackup() {
  const store = useAppStore()
  const data: VenueBackup = {
    app: 'cofco-meeting-assistant',
    format: 'venue',
    version: 5,
    exportedAt: new Date().toISOString(),
    ranks: store.ranks,
    people: store.people,
    nextPid: store.nextPid,
    venue: {
      tables: store.venue.tables,
      assign: store.venue.assign,
      disabled: store.venue.disabled,
      showNo: store.venue.showNo,
      flipNames: store.venue.flipNames === true,
      zoom: store.venue.zoom,
      view: store.venue.view,
    },
    banners: store.banners,
    venueLib: loadVenues(),
    checkin: store.checkin,
  }
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  const t = new Date(), p = (n: number) => String(n).padStart(2, '0')
  a.download = `会务配置_${t.getFullYear()}${p(t.getMonth() + 1)}${p(t.getDate())}_${p(t.getHours())}${p(t.getMinutes())}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 3000)
}

export async function importBackupFile(f: File) {
  const store = useAppStore()
  let d: VenueBackup
  try {
    d = JSON.parse(await f.text())
  } catch (err) {
    toast.error('文件不是有效的 JSON：' + (err as Error).message)
    return
  }
  if (!d || d.format !== 'venue' || !Array.isArray(d.people) || !d.venue || !Array.isArray(d.venue.tables)) {
    toast.error('这不是本应用导出的会务配置文件（缺少 format:venue / people / venue 数据）。')
    return
  }
  const hasCheckin = !!d.checkin && Array.isArray(d.checkin.sessions)
  const ok = await confirmDialog(
    `导入「${f.name}」`,
    `名单 ${d.people.length} 人，桌子 ${d.venue.tables.length} 张${Array.isArray(d.venueLib) && d.venueLib.length ? `，会议室库 ${d.venueLib.length} 个（同名覆盖、新的追加）` : ''}${hasCheckin ? `，签到表 ${d.checkin!.sessions.length} 张（替换本机签到记录）` : ''}。\n将替换当前的名单、会场布局和排座结果，确定？`,
  )
  if (!ok) return

  if (Array.isArray(d.ranks) && d.ranks.length) {
    store.saveRanks(d.ranks)
  }
  store.people = d.people.map(p => normalizePerson(p, store.ranks))
  store.nextPid = d.nextPid || d.people.reduce((m, p) => Math.max(m, Number(p.id?.slice(1)) || 0), 0) + 1
  store.venue = {
    ...defaultVenue(),
    tables: d.venue.tables,
    assign: d.venue.assign || {},
    disabled: Array.isArray(d.venue.disabled) ? d.venue.disabled : [],
    showNo: d.venue.showNo !== false,
    flipNames: d.venue.flipNames === true,
    zoom: d.venue.zoom || 1,
    view: d.venue.view || { x: 40, y: 30 },
  }
  store.sign.excluded = []
  if (d.banners && Array.isArray(d.banners.list) && d.banners.list.length) {
    store.banners = { list: d.banners.list, sel: Math.min(d.banners.sel || 0, d.banners.list.length - 1), ratio: d.banners.ratio }
  }
  if (Array.isArray(d.venueLib) && d.venueLib.length) {
    const lib = loadVenues()
    d.venueLib.forEach(v => {
      if (v && v.name && Array.isArray(v.tables)) {
        const old = lib.find(x => x.name === v.name)
        if (old) Object.assign(old, v)
        else lib.push(v)
      }
    })
    saveVenues(lib)
  }
  if (hasCheckin) store.checkin = normalizeCheckin(d.checkin)
  store.save()
  store.saveCheckin()
  toast.success('导入成功，已保存在本地浏览器中。')
}
