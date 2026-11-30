// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import { ServersPage } from "./servers-page";
import type { RemoteStatus } from "@/lib/remote-usage";
vi.mock("@tauri-apps/api/core",()=>({invoke:vi.fn(async(command:string)=>command==="get_remote_auto_sync"?{enabled:false,intervalMinutes:5,attempts:{}}:{available:true,ready:false,keys:0})}));
vi.mock("@tauri-apps/api/event",()=>({listen:vi.fn(async()=>()=>{})}));
const mocks=vi.hoisted(()=>({fetch:vi.fn(),sync:vi.fn(),save:vi.fn()}));
vi.mock('@/lib/remote-usage',async importOriginal=>({...(await importOriginal<typeof import('@/lib/remote-usage')>()),fetchRemoteUsage:mocks.fetch,syncRemoteUsage:mocks.sync,saveRemoteSources:mocks.save}));

const snapshot:RemoteStatus={source:{id:'server-2202',label:'服务器 2202',host:'example',port:2202,user:'lz',identityFile:'',projectRoots:[],extraRoots:[]},hostName:'test',scannedAt:new Date().toISOString(),roots:[],warnings:[],filesScanned:1,filesReused:0,elapsedMs:10,rows:[{date:'2026-11-29',client:'claude-code',model:'qwen-test',project:'/project',inputTokens:100,cachedInputTokens:80,cacheWriteInputTokens:10,outputTokens:20,totalTokens:120,requests:1}]};

describe('server usage page',()=>{
  beforeEach(async()=>{vi.clearAllMocks();await i18n.changeLanguage('zh');mocks.fetch.mockResolvedValue([snapshot]);});
  it('keeps cached totals visible after an SSH error and explains the state',async()=>{
    mocks.sync.mockRejectedValue(new Error('SSH key locked'));
    render(<ServersPage/>);await screen.findByRole('cell',{name:/qwen-test/});
    const before=screen.getAllByText('120').length;
    await userEvent.click(screen.getByRole('button',{name:'同步 2202'}));
    await waitFor(()=>expect(screen.getByRole('alert')).toHaveTextContent('当前显示上次成功数据'));
    expect(screen.getAllByText('120')).toHaveLength(before);
  });
  it('does not claim zero API usage when no API logs are available',async()=>{
    render(<ServersPage/>);await screen.findByRole('cell',{name:/qwen-test/});
    await userEvent.selectOptions(screen.getByRole('combobox',{name:'客户端筛选'}),'api');
    expect(screen.getByText(/这不代表没有发生调用/)).toBeInTheDocument();
    expect(screen.queryByRole('cell',{name:/qwen-test/})).not.toBeInTheDocument();
  });
});
