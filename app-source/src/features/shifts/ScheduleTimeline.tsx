import { Link } from '@tanstack/react-router'
import { Clock3 } from 'lucide-react'
import { formatClockTime } from '@/lib/format'
import { kindLabels, scheduleKind, scheduleStyle } from './shiftKind'
import { freeSlots, slotTime } from './freeSlots'
import type { WorkShift } from './useShifts'
const HOUR_HEIGHT=56, totalHeight=24*HOUR_HEIGHT
const minutes=(v:string)=>{const [h,m]=v.split(':').map(Number);return h*60+m}
const hourLabel=(h:number)=>`${String(h).padStart(2,'0')}:00`
const hours=(value:number)=>value%60===0?`${value/60}h`:`${(value/60).toFixed(1)}h`
export default function ScheduleTimeline({date,titleDate,shifts,onSelect,onAddShift,onAddPersonal}:{date:string;titleDate:string;shifts:readonly WorkShift[];onSelect?:(shift:WorkShift)=>void;onAddShift?:(date:string,start:string,end:string)=>void;onAddPersonal?:(date:string,start:string,end:string)=>void}) {
 const items=shifts.filter(s=>s.date===date).slice().sort((a,b)=>a.start.localeCompare(b.start))
 const free=freeSlots(date,shifts)
 const lanes:number[]=[]
 const placed=items.map(shift=>{const start=minutes(shift.start),end=minutes(shift.end),duration=end>start?end-start:1440-start+end,visibleDuration=Math.min(duration,1440-start);let lane=lanes.findIndex(end=>end<=start);if(lane<0)lane=lanes.length;lanes[lane]=start+visibleDuration;return {shift,start,duration,visibleDuration,lane}})
 const laneCount=Math.max(1,lanes.length)
 return <section aria-label="Lưới lịch trong ngày" className="vm-timeline-shell overflow-hidden rounded-[1.5rem] border p-3 sm:p-4">
  <div className="mb-3 flex items-center justify-between gap-2"><div><p className="text-sm font-semibold">Timeline chi tiết · {titleDate}</p><p className="text-xs text-ink-soft">Ca làm, lịch học, lịch cá nhân và khoảng thời gian rảnh</p></div><span className="inline-flex items-center gap-1 rounded-full bg-white/70 px-2.5 py-1 text-xs text-ink-soft"><Clock3 className="h-3.5 w-3.5"/>24 giờ</span></div>
  <div className="vm-timeline-scroll overflow-x-auto"><div className="relative min-w-[300px]" style={{height:totalHeight}}>
   <div className="absolute inset-0 grid" style={{gridTemplateColumns:'3.25rem minmax(0, 1fr)'}}>
    <div className="relative">{Array.from({length:24},(_,h)=><span key={h} className="absolute right-2 -translate-y-1/2 text-[10px] tabular-nums text-ink-soft" style={{top:h*HOUR_HEIGHT}}>{hourLabel(h)}</span>)}</div>
    <div className="relative border-l border-ink/10">{Array.from({length:25},(_,h)=><span key={h} className="absolute inset-x-0 border-t border-dashed border-ink/[0.09]" style={{top:h*HOUR_HEIGHT}}/>)}
     {free.map((slot)=>{const top=slot.start/60*HOUR_HEIGHT,height=(slot.end-slot.start)/60*HOUR_HEIGHT,start=slotTime(slot.start),end=slotTime(slot.end),duration=slot.end-slot.start;return <div key={`free-${slot.start}`} className="pointer-events-auto absolute z-20 overflow-hidden rounded-xl border border-dashed border-[#86EFAC] bg-[#ECFDF5]/90 px-2 py-1.5 text-[#315B45] transition hover:bg-[#DDFBEA]" style={{top,height,left:4,right:4}}><div className="flex h-full flex-wrap items-center justify-between gap-x-2 gap-y-1"><span className="truncate text-[11px] font-semibold tabular-nums">Rảnh · {start}–{end} ({hours(duration)})</span><span className="pointer-events-auto relative z-30 flex shrink-0 gap-1">{onAddShift&&<button type="button" onClick={(event)=>{event.preventDefault();event.stopPropagation();onAddShift(date,start,end==='24:00'?'23:59':end)}} className="rounded-full border border-[#86EFAC] bg-white/90 px-2 py-0.5 text-[10px] font-semibold hover:bg-white">+ Ca làm</button>}{onAddPersonal&&<button type="button" onClick={(event)=>{event.preventDefault();event.stopPropagation();onAddPersonal(date,start,end==='24:00'?'23:59':end)}} className="rounded-full border border-[#86EFAC] bg-white/90 px-2 py-0.5 text-[10px] font-semibold hover:bg-white">+ Cá nhân</button>}</span></div></div>})}
     {placed.map(({shift,start,duration,visibleDuration,lane})=>{const top=start/60*HOUR_HEIGHT,height=visibleDuration/60*HOUR_HEIGHT,left=`calc(${lane*100/laneCount}% + 4px)`,width=`calc(${100/laneCount}% - 8px)`;const inner=<div className="h-full overflow-hidden rounded-xl border border-white/75 px-2.5 py-2 text-xs text-ink shadow-[0_7px_20px_-15px_rgba(50,45,50,.5)] backdrop-blur-sm" style={scheduleStyle(shift)}><p className="truncate font-semibold">{kindLabels[scheduleKind(shift)]}{shift.place? ` · ${shift.place}`:''}</p><p className="mt-0.5 tabular-nums">{formatClockTime(shift.start)}–{formatClockTime(shift.end)}{duration>visibleDuration?' · qua ngày':''}</p></div>;return onSelect?<button key={shift.id} type="button" onClick={()=>onSelect(shift)} aria-label={`Mở ${kindLabels[scheduleKind(shift)]} ${shift.start}–${shift.end}`} className="absolute z-10 text-left transition hover:brightness-[.98]" style={{top,height,left,width}}>{inner}</button>:<Link key={shift.id} to="/lich-lam" search={{shift:shift.id}} className="absolute z-10 text-left transition hover:brightness-[.98]" style={{top,height,left,width}}>{inner}</Link>})}
    </div>
   </div>
   {placed.length===0&&<p className="absolute left-16 top-5 text-xs text-ink-soft">Chưa có công việc hoặc lịch cá nhân trong ngày này.</p>}
  </div></div>
 </section>
}
