import {config as universal} from "./wdio.universal.conf";
export const config:WebdriverIO.Config={...universal,specs:["./e2e/tokenvane.spec.ts"]};
