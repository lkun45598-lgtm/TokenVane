import { describe, expect, it } from "vitest";
import dayjs from "dayjs";
import { remoteDailyTrend, selectRemoteRows, sumRemoteRows, type RemoteStatus, type RemoteUsageRow } from "./remote-usage";

const row: RemoteUsageRow = { date:"2026-11-29",client:"claude-code",model:"qwen-test",project:"/project",inputTokens:125,cachedInputTokens:100,cacheWriteInputTokens:20,outputTokens:30,totalTokens:155,requests:1 };
const status = (id:string,rows:RemoteUsageRow[]): RemoteStatus => ({ source:{id,label:id,host:"example",port:2202,user:"lz",identityFile:"",projectRoots:[],extraRoots:[]},hostName:"example",scannedAt:"",roots:[],warnings:[],filesScanned:0,filesReused:0,elapsedMs:0,rows });

describe("server usage selection", () => {
  it("filters dates, hosts, clients and actual model without renaming Claude Code's model", () => {
    const statuses=[status('a',[row,{...row,date:'2026-01-01'}]),status('b',[{...row,client:'api',model:'claude-test'}])];
    expect(selectRemoteRows(statuses,'all','all','all','all',dayjs('2026-11-29'))).toHaveLength(3);
    const selected=selectRemoteRows(statuses,'1d','a','claude-code','qwen-test',dayjs('2026-11-29'));
    expect(selected).toHaveLength(1); expect(selected[0].model).toBe('qwen-test');
    expect(selectRemoteRows(statuses,'custom:2026-01-01_2026-01-01','all','all','all',dayjs('2026-11-29'))).toHaveLength(1);
  });
  it("does not add cache tokens a second time to total input", () => {
    const total=sumRemoteRows([row,row]); expect(total.inputTokens).toBe(250); expect(total.totalTokens).toBe(310);
    expect(total.cachedInputTokens).toBe(200); expect(total.cacheWriteInputTokens).toBe(40);
    expect(remoteDailyTrend([row,{...row,client:'api'}])).toEqual([{date:'2026-11-29',codex:0,'claude-code':155,api:155}]);
  });
});
