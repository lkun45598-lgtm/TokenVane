import { invoke } from "@tauri-apps/api/core";

export interface ReadyUpdate {
  version: string;
  notes: string;
  name: string;
  size: number;
}

export interface AutoUpdateStatus {
  supported: boolean;
  downloading: boolean;
  ready: ReadyUpdate | null;
  routingInUse: boolean;
}

export interface DownloadProgress {
  downloaded: number;
  total: number;
}

export const RELEASES_URL =
  "https://github.com/lkun45598-lgtm/TokenVane/releases";
export const checkForUpdate = () =>
  invoke<ReadyUpdate | null>("check_tokenvane_release");
