import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import timezone from "dayjs/plugin/timezone";
import type {UsageRecord} from "./unified-usage";
dayjs.extend(utc);dayjs.extend(timezone);

export type CalendarPeriod="day"|"week"|"month"|"year";
export type TimeWindow={kind:CalendarPeriod|"24h"|"all"|"custom";anchor:string;startDate:string;endDate:string;start:number;end:number;timezone:string};
export const validTimestamp=(row:UsageRecord):row is UsageRecord&{timestamp:number}=>Number.isSafeInteger(row.timestamp)&&row.timestamp!>0;
const calendar=(date:string)=>dayjs.utc(date);
export const validDate = (date: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(date) && calendar(date).format("YYYY-MM-DD") === date;
const midnight=(date:string,zone:string)=>dayjs.tz(`${date}T00:00:00`,zone).valueOf();
export function workspaceTimeWindow(range:string,zone="Asia/Shanghai",now=Date.now()):TimeWindow{
  const today=dayjs(now).tz(zone).format("YYYY-MM-DD");
  const match=/^(day|week|month|year):(\d{4}-\d{2}-\d{2})$/.exec(range);
  const kind:TimeWindow["kind"]=match?match[1] as CalendarPeriod:range==="24h"?"24h":range==="all"?"all":"custom";
  const anchor=match?.[2]??today;
  let first=anchor,last=anchor;
  if(kind==="all")return {kind,anchor,startDate:"0000-01-01",endDate:today,start:-Infinity,end:now+1,timezone:zone};
  if(kind==="24h")return {kind,anchor,startDate:dayjs(now-86_400_000).tz(zone).format("YYYY-MM-DD"),endDate:today,start:now-86_400_000,end:now+1,timezone:zone};
  if(kind==="week"){first=calendar(anchor).subtract((calendar(anchor).day()+6)%7,"day").format("YYYY-MM-DD");last=calendar(first).add(6,"day").format("YYYY-MM-DD");}
  if(kind==="month"){first=calendar(anchor).startOf("month").format("YYYY-MM-DD");last=calendar(anchor).endOf("month").format("YYYY-MM-DD");}
  if(kind==="year"){first=anchor.slice(0,4)+"-01-01";last=anchor.slice(0,4)+"-12-31";}
  if(kind==="custom"){
    if(range.startsWith("custom:"))[first,last]=range.slice(7).split("_");
    else {first=calendar(today).subtract(Math.max(0,parseInt(range,10)-1),"day").format("YYYY-MM-DD");last=today;}
  }
  return {kind,anchor,startDate:first,endDate:last,start:midnight(first,zone),end:midnight(calendar(last).add(1,"day").format("YYYY-MM-DD"),zone),timezone:zone};
}
export function selectWorkspaceRows(rows:UsageRecord[],window:TimeWindow){
  return rows.filter(row=>{
    if(window.kind==="24h")return validTimestamp(row)&&row.timestamp>=window.start&&row.timestamp<window.end;
    // Date-only retained records remain in day/week/month/year totals. Their
    // unknown hour is reported separately instead of inventing a timestamp.
    return row.date>=window.startDate&&row.date<=window.endDate;
  });
}
export const shiftWorkspacePeriod=(window:TimeWindow,delta:number)=>`${window.kind}:${calendar(window.anchor).add(delta,window.kind as CalendarPeriod).format("YYYY-MM-DD")}`;
export function hourlyWorkspacePoints(window: TimeWindow) {
  const rolling = window.kind === "24h";
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: window.timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
  const points = [];
  // Days can contain 23 or 25 elapsed hours. Include the last instant of a
  // rolling window in its final bucket without adding a 25th bucket.
  const end = rolling ? window.start + 86_400_000 : window.end;
  for (let start = window.start; start < end; start += 3_600_000) {
    const prefix = rolling ? dayjs(start).tz(window.timezone).format("MM-DD ") : "";
    points.push({ date: String(start), label: prefix + time.format(start), start, tokens: 0, cost: 0 });
  }
  return points;
}
