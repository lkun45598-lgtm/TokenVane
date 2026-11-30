import { config as ui } from "./wdio.ui.conf";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { spawnSync } from "node:child_process";
import { createServer, type Server } from "node:http";
let server:Server | undefined;

export const config:WebdriverIO.Config = {
  ...ui,
  specs:['./e2e/antigravity-usage.spec.ts'],
  async onPrepare() {
    if(typeof ui.onPrepare === 'function') await ui.onPrepare.call(this,{},[]);
    if(process.env.CODEX_USAGE_ANTIGRAVITY_LIVE === '1') { delete process.env.CODEX_USAGE_ANTIGRAVITY_TEST_ROOT; return; }
    const root=resolve('.ui-e2e/antigravity');
    process.env.CODEX_USAGE_ANTIGRAVITY_TEST_ROOT=root;
    mkdirSync(join(root,'daemon'),{recursive:true});
    const result=spawnSync('python',[resolve('e2e/fixtures/antigravity.py'),root],{encoding:'utf8'});
    if(result.status!==0)throw new Error(result.stderr || 'Failed to create SQLite fixtures');
    server=createServer((request,response)=>{
      if(request.url!=='/exa.language_server_pb.LanguageServerService/GetUserStatus' || request.headers['x-codeium-csrf-token']!=='fixture-token') {response.writeHead(403);response.end();return;}
      response.setHeader('Content-Type','application/json');
      response.end(JSON.stringify({userStatus:{email:'must-not-be-saved@example.invalid',planStatus:{planInfo:{planName:'Synthetic plan'}},cascadeModelConfigData:{clientModelConfigs:[{label:'Claude fixture',modelId:'claude-fixture',quotaInfo:{remainingFraction:.465,resetTime:'2026-12-01T13:26:48Z'}},{label:'Unknown fixture',quotaInfo:{}},{label:'Exhausted fixture',quotaInfo:{resetTime:'2026-12-01T13:26:48Z'}}]}}}));
    });
    await new Promise<void>(resolve=>server!.listen(0,'127.0.0.1',resolve));
    const address=server.address();
    if(!address || typeof address==='string')throw new Error('Missing fixture port');
    writeFileSync(join(root,'daemon/hub_fixture.json'),JSON.stringify({httpPort:address.port,csrfToken:'fixture-token'}));
  },
  async onComplete(){if(server)await new Promise<void>(resolve=>server!.close(()=>resolve()));},
};
