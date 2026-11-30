import { describe, expect, it } from "vitest";
import dayjs from "dayjs";
import { antigravityTrend, selectAntigravityRows } from "./antigravity-usage";
import type { RemoteUsageRow } from "./remote-usage";

const row: RemoteUsageRow = { date: '2026-11-28', client: 'antigravity', model: 'claude-test', project: 'D:/research', inputTokens: 330, cachedInputTokens: 200, cacheWriteInputTokens: 30, outputTokens: 45, totalTokens: 375, requests: 1 };
describe('Antigravity usage filters and trend', () => {
  it('keeps cached tokens disjoint when stacking the chart', () => {
    expect(antigravityTrend([row])).toEqual([{date:'2026-11-28',input:100,cache:230,output:45}]);
    const [day] = antigravityTrend([row, row]);
    expect(day.input + day.cache + day.output).toBe(row.totalTokens * 2);
  });
  it('filters dates, actual models and projects together', () => {
    const rows = [row, {...row,model:'gemini-test'}, {...row,project:'D:/other'}, {...row,date:'2026-11-27'}];
    expect(selectAntigravityRows(rows,'2d','claude-test','D:/research',dayjs('2026-11-29'))).toEqual([row]);
    expect(selectAntigravityRows(rows,'custom:2026-11-27_2026-11-27','all','all')).toEqual([{...row,date:'2026-11-27'}]);
  });
});
