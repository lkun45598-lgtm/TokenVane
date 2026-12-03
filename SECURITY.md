# 安全问题反馈

本文件适用于 TokenVane。请使用 [本仓库的安全页面](https://github.com/lkun45598-lgtm/TokenVane/security)，不要把问题发给上游项目当作 TokenVane 的反馈。

## 报告方式

若仓库提供私密漏洞报告入口，请优先使用。若没有私密入口，可先在 [Issues](https://github.com/lkun45598-lgtm/TokenVane/issues) 提交不含漏洞细节的联系请求，约定私密沟通方式后再提供复现材料。

不要在公开 Issue、截图或日志中提交 API Key、OAuth 令牌、账号文件、SSH 私钥或未修复漏洞的利用细节。仅用合成凭据提供最小复现，并说明 TokenVane 版本、系统、触发步骤和影响范围。

## 维护范围

优先调查当前稳定版中的问题，包括账号凭据存储与切换、客户端配置写入、SSH 采集、本地代理、导入数据、界面展示及构建发布流程。

修复进度取决于问题的可复现性与影响，不沿用 CC Switch 的响应时限承诺。已发布修复在 [TokenVane Releases](https://github.com/lkun45598-lgtm/TokenVane/releases) 中说明。
