import {useTranslation} from "react-i18next";
import {Button} from "@/components/ui/button";
import {settingsApi} from "@/lib/api/settings";
import logo from "@/assets/tokenvane.svg";

export function TokenVaneAbout(){
  const {i18n}=useTranslation(),zh=i18n.language.startsWith("zh");
  return <div className="space-y-6 rounded-panel border bg-surface p-6">
    <div className="flex items-center gap-4"><img src={logo} alt="" className="h-12 w-12"/><div><h2 className="text-title">TokenVane 8.0.0</h2><p className="mt-1 text-body text-fg-2">{zh?"客户端管理与跨设备用量统计":"Client management and cross-device usage analytics"}</p></div></div>
    <p className="text-body text-fg-2">{zh?"基于 CC Switch 4.0.46，保留 MIT 许可与作者署名。整合 TokenVane 的本机、服务器统计及模型估价。":"Based on CC Switch 4.0.46 under the MIT license, with TokenVane local and remote analytics and model cost estimation."}</p>
    <p className="text-caption text-fg-3">{zh?"上游版本":"Upstream revision"} · 5637b12ec316</p>
    <div className="flex flex-wrap gap-2"><Button variant="neutral" onClick={()=>void settingsApi.openExternal("https://github.com/farion1231/cc-switch")}>{zh?"CC Switch 源码":"CC Switch source"}</Button><Button variant="neutral" onClick={()=>void settingsApi.openExternal("https://github.com/lkun45598-lgtm/TokenVane")}>{zh?"TokenVane 项目":"TokenVane project"}</Button></div>
    <p className="border-t pt-4 text-caption text-fg-2">{zh?"本地整合版。后续更新通过 TokenVane 发布渠道提供。":"Local integrated build. Future updates will use TokenVane's release channel."}</p>
  </div>;
}
