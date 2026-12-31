import {fireEvent,render,screen} from '@testing-library/react';
import {describe,expect,it,vi} from 'vitest';
import {AccountQuotaOverview,type AccountQuotaOverviewProps} from './AccountQuotaOverview';
import type {AccountQuotaRow} from '@/components/settings/auth/AccountQuota';

vi.mock('react-i18next',()=>({useTranslation:()=>({i18n:{language:'zh'},t:(key:string,options?:Record<string,unknown>)=>String(options?.defaultValue??key).replace(/\{\{(\w+)\}\}/g,(_,name)=>String(options?.[name]??''))+(options?.time?` ${options.time}`:'')})}));
const NOW=Date.parse('2026-12-02T12:00:00Z');
const rows:AccountQuotaRow[]=[
  {label:'5 小时',line:{key:'five_hour',text:'5 小时剩余 100%',value:'剩余 100%',emphasis:'100%',tone:'normal',left:100,bar:100,window:0,resetsAt:'2026-12-02T13:00:00Z'}},
  {label:'每周',line:{key:'seven_day',text:'每周剩余 84%',value:'剩余 84%',emphasis:'84%',tone:'normal',left:84,bar:84,window:2,resetsAt:'2026-12-09T12:00:00Z'}},
  {label:'重置',line:{key:'reset_credits',text:'剩余 2 次',value:'剩余 2 次',emphasis:'2 次',tone:'normal',left:Infinity,caption:'12月13日到期',breakdown:{title:'重置次数明细',openLabel:'查看重置次数明细',items:[{key:'one',label:'12月13日',value:'1 次',tone:'normal'},{key:'two',label:'12月26日',value:'1 次',tone:'normal'}],footer:[{key:'credits',label:'Credits',value:'10',tone:'normal'}]}}},
];
const defaults:AccountQuotaOverviewProps={state:{kind:'rows',rows},login:'测试账号',queriedAt:NOW-360_000,now:NOW,loading:false,onRefresh:vi.fn()};

describe('Home account quota presentation',()=>{
  it('keeps every quota, reset count, expiry caption and reset detail',()=>{
    render(<AccountQuotaOverview {...defaults}/>);
    expect(screen.getAllByRole('progressbar')).toHaveLength(2);
    expect(screen.getByRole('progressbar',{name:'5 小时 剩余 100%'})).toHaveAttribute('aria-valuenow','100');
    expect(screen.getByText('12月13日到期')).toBeVisible();
    expect(screen.getByText('2 次')).toBeVisible();
    fireEvent.click(screen.getByRole('button',{name:'查看重置次数明细'}));
    expect(screen.getByText('12月26日')).toBeVisible();expect(screen.getByText('Credits')).toBeVisible();expect(screen.getByText('10')).toBeVisible();
  });
  it('does not truncate additional tiers or account balance rows',()=>{
    const expanded=[...rows,{label:'模型专项',line:{...rows[0].line,key:'model-tier',value:'剩余 56%',left:56,bar:56}},{label:'余额',line:{key:'balance',text:'¥82.10',value:'¥82.10',tone:'plain' as const,left:Infinity}}];
    render(<AccountQuotaOverview {...defaults} state={{kind:'rows',rows:expanded}}/>);
    expect(screen.getAllByRole('progressbar')).toHaveLength(3);expect(screen.getByText('模型专项')).toBeVisible();expect(screen.getByText('¥82.10')).toBeVisible();
  });
  it('refreshes the same account and keeps its values visible while refreshing',()=>{
    const refresh=vi.fn();const {rerender}=render(<AccountQuotaOverview {...defaults} onRefresh={refresh}/>);
    fireEvent.click(screen.getByRole('button',{name:'刷新 测试账号 的额度'}));expect(refresh).toHaveBeenCalledOnce();
    rerender(<AccountQuotaOverview {...defaults} loading onRefresh={refresh}/>);
    expect(screen.getByRole('button',{name:'刷新 测试账号 的额度'})).toBeDisabled();expect(screen.getAllByRole('progressbar')).toHaveLength(2);
  });
  it('preserves non-current-account refresh restrictions and explains failures',()=>{
    const hint = "切到这个号后才能查最新额度";
    const refresh=vi.fn();const {rerender}=render(<AccountQuotaOverview {...defaults} refreshDisabled refreshHint={hint} onRefresh={refresh}/>);
    expect(screen.getByTitle(hint)).toBeVisible();
    fireEvent.click(screen.getByRole('button',{name:'刷新 测试账号 的额度'}));expect(refresh).not.toHaveBeenCalled();
    rerender(<AccountQuotaOverview {...defaults} state={{kind:'failed',reason:'登录已过期'}}/>);
    expect(screen.getByRole('alert')).toHaveTextContent('登录已过期');expect(screen.getByRole('button',{name:'刷新 测试账号 的额度'})).toBeEnabled();
  });
});
