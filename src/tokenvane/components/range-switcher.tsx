import {useState} from "react";
import {useTranslation} from "react-i18next";
import {ChevronDown} from "lucide-react";
import {DropdownMenu,DropdownMenuContent,DropdownMenuItem,DropdownMenuTrigger} from "@/components/ui/dropdown-menu";
import {Popover,PopoverContent,PopoverTrigger} from "@/components/ui/popover";
import {Button} from "@/components/ui/button";
import { validDate } from "../lib/workspace-time";
export function RangeSwitcher({value,onChange,allowAll=false,triggerLabel,today=new Date().toLocaleDateString("en-CA")}:{value:string;onChange:(value:string)=>void;allowAll?:boolean;triggerLabel?:string;today?:string}){
  const {i18n}=useTranslation(),zh=i18n.language.startsWith("zh");
  const [start,setStart]=useState(today),[end,setEnd]=useState(today),[open,setOpen]=useState(false);
  return <div className="flex items-center gap-2"><DropdownMenu><DropdownMenuTrigger asChild><Button variant="outline" size="sm" aria-label={zh?"更多统计周期":"More usage periods"}>{triggerLabel??(zh?"时间范围":"Date range")}<ChevronDown className="size-3.5"/></Button></DropdownMenuTrigger><DropdownMenuContent>
    {allowAll?<DropdownMenuItem onSelect={()=>onChange("all")}>{zh?"全部历史":"All history"}</DropdownMenuItem>:null}
    {[1,2,7,14,30,60,90,180,365].map(days=><DropdownMenuItem key={days} onSelect={()=>onChange(`${days}d`)}>{zh?`最近 ${days} 天`:`Last ${days} days`}</DropdownMenuItem>)}
    <DropdownMenuItem onSelect={()=>{
      const [from, to] = value.startsWith("custom:") ? value.slice(7).split("_") : [today, today];
      setStart(from); setEnd(to); setOpen(true);
    }}>{zh?"自定义日期…":"Custom dates…"}</DropdownMenuItem>
  </DropdownMenuContent></DropdownMenu><Popover open={open} onOpenChange={setOpen}><PopoverTrigger asChild><span/></PopoverTrigger><PopoverContent className="w-72 space-y-3" aria-label={zh?"自定义日期范围":"Custom date range"}>
    <label className="block space-y-1 text-sm"><span>{zh?"开始日期":"Start date"}</span><input className="h-9 w-full rounded-control border bg-surface px-2" type="date" value={start} max={end} onChange={e=>setStart(e.target.value)}/></label>
    <label className="block space-y-1 text-sm"><span>{zh?"结束日期":"End date"}</span><input className="h-9 w-full rounded-control border bg-surface px-2" type="date" value={end} min={start} max={today} onChange={e=>setEnd(e.target.value)}/></label>
    <Button className="w-full" size="sm" disabled={!validDate(start)||!validDate(end)||start>end||end>today} onClick={()=>{onChange(`custom:${start}_${end}`);setOpen(false);}}>{zh?"应用范围":"Apply range"}</Button>
  </PopoverContent></Popover></div>;
}
