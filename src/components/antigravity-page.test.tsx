// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import { AntigravityPage } from "./antigravity-page";
import type { AntigravityUsage } from "@/lib/antigravity-usage";

const mocks = vi.hoisted(() => ({ scan:vi.fn(), quota:vi.fn() }));
vi.mock('@/lib/antigravity-usage',async importOriginal => ({...await importOriginal<typeof import('@/lib/antigravity-usage')>(),fetchAntigravityUsage:mocks.scan,refreshAntigravityQuota:mocks.quota}));
const snapshot:AntigravityUsage = {scannedAt:new Date().toISOString(),roots:['/fixture'],databasesFound:1,databasesRead:1,warnings:[],rows:[{date:'2026-11-29',client:'antigravity',model:'claude-fixture',project:'/project',inputTokens:330,cachedInputTokens:200,cacheWriteInputTokens:30,outputTokens:45,totalTokens:375,requests:1}],quota:{checkedAt:'2026-11-29T00:00:00Z',plan:'Test plan',models:[{label:'Claude fixture',modelId:'claude-fixture',remainingFraction:.465,resetTime:'2026-12-01T13:26:48Z'},{label:'Unknown fixture',modelId:'unknown',remainingFraction:null,resetTime:null}]}};

describe('Antigravity page',()=>{
  beforeEach(async()=>{vi.clearAllMocks();await i18n.changeLanguage('zh');mocks.scan.mockResolvedValue(snapshot);mocks.quota.mockResolvedValue(snapshot.quota);});
  it('keeps last known quota visible when Antigravity is closed',async()=>{
    mocks.quota.mockRejectedValue(new Error('Antigravity is closed'));
    render(<AntigravityPage/>);
    await screen.findByText('46.5%');
    await waitFor(()=>expect(screen.getByRole('alert')).toHaveTextContent('可能已变化'));
    expect(screen.getByText('Unknown fixture')).toBeInTheDocument();
    expect(screen.getByText('未知')).toBeInTheDocument();
    expect(screen.getByTestId('antigravity-total')).toHaveTextContent('375');
    expect(screen.queryByText('100.0%')).not.toBeInTheDocument();
  });
  it('retains readable usage when a rescan fails',async()=>{
    render(<AntigravityPage/>);
    await screen.findByRole('cell',{name:/claude-fixture/});
    mocks.scan.mockRejectedValue(new Error('database busy'));
    await userEvent.click(screen.getByRole('button',{name:'刷新本地用量'}));
    await waitFor(()=>expect(screen.getByRole('alert')).toHaveTextContent('上次成功数据'));
    expect(screen.getByTestId('antigravity-total')).toHaveTextContent('375');
  });
  it('does not present an absent local database as proof of no usage',async()=>{
    mocks.scan.mockResolvedValue({...snapshot,databasesFound:0,databasesRead:0,rows:[],quota:null});
    mocks.quota.mockRejectedValue(new Error('Open Antigravity first'));
    render(<AntigravityPage/>);
    await screen.findByText(/这不代表没有使用过 Antigravity/);
    await screen.findByText(/这不代表余额为零/);
  });
});
