//! 当前登录的 Antigravity 额度来自同账号桌面端的分组摘要或 agy 的 /usage。
//! 两条路径都只请求额度，不发模型请求，也不自行向 Google 发送登录凭据。

use std::process::{Output, Stdio};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use futures::future::try_join3;
use process_wrap::tokio::{ChildWrapper, CommandWrap, KillOnDrop};
use serde::Deserialize;
use tokio::io::{AsyncRead, AsyncReadExt};

use super::subscription::{CredentialStatus, QuotaTier, SubscriptionQuota};
use crate::tokenvane::antigravity_usage::{query_local_hub, roots};

const TOOL: &str = "agy";
const TIMEOUT: Duration = Duration::from_secs(30);

pub const TIER_AGY_GEMINI_FIVE_HOUR: &str = "agy_gemini_five_hour";
pub const TIER_AGY_GEMINI_WEEKLY: &str = "agy_gemini_weekly";
pub const TIER_AGY_GEMINI_ARGON_WEEKLY: &str = "agy_gemini_argon_weekly";
pub const TIER_AGY_THIRD_PARTY_FIVE_HOUR: &str = "agy_third_party_five_hour";
pub const TIER_AGY_THIRD_PARTY_WEEKLY: &str = "agy_third_party_weekly";

#[derive(Deserialize)]
struct UsageOutput {
    status: Option<String>,
    command: Option<UsageCommand>,
}

#[derive(Deserialize)]
struct UsageCommand {
    data: Option<UsageData>,
}

#[derive(Deserialize)]
struct UsageData {
    #[serde(default)]
    groups: Vec<UsageGroup>,
    #[serde(default)]
    buckets: Vec<UsageBucket>,
}

#[derive(Deserialize)]
struct UsageGroup {
    #[serde(default)]
    buckets: Vec<UsageBucket>,
}

#[derive(Deserialize)]
struct UsageBucket {
    #[serde(alias = "bucketId")]
    id: Option<String>,
    #[serde(alias = "remainingFraction")]
    remaining_fraction: Option<f64>,
    #[serde(alias = "resetTime")]
    reset_time: Option<String>,
    #[serde(default)]
    disabled: bool,
    window: Option<String>,
}

/// agy 的额度分组：Gemini 一组，Claude 和 GPT 共用一组，每组各有 5 小时和每周两档；
/// Pro 档的 Gemini 组另有 Gemini 4 Argon 单独的每周额度。
/// 不认识的桶（以后新增的组）跳过，免得显示成没有文案的档。
fn tier_name(bucket_id: &str) -> Option<&'static str> {
    match bucket_id {
        "gemini-5h" => Some(TIER_AGY_GEMINI_FIVE_HOUR),
        "gemini-weekly" => Some(TIER_AGY_GEMINI_WEEKLY),
        "gemini-argon-wtu-weekly" => Some(TIER_AGY_GEMINI_ARGON_WEEKLY),
        "3p-5h" => Some(TIER_AGY_THIRD_PARTY_FIVE_HOUR),
        "3p-weekly" => Some(TIER_AGY_THIRD_PARTY_WEEKLY),
        _ => None,
    }
}

fn sort_order(name: &str) -> usize {
    match name {
        TIER_AGY_GEMINI_FIVE_HOUR => 0,
        TIER_AGY_GEMINI_WEEKLY => 1,
        TIER_AGY_GEMINI_ARGON_WEEKLY => 2,
        TIER_AGY_THIRD_PARTY_FIVE_HOUR => 3,
        _ => 4,
    }
}

fn parse_usage(stdout: &[u8]) -> Option<Vec<QuotaTier>> {
    let output: UsageOutput = serde_json::from_slice(stdout).ok()?;
    if output.status.as_deref() != Some("SUCCESS") {
        return None;
    }
    collect_tiers(output.command?.data?)
}

/// 分组优先。只认明确的窗口，不能从模型的下次重置时间猜出是 5 小时还是每周。
fn collect_tiers(data: UsageData) -> Option<Vec<QuotaTier>> {
    let mut tiers: Vec<QuotaTier> = data
        .groups
        .into_iter()
        .flat_map(|group| group.buckets)
        .chain(data.buckets)
        .filter_map(|bucket| {
            let id = bucket.id.as_deref()?;
            let name = tier_name(id)?;
            let window = if id.ends_with("-5h") { "5h" } else { "weekly" };
            if bucket.disabled || bucket.window.as_deref().is_some_and(|w| w != window) {
                return None;
            }
            let remaining = bucket
                .remaining_fraction
                .filter(|v| (0.0..=1.0).contains(v))?;
            Some(QuotaTier {
                name: name.to_string(),
                utilization: (1.0 - remaining) * 100.0,
                resets_at: bucket
                    .reset_time
                    .filter(|v| chrono::DateTime::parse_from_rfc3339(v).is_ok()),
                used_value_usd: None,
                max_value_usd: None,
            })
        })
        .collect();
    if tiers.is_empty() {
        return None;
    }
    tiers.sort_by_key(|tier| sort_order(&tier.name));
    tiers.dedup_by(|a, b| a.name == b.name);
    Some(tiers)
}

/// 桌面摘要不带账号。必须在同一实例查询前后核对登录，避免从其他实例或
/// 切号中的旧会话拿到额度。原始状态、账号邮箱和会话密钥都不写入额度缓存。
fn desktop_quota(email: &str, homes: Vec<std::path::PathBuf>) -> Option<SubscriptionQuota> {
    let email = email.trim();
    if email.is_empty() {
        return None;
    }
    query_local_hub(homes, |hub| {
        let matches = |status: &serde_json::Value| {
            status
                .pointer("/userStatus/email")
                .and_then(|v| v.as_str())
                .is_some_and(|value| value.trim().eq_ignore_ascii_case(email))
        };
        let status = hub.status()?;
        if !matches(&status) {
            return None;
        }
        #[derive(Deserialize)]
        struct Summary {
            response: UsageData,
        }
        let summary: Summary = serde_json::from_value(hub.quota_summary()?).ok()?;
        let tiers = collect_tiers(summary.response)?;
        if !matches(&hub.status()?) {
            return None;
        }
        let plan = status
            .pointer("/userStatus/planStatus/planInfo/planName")
            .and_then(|v| v.as_str())
            .filter(|s| !s.is_empty())
            .map(str::to_owned);
        Some(success(tiers, plan))
    })
}

pub(crate) async fn current_account_quota(
    email: Option<String>,
) -> Result<SubscriptionQuota, String> {
    // agy_quota 已排除了网关和非当前账号。先查已运行的桌面端，失败再走 CLI。
    if let Some(email) = email {
        if let Some(quota) = tokio::task::spawn_blocking(move || desktop_quota(&email, roots()))
            .await
            .map_err(|_| "Antigravity desktop quota query failed".to_string())?
        {
            return Ok(quota);
        }
    }
    get_agy_subscription_quota().await
}

#[derive(Debug)]
enum CommandExecError {
    Io(std::io::Error),
    Timeout,
}

struct ChildTreeGuard(Option<Box<dyn ChildWrapper>>);

impl Drop for ChildTreeGuard {
    fn drop(&mut self) {
        if let Some(mut child) = self.0.take() {
            // Unix 上 ProcessGroupChild 不在 Drop 时发 killpg，必须显式调用 start_kill()
            let _ = child.start_kill();
        }
    }
}

async fn run_command_output(
    mut command: tokio::process::Command,
    timeout: Duration,
) -> Result<Output, CommandExecError> {
    command
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    let mut wrapped = CommandWrap::from(command);
    wrapped.wrap(KillOnDrop);
    // 超时或被取消时清理整棵子进程树，避免 Windows/Unix 上残留子进程
    #[cfg(unix)]
    wrapped.wrap(process_wrap::tokio::ProcessGroup::leader());
    #[cfg(windows)]
    {
        let mut flags = process_wrap::tokio::CreationFlags(Default::default());
        flags.0 .0 = 0x0800_0000; // CREATE_NO_WINDOW
        wrapped.wrap(flags).wrap(process_wrap::tokio::JobObject);
    }

    let mut guard = ChildTreeGuard(Some(wrapped.spawn().map_err(CommandExecError::Io)?));
    let outcome = tokio::time::timeout(timeout, async {
        async fn read_to_end<A: AsyncRead + Unpin>(io: &mut Option<A>) -> std::io::Result<Vec<u8>> {
            let mut vec = Vec::new();
            if let Some(io) = io.as_mut() {
                io.read_to_end(&mut vec).await?;
            }
            Ok(vec)
        }

        let mut stdout_pipe = guard.0.as_mut().expect("child present").stdout().take();
        let mut stderr_pipe = guard.0.as_mut().expect("child present").stderr().take();

        let child = guard.0.as_mut().expect("child present");
        let (status, stdout, stderr) = try_join3(
            child.wait(),
            read_to_end(&mut stdout_pipe),
            read_to_end(&mut stderr_pipe),
        )
        .await?;

        drop(stdout_pipe);
        drop(stderr_pipe);
        guard.0 = None;
        Ok::<_, std::io::Error>(Output {
            status,
            stdout,
            stderr,
        })
    })
    .await;

    match outcome {
        Ok(Ok(output)) => Ok(output),
        Ok(Err(error)) => Err(CommandExecError::Io(error)),
        Err(_) => Err(CommandExecError::Timeout),
    }
}

/// `config.json` 开着网关（启用的是第三方卡）：agy 走网关，官方登录没在用，`/usage` 只会
/// 返回空的额度组。按「只查正在用的登录」，这时谁的额度都不实时查。
pub(crate) async fn gateway_in_use() -> bool {
    tokio::task::spawn_blocking(crate::agy_config::live_gateway_enabled)
        .await
        .unwrap_or(false)
}

/// 由 `subscription::get_subscription_quota("agy")` 分发。没装 agy、或网关在用（官方登录没在用）
/// 时按「没有凭据」处理（卡片不显示）；超时、没登录或输出看不懂都写成查询失败，错误里不带
/// agy 的原始输出。
pub(crate) async fn get_agy_subscription_quota() -> Result<SubscriptionQuota, String> {
    if gateway_in_use().await {
        return Ok(SubscriptionQuota::not_found(TOOL));
    }
    let Some(bin) = tokio::task::spawn_blocking(crate::agy_config::real_agy_bin)
        .await
        .map_err(|e| e.to_string())?
    else {
        log::debug!("[AgyQuota] 未找到 agy 可执行文件，跳过额度查询");
        return Ok(SubscriptionQuota::not_found(TOOL));
    };
    // background_command 带上设置里的全局代理（agy 只认环境变量里的代理）；进程树的清理
    // 和 Windows 隐藏窗口由 run_command_output 负责。
    let mut command = crate::agy_config::background_command(&bin);
    command
        .args(["--print", "/usage", "--output-format", "json"])
        // 只问官方登录：GUI 进程里残留的 Key 会让 agy 改走 Key 模式。
        .env_remove("GEMINI_API_KEY")
        .env_remove("GOOGLE_GEMINI_BASE_URL");
    let output = match run_command_output(command, TIMEOUT).await {
        Ok(output) => output,
        Err(CommandExecError::Io(error)) => {
            log::warn!("[AgyQuota] 启动或执行 agy 失败: {error}");
            return Ok(SubscriptionQuota::not_found(TOOL));
        }
        Err(CommandExecError::Timeout) => {
            log::warn!("[AgyQuota] agy /usage 查询超时（{}s）", TIMEOUT.as_secs());
            return Err("Antigravity quota query timed out".to_string());
        }
    };
    let tiers = output
        .status
        .success()
        .then(|| parse_usage(&output.stdout))
        .flatten();
    let Some(tiers) = tiers else {
        log::warn!(
            "[AgyQuota] agy /usage 未返回有效额度（exit={:?}, stdout={}B, stderr={}B）",
            output.status.code(),
            output.stdout.len(),
            output.stderr.len()
        );
        return Ok(SubscriptionQuota::error(
            TOOL,
            CredentialStatus::Valid,
            "Antigravity did not return quota. Sign in with agy and try again.".to_string(),
        ));
    };
    Ok(success(tiers, None))
}

fn success(tiers: Vec<QuotaTier>, plan_name: Option<String>) -> SubscriptionQuota {
    SubscriptionQuota {
        tool: TOOL.to_string(),
        credential_status: CredentialStatus::Valid,
        credential_message: None,
        success: true,
        tiers,
        extra_usage: None,
        reset_credits: None,
        credits_balance: None,
        plan_name,
        error: None,
        queried_at: Some(now_millis()),
    }
}

fn now_millis() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as i64
}

#[cfg(test)]
mod tests {
    use super::*;

    // agy 1.4.3 `/usage --output-format json` 的真实结构（数值改过）
    const SAMPLE: &str = r#"{
      "conversation_id": "", "status": "SUCCESS", "response": "...",
      "usage": {"input_tokens": 0, "output_tokens": 0},
      "command": {"name": "usage", "data": {"description": "...", "groups": [
        {"name": "Gemini Models", "buckets": [
          {"id": "gemini-weekly", "window": "weekly", "remaining_fraction": 0.75, "reset_time": "2026-10-27T15:13:36Z"},
          {"id": "gemini-5h", "window": "5h", "remaining_fraction": 1, "reset_time": "2026-10-21T04:16:37Z"},
          {"id": "gemini-argon-wtu-weekly", "window": "weekly", "remaining_fraction": 0.8, "reset_time": "2026-10-27T18:00:00Z"}
        ]},
        {"name": "Claude and GPT models", "buckets": [
          {"id": "3p-weekly", "window": "weekly", "remaining_fraction": 0.1, "reset_time": "2026-10-27T23:16:37Z"},
          {"id": "3p-5h", "window": "5h", "remaining_fraction": 0, "reset_time": "2026-10-21T04:16:37Z"},
          {"id": "future-bucket", "remaining_fraction": 0.5}
        ]}
      ]}}
    }"#;

    #[test]
    fn keeps_each_group_and_window_as_its_own_tier() {
        let tiers = parse_usage(SAMPLE.as_bytes()).unwrap();
        let names: Vec<_> = tiers.iter().map(|t| t.name.as_str()).collect();
        assert_eq!(
            names,
            [
                TIER_AGY_GEMINI_FIVE_HOUR,
                TIER_AGY_GEMINI_WEEKLY,
                TIER_AGY_GEMINI_ARGON_WEEKLY,
                TIER_AGY_THIRD_PARTY_FIVE_HOUR,
                TIER_AGY_THIRD_PARTY_WEEKLY,
            ]
        );
        let used: Vec<_> = tiers.iter().map(|t| t.utilization.round()).collect();
        assert_eq!(used, [0.0, 25.0, 20.0, 100.0, 90.0]);
        assert_eq!(tiers[1].resets_at.as_deref(), Some("2026-10-27T15:13:36Z"));
        assert_eq!(tiers[2].resets_at.as_deref(), Some("2026-10-27T18:00:00Z"));
    }

    #[test]
    fn only_explicit_valid_windows_are_counted_once() {
        let data: UsageData = serde_json::from_value(serde_json::json!({
            "groups": [{"buckets": [
                {"bucketId":"gemini-5h","remainingFraction":0,"resetTime":"invalid"},
                {"bucketId":"gemini-weekly","remainingFraction":1.2},
                {"bucketId":"3p-5h","remainingFraction":0.3,"disabled":true},
                {"bucketId":"3p-weekly","window":"5h","remainingFraction":1},
                {"bucketId":"gemini-argon-wtu-weekly","resetTime":"2026-12-28T13:21:06Z"},
                {"bucketId":"unknown","remainingFraction":0.4}
            ]}],
            "buckets":[{"bucketId":"gemini-5h","remainingFraction":1}]
        }))
        .unwrap();
        let tiers = collect_tiers(data).unwrap();
        assert_eq!(tiers.len(), 1);
        assert_eq!(tiers[0].utilization, 100.);
        assert!(tiers[0].resets_at.is_none());
    }

    #[tokio::test]
    async fn desktop_requires_same_login_before_and_after_the_grouped_summary() {
        use axum::{http::HeaderMap, routing::post, Json, Router};
        use serde_json::json;
        use std::sync::atomic::{AtomicUsize, Ordering};
        use std::sync::Arc;

        let home = tempfile::tempdir().unwrap();
        let dir = home.path().join("daemon");
        std::fs::create_dir(&dir).unwrap();
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        std::fs::write(
            dir.join("hub_test.json"),
            json!({
                "httpPort": listener.local_addr().unwrap().port(), "csrfToken": "test-only"
            })
            .to_string(),
        )
        .unwrap();
        let reads = Arc::new(AtomicUsize::new(0));
        let count = reads.clone();
        let api = Router::new()
            .route("/GetUserStatus", post(move || {
                let n = count.fetch_add(1, Ordering::SeqCst);
                let email = if n == 4 { "other@example.org" } else { "active@example.org" };
                async move { Json(json!({"userStatus":{
                    "email": email, "planStatus":{"planInfo":{"planName":"Pro"}}
                }})) }
            }))
            .route("/RetrieveUserQuotaSummary", post(|headers: HeaderMap| async move {
                assert_eq!(headers["x-codeium-csrf-token"], "test-only");
                Json(json!({"response":{"groups":[
                    {"buckets":[
                        {"bucketId":"gemini-weekly","window":"weekly","remainingFraction":0.98},
                        {"bucketId":"gemini-5h","window":"5h","remainingFraction":0.75,"resetTime":"2026-12-28T13:21:06Z"}
                    ]},
                    {"buckets":[
                        {"bucketId":"3p-weekly","window":"weekly","remainingFraction":1},
                        {"bucketId":"3p-5h","window":"5h","remainingFraction":1}
                    ]}
                ]}}))
            }));
        let app = Router::new().nest("/exa.language_server_pb.LanguageServerService", api);
        let server = tokio::spawn(async move { axum::serve(listener, app).await.unwrap() });
        tokio::task::spawn_blocking(move || {
            let query = |email| desktop_quota(email, vec![home.path().to_owned()]);
            assert!(query("other@example.org").is_none());
            assert_eq!(reads.load(Ordering::SeqCst), 1);
            let quota = query("Active@example.org").unwrap();
            assert_eq!(quota.plan_name.as_deref(), Some("Pro"));
            assert_eq!(quota.tiers.len(), 4);
            assert_eq!(quota.tiers[0].name, TIER_AGY_GEMINI_FIVE_HOUR);
            assert_eq!(quota.tiers[0].utilization, 25.);
            assert_eq!(
                quota.tiers[0].resets_at.as_deref(),
                Some("2026-12-28T13:21:06Z")
            );
            assert_eq!(quota.tiers[2].name, TIER_AGY_THIRD_PARTY_FIVE_HOUR);
            assert!(quota.tiers[2].resets_at.is_none());
            let saved = serde_json::to_string(&quota).unwrap();
            assert!(!saved.contains("example.org") && !saved.contains("test-only"));
            assert!(query("active@example.org").is_none());
            assert_eq!(reads.load(Ordering::SeqCst), 5);
        })
        .await
        .unwrap();
        server.abort();
    }

    /// 网关在用时不起 agy：直接按「没有凭据」返回，不会把空的额度组报成「没登录」。
    #[tokio::test]
    #[serial_test::serial]
    async fn no_live_query_while_the_gateway_is_in_use() {
        let _home = crate::test_support::TestHome::new();
        let path = crate::agy_config::gateway_config_path();
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(
            &path,
            r#"{"gateway":{"enabled":true,"url":"https://relay.example","apiKey":"k"}}"#,
        )
        .unwrap();
        let quota = get_agy_subscription_quota().await.unwrap();
        assert!(!quota.success);
        assert_eq!(
            serde_json::to_value(&quota).unwrap(),
            serde_json::to_value(SubscriptionQuota::not_found(TOOL)).unwrap()
        );
    }

    #[test]
    fn failed_or_empty_output_is_not_quota() {
        assert!(parse_usage(b"not json").is_none());
        assert!(parse_usage(br#"{"status":"ERROR","command":null}"#).is_none());
        assert!(parse_usage(br#"{"status":"SUCCESS","command":{"data":{"groups":[]}}}"#).is_none());
        // 缺比例的桶不当成满额
        assert!(parse_usage(
            br#"{"status":"SUCCESS","command":{"data":{"groups":[{"buckets":[{"id":"gemini-5h"}]}]}}}"#
        )
        .is_none());
    }

    #[tokio::test]
    async fn run_command_output_captures_stdout_and_times_out_cleanly() {
        #[cfg(windows)]
        let ok_cmd = {
            let mut cmd = tokio::process::Command::new("cmd");
            cmd.args(["/C", "echo agy-ok"]);
            cmd
        };
        #[cfg(not(windows))]
        let ok_cmd = {
            let mut cmd = tokio::process::Command::new("sh");
            cmd.args(["-c", "printf 'agy-ok\\n'"]);
            cmd
        };
        let output = run_command_output(ok_cmd, Duration::from_secs(5))
            .await
            .unwrap();
        assert!(output.status.success());
        assert_eq!(String::from_utf8_lossy(&output.stdout).trim(), "agy-ok");

        #[cfg(windows)]
        let slow_cmd = {
            let mut cmd = tokio::process::Command::new("cmd");
            cmd.args(["/C", "ping -n 10 127.0.0.1 >nul"]);
            cmd
        };
        #[cfg(not(windows))]
        let slow_cmd = {
            let mut cmd = tokio::process::Command::new("sh");
            cmd.args(["-c", "sleep 10"]);
            cmd
        };
        let err = run_command_output(slow_cmd, Duration::from_millis(150))
            .await
            .unwrap_err();
        assert!(matches!(err, CommandExecError::Timeout));
    }
}
