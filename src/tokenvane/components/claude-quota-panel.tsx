import {useEffect,useRef,useState} from "react";
import {invoke} from "@tauri-apps/api/core";
import {useTranslation} from "react-i18next";
import {Button} from "@/components/ui/button";
import {openUrl} from "@/tokenvane/lib/api";

type Profile={id:string;path:string;credentialFileFound:boolean};
type Quota={profileId:string;checkedAt:string;plan:string;windows:{key:string;label:string;usedPercent:number|null;remainingPercent:number|null;resetsAt:string|null}[]};

export function ClaudeQuotaPanel(){
  const {i18n}=useTranslation(),zh=i18n.language.startsWith("zh");
  const [profiles,setProfiles]=useState<Profile[]>([]),[selected,setSelected]=useState("");
  const [snapshot,setSnapshot]=useState<Quota|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
  const generation=useRef(0);
  const detect=async()=>{try{const result=await invoke<Profile[]>("get_claude_profiles");setProfiles(result);setSelected(value=>result.some(item=>item.id===value)?value:result[0]?.id??"");}catch(e){setError(String(e));}};
  useEffect(()=>{void detect();},[]);
  useEffect(()=>{
    const id=++generation.current;setSnapshot(null);setError("");setBusy(false);
    if(selected)void invoke<Quota|null>("get_cached_claude_quota",{profileId:selected}).then(value=>{if(generation.current===id)setSnapshot(value);}).catch(e=>{if(generation.current===id)setError(String(e));});
    return()=>{generation.current++;};
  },[selected]);
  const refresh=async()=>{
    if(busy||!selected)return;const id=++generation.current;setBusy(true);setError("");
    try{
      const cached=await invoke<Quota|null>("get_cached_claude_quota",{profileId:selected});
      if(id!==generation.current)return;setSnapshot(cached);
      const value=await invoke<Quota>("fetch_claude_quota",{profileId:selected,force:true});
      if(id===generation.current)setSnapshot(value);
    }catch(e){const cached=await invoke<Quota|null>("get_cached_claude_quota",{profileId:selected}).catch(()=>null);if(id===generation.current){setSnapshot(cached);setError(String(e));}}finally{if(id===generation.current)setBusy(false);}
  };
  const profile=profiles.find(item=>item.id===selected);
  return <section className="workspace-panel space-y-5 p-5" data-testid="claude-quota-panel"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-base font-semibold">Claude Code · {zh?"订阅额度":"Subscription quota"}</h2><p className="mt-2 text-xs leading-relaxed text-muted-foreground">{zh?"5 小时、每周及模型专项额度":"Uses the local Claude Code subscription sign-in for session, weekly and model limits."}</p></div><Button size="sm" disabled={busy||!selected} onClick={()=>void refresh()}>{busy?(zh?"查询中…":"Checking…"):(zh?"刷新 Claude 额度":"Refresh Claude quota")}</Button></div><div className="flex flex-wrap items-end gap-3"><label className="min-w-60 max-w-2xl flex-1 text-xs text-muted-foreground">{zh?"Claude 账号":"Claude profile / account"}<select aria-label={zh?"Claude 账号配置":"Claude account profile"} className="mt-2 h-10 w-full rounded-md border border-border bg-surface px-3 text-sm text-foreground" value={selected} title={profile?.path} onChange={e=>setSelected(e.target.value)}>{profiles.map((item,index)=><option key={item.id} value={item.id}>{profiles.length===1?(zh?"本机 Claude Code":"Local Claude Code"):`${zh?"配置":"Profile"} ${index+1} (${item.path.split(/[\\/]/).filter(Boolean).at(-1)})`}</option>)}</select></label><Button size="sm" variant="outline" disabled={busy} onClick={()=>void detect()}>{zh?"重新检测登录":"Detect sign-in"}</Button><Button size="sm" variant="ghost" onClick={()=>void openUrl("https://code.claude.com/docs/en/authentication")}>{zh?"查看登录说明":"Sign-in instructions"}</Button></div><p className="text-xs text-muted-foreground">{profile?.credentialFileFound?(zh?"已检测到本机登录配置":"Credentials detected; refresh to check availability."):(zh?"未检测到订阅登录。请先在 Claude Code 中运行 claude auth login；没有登录也能统计已保存日志。":"No subscription sign-in found. Run claude auth login; saved usage logs remain available.")}</p>{error?<p role="alert" className="text-sm text-error-foreground">{error}</p>:null}{snapshot?<><p className="text-xs text-muted-foreground">{snapshot.plan?`${snapshot.plan} · `:""}{zh?"上次成功查询":"Last successful query"} {new Date(snapshot.checkedAt).toLocaleString(i18n.language)}</p><div className="grid gap-3 content-md:grid-cols-2 content-lg:grid-cols-3">{snapshot.windows.map(window=><div key={window.key} data-testid={`claude-quota-${window.key}`} className="rounded-lg border border-border p-4"><h3 className="text-sm font-medium">{window.label}</h3><p className="mt-3 text-2xl font-semibold tabular-nums">{window.remainingPercent===null?"—":`${Number(window.remainingPercent.toFixed(2))}%`} <span className="text-xs font-normal text-muted-foreground">{zh?"剩余":"remaining"}</span></p><p className="mt-2 text-xs text-muted-foreground">{window.usedPercent===null?(zh?"服务未提供使用比例":"Usage fraction unavailable"):`${zh?"已用":"Used"} ${window.usedPercent}%`}</p><p className="mt-2 text-xs text-muted-foreground">{window.resetsAt?`${zh?"重置":"Resets"} ${new Date(window.resetsAt).toLocaleString(i18n.language)}${Date.parse(window.resetsAt)<=Date.now()?(zh?" · 已过重置时间，需重新查询":" · Refresh required"):""}`:(zh?"重置时间未提供":"Reset time unavailable")}</p></div>)}</div></>:<p className="text-sm text-muted-foreground">{zh?"暂无额度数据，请刷新查询。":"No quota data. Refresh to check availability."}</p>}<details className="border-t border-border pt-4 text-xs text-muted-foreground"><summary className="cursor-pointer">{zh?"额度说明":"About quotas"}</summary><p className="mt-3 leading-relaxed">{zh?"仅支持 Claude 订阅账号。API Key 和第三方服务不提供此额度；查询失败保留同一账号的上次成功结果。":"Subscription quotas are separate from historical tokens and estimated USD. API keys and other providers do not supply Claude subscription limits. Cached results are scoped to the same account."}</p></details></section>;
}
