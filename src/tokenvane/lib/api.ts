import {settingsApi} from "@/lib/api/settings";
export const openUrl = (url: string) => settingsApi.openExternal(url);
