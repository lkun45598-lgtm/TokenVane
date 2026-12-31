import {useCallback,useEffect,useState} from "react";
import {invoke} from "@tauri-apps/api/core";
import {listen} from "@tauri-apps/api/event";
import {useTranslation} from "react-i18next";
import {Button} from "@/components/ui/button";

export type AutoSync={enabled:boolean;intervalMinutes:number;attempts:Record<string,{running:boolean;attemptedAt:string;finishedAt:string;error:string|null}>};
export function useRemoteAutoSync(){
  const [state,setState]=useState<AutoSync|null>(null),[error,setError]=useState("");
  const refresh=useCallback(async()=>{try{setState(await invoke<AutoSync>("get_remote_auto_sync"));setError("");}catch(e){setError(String(e));}},[]);
  useEffect(()=>{let active=true;const poll=()=>{if(active)void refresh();};poll();const timer=window.setInterval(poll,2000);const unlisten=listen("remote-usage-sync-updated",poll).catch(()=>()=>{});return()=>{active=false;clearInterval(timer);void unlisten.then(stop=>stop());};},[refresh]);
  const toggle=async(enabled:boolean)=>{try{await invoke("set_remote_auto_sync",{enabled,intervalMinutes:5});await refresh();}catch(e){setError(String(e));}};
  return {state,error,toggle};
}

export function RemoteAutoSync({state,error,onToggle}:{state:AutoSync|null;error:string;onToggle:(enabled:boolean)=>Promise<void>}){
  const {i18n}=useTranslation(),zh=i18n.language.startsWith("zh");
  const [agent,setAgent]=useState<{available:boolean;ready:boolean;keys:number;platform?:string}|null>(null),[setupError,setSetupError]=useState(""),[opened,setOpened]=useState(false);
  const mac=agent?.platform==="macos"||(!agent?.platform&&/Mac/.test(navigator.platform));
  const check=async()=>{try{setAgent(await invoke("get_ssh_agent_status"));setSetupError("");}catch(e){setSetupError(String(e));}};
  useEffect(()=>{void check();},[]);
  return <section className="workspace-panel space-y-3 p-4" data-testid="remote-auto-sync"><label className="flex items-center gap-2 text-sm font-medium"><input aria-label={zh?"软件运行期间自动同步服务器":"Sync servers while the app runs"} type="checkbox" checked={state?.enabled??false} disabled={!state} onChange={e=>void onToggle(e.target.checked)}/>{zh?"软件运行期间自动同步服务器":"Sync servers while the app runs"}</label><p className="text-xs leading-relaxed text-muted-foreground">{zh?"开启后立即同步，每 5 分钟更新；仅在软件运行期间执行。":"Sync immediately, then every 5 minutes across pages. Stops when the app exits. Failed reads keep the previous snapshot."}</p><div className="flex flex-wrap items-center gap-2"><span data-testid="ssh-agent-status" className="text-xs text-muted-foreground">{agent?.ready?(zh?`SSH 认证已就绪 · ${agent.keys} 个密钥`:`SSH key agent ready · ${agent.keys} keys`):(zh?"SSH 认证待配置":"SSH key agent is not ready. Configure your local key to connect.")}</span><Button size="sm" variant="outline" onClick={()=>void invoke("open_ssh_agent_setup").then(()=>setOpened(true)).catch(e=>setSetupError(String(e)))}>{zh?"配置 SSH 密钥代理":"Set up SSH key agent"}</Button><Button size="sm" variant="ghost" onClick={()=>void check()}>{zh?"重新检查代理":"Check agent"}</Button></div>{opened?<p role="status" className="text-xs leading-relaxed text-muted-foreground">{mac?(zh?"已打开终端。在终端中输入私钥口令，由 macOS 钥匙串保存。完成后返回这里检查并启用自动同步。":"Terminal opened. Enter the key passphrase there; macOS Keychain stores it. Return here to check the agent and enable synchronization."):(zh?"已打开首次配置窗口。Windows 可能请求管理员批准启用代理服务；随后在该窗口输入私钥口令。完成后返回这里检查并启用自动同步。":"Setup opened. Windows may request permission to enable the agent service. Enter the key passphrase there, then return here to check and enable synchronization.")}</p>:null}{error||setupError?<p role="alert" className="text-xs text-error-foreground">{error||setupError}</p>:null}</section>;
}
