import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CalendarClock } from 'lucide-react';
import { workSchedule } from '@/api/work-orders';
import { Button } from '@/components/ui/button';
import { workStatuses } from '../../../../shared/work-orders';

export const dateInChina = (value = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', dateStyle: 'short' }).format(value);
const dateFormat = new Intl.DateTimeFormat('zh-CN', { weekday: 'short', month: 'long', day: 'numeric', timeZone: 'Asia/Shanghai' });
const timeFormat = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Shanghai' });
export const timeInChina = (value: string) => timeFormat.format(new Date(value));
const rangeLabel = (start: string, end: string) => dateInChina(new Date(start)) === dateInChina(new Date(end)) ?
  timeInChina(start) + '–' + timeInChina(end) :
  timeInChina(start) + '–次日 ' + timeInChina(end);

export function WorkSchedulePanel({ staff, linkQuery = '', section = false }: { staff: string; linkQuery?: string; section?: boolean }) {
  const [day, setDay] = useState(dateInChina);
  const query = useQuery({ queryKey: ['work-schedule', staff, day], queryFn: () => workSchedule(staff, day), retry: false, staleTime: 15000 });
  const visits = query.data?.visits ?? [];
  const busy = query.data?.busy ?? [];
  const days = query.data ? Array.from({ length: 7 }, (_, index) => {
    const start = Date.parse(query.data!.from) + index * 86400000;
    const end = start + 86400000;
    const touches = (item: { start: string; end: string }) => Date.parse(item.start) < end && Date.parse(item.end) > start;
    return {
      start,
      visits: visits.filter((item) => touches(item.appointment)),
      busy: busy.filter(touches).map((item) => ({
        start: new Date(Math.max(start, Date.parse(item.start))).toISOString(),
        end: new Date(Math.min(end, Date.parse(item.end))).toISOString(),
      })),
    };
  }) : [];
  return <section className="work-panel work-schedule" id={section ? 'my-visit-schedule' : undefined}>
    {section && <h2><CalendarClock size={18} />我的日程</h2>}
    <div className="work-schedule-date">
      <label htmlFor="schedule-day">起始日期</label>
      <input id="schedule-day" type="date" value={day} onChange={(event) => {
        if (event.target.value) setDay(event.target.value);
      }} />
      <Button variant="outline" size="sm" onClick={() => query.refetch()} disabled={query.isFetching}>刷新</Button>
    </div>
    {query.isPending && <p className="work-muted" role="status">正在查询未来 7 天的安排…</p>}
    {query.isError && <p className="work-error" role="alert">暂时无法读取工单日程，请重试。</p>}
    {query.data && <p className="work-muted">{query.data.calendarAvailable ? '未来 7 天 · 上门预约和飞书主日历忙碌时段' :
      '未来 7 天 · 飞书忙闲暂不可用，以下显示已登记的上门预约。'}</p>}
    {days.filter((entry) => entry.visits.length || entry.busy.length).map((entry) => <div className="work-schedule-day" key={entry.start}>
      <h3>{dateFormat.format(new Date(entry.start))}</h3>
      <ul>
        {entry.visits.map((item) => <li className="work-schedule-visit" key={item.id}>
          <time>{rangeLabel(item.appointment.start, item.appointment.end)}</time>
          <Link to={'/my-work-orders/' + item.id + linkQuery}>{item.projectName} · {item.number}</Link>
          <span>{workStatuses[item.status]}</span>
        </li>)}
        {entry.busy.map((slot, index) => <li key={index}>
          <time>{rangeLabel(slot.start, slot.end)}</time><span>飞书日历忙碌</span>
        </li>)}
      </ul>
    </div>)}
    {query.data && !visits.length && !busy.length && <p className="work-empty">这段时间暂无可显示的安排。</p>}
  </section>;
}
