use rusqlite::{params, Connection};
use serde_json::Value;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use uuid::Uuid;

fn cli_bin() -> &'static str {
    env!("CARGO_BIN_EXE_mibo")
}

struct CliRunResult {
    exit_code: i32,
    stdout: String,
    stderr: String,
}

fn run_cli(data_dir: &Path, args: &[&str], stdin_input: Option<&str>) -> CliRunResult {
    let mut cmd = Command::new(cli_bin());
    cmd.arg("--data-dir").arg(data_dir);
    for arg in args {
        cmd.arg(arg);
    }
    cmd.stdout(Stdio::piped()).stderr(Stdio::piped());
    if stdin_input.is_some() {
        cmd.stdin(Stdio::piped());
    }

    let mut child = cmd.spawn().expect("spawn mibo cli");
    if let Some(input) = stdin_input {
        if let Some(mut stdin) = child.stdin.take() {
            stdin.write_all(input.as_bytes()).expect("write stdin");
        }
    }
    let output = child.wait_with_output().expect("wait mibo cli");
    CliRunResult {
        exit_code: output.status.code().unwrap_or(-1),
        stdout: String::from_utf8_lossy(&output.stdout).into_owned(),
        stderr: String::from_utf8_lossy(&output.stderr).into_owned(),
    }
}

fn create_v6_schema(conn: &Connection) {
    conn.execute_batch(
        "PRAGMA journal_mode = WAL;
         PRAGMA foreign_keys = ON;
         CREATE TABLE schema_migrations (
             version INTEGER PRIMARY KEY,
             applied_at INTEGER NOT NULL
         );
         INSERT INTO schema_migrations (version, applied_at) VALUES (6, 1760000000000);
         CREATE TABLE settings (
             key TEXT PRIMARY KEY,
             value_json TEXT NOT NULL
         );
         CREATE TABLE drawer_groups (
             id INTEGER PRIMARY KEY AUTOINCREMENT,
             name TEXT NOT NULL,
             palette TEXT NOT NULL DEFAULT 'amber',
             sort_order INTEGER NOT NULL DEFAULT 0,
             created_at INTEGER NOT NULL,
             updated_at INTEGER NOT NULL
         );
         CREATE TABLE beacons (
             id INTEGER PRIMARY KEY AUTOINCREMENT,
             uuid TEXT NOT NULL UNIQUE,
             raw_input TEXT NOT NULL,
             input_mode TEXT NOT NULL,
             context_source TEXT NOT NULL,
             context_text TEXT,
             image_path TEXT,
             source_app TEXT NOT NULL,
             source_title TEXT NOT NULL,
             source_anchor TEXT,
             status TEXT NOT NULL,
             discard_reason TEXT,
             cluster_id INTEGER,
             created_at INTEGER NOT NULL,
             analyzed_at INTEGER,
             reviewed_at INTEGER,
             expires_at INTEGER NOT NULL,
             user_note TEXT,
             pending_hint TEXT,
             custom_tags_json TEXT,
             touched_at INTEGER,
             exported_at INTEGER,
             exported_path TEXT,
             trashed_at INTEGER,
             pre_trash_status TEXT,
             group_locked INTEGER NOT NULL DEFAULT 0,
             starred_at INTEGER
         );
         CREATE TABLE beacon_analyses (
             id INTEGER PRIMARY KEY AUTOINCREMENT,
             beacon_id INTEGER NOT NULL REFERENCES beacons(id) ON DELETE CASCADE,
             version INTEGER NOT NULL DEFAULT 1,
             user_hint TEXT,
             restored_question TEXT NOT NULL,
             hook_sentence TEXT NOT NULL,
             core_insights_json TEXT NOT NULL,
             modules_json TEXT NOT NULL,
             topic_tags_json TEXT NOT NULL,
             model_used TEXT NOT NULL,
             total_tokens INTEGER DEFAULT 0,
             created_at INTEGER NOT NULL
         );",
    )
    .expect("create schema");
}

fn write_external_read_settings(conn: &Connection, external_read: Value) {
    let settings = serde_json::json!({
        "theme": "light",
        "revealWindows": [{"start": "12:00", "end": "13:30"}],
        "alwaysReveal": false,
        "revealMode": "fixedWindow",
        "revealDelayHours": 5,
        "llmBaseUrl": "https://api.deepseek.com/v1",
        "llmModel": "deepseek-flash",
        "aiGenerateMode": "auto",
        "dailyAiLimit": 50,
        "exportDir": "C:\\export",
        "exportMode": "single_file",
        "escapeTargetUrl": "https://chatgpt.com/?q={encoded_prompt}",
        "privacyBlacklistApps": [],
        "privacyBlacklistTitles": [],
        "capturePaused": false,
        "edgeHidden": false,
        "edgeAnchorYRatio": 0.5,
        "voiceAppId": "",
        "externalRead": external_read
    });
    conn.execute(
        "INSERT OR REPLACE INTO settings (key, value_json) VALUES ('app_settings', ?1)",
        params![settings.to_string()],
    )
    .expect("save settings");
}

struct SeedIds {
    draft_id: i64,
    unfiled_id: i64,
    allowed_group_id: i64,
    allowed_rec_id: i64,
    denied_group_id: i64,
    denied_rec_id: i64,
    trashed_rec_id: i64,
    escape_img_rec_id: i64,
    missing_img_rec_id: i64,
}

fn seed_fixture(root: &Path) -> (Connection, SeedIds) {
    std::fs::create_dir_all(root.join("attachments")).expect("create attachments dir");
    std::fs::write(
        root.join("attachments").join("valid-shot.jpg"),
        b"fake-jpeg-bytes",
    )
    .expect("write valid image");
    std::fs::write(root.join("outside-secret.jpg"), b"secret-bytes").expect("write outside file");

    let db_path = root.join("mibo-note.db");
    let conn = Connection::open(&db_path).expect("open db");
    create_v6_schema(&conn);

    conn.execute(
        "INSERT INTO drawer_groups (name, palette, sort_order, created_at, updated_at)
         VALUES ('工作抽屉', 'amber', 0, 1760000000000, 1760000000000)",
        [],
    )
    .expect("insert allowed group");
    let allowed_group_id = conn.last_insert_rowid();

    conn.execute(
        "INSERT INTO drawer_groups (name, palette, sort_order, created_at, updated_at)
         VALUES ('私人抽屉', 'rose', 1, 1760000000000, 1760000000000)",
        [],
    )
    .expect("insert denied group");
    let denied_group_id = conn.last_insert_rowid();

    let insert_beacon = |uuid: &str,
                         raw: &str,
                         status: &str,
                         cluster_id: Option<i64>,
                         ctx: Option<&str>,
                         img: Option<&str>,
                         note: Option<&str>,
                         app: &str,
                         tags: Option<&str>,
                         created_at: i64,
                         starred_at: Option<i64>|
     -> i64 {
        conn.execute(
            "INSERT INTO beacons (
                uuid, raw_input, input_mode, context_source, context_text, image_path,
                source_app, source_title, source_anchor, status, cluster_id,
                created_at, expires_at, user_note, custom_tags_json, touched_at, starred_at
             ) VALUES (?1, ?2, 'text', 'L1_selection', ?3, ?4, ?5, '示例页面', 'https://example.com', ?6, ?7, ?8, ?9, ?10, ?11, ?8, ?12)",
            params![
                uuid,
                raw,
                ctx,
                img,
                app,
                status,
                cluster_id,
                created_at,
                created_at + 1000,
                note,
                tags,
                starred_at
            ],
        )
        .expect("insert beacon");
        conn.last_insert_rowid()
    };

    let draft_id = insert_beacon(
        "11111111-1111-4111-8111-111111111111",
        "注意力与草稿沉降观察",
        "ready",
        None,
        Some("14 天未动自动移入未分组"),
        Some("attachments/valid-shot.jpg"),
        Some("草稿手写批注"),
        "Chrome",
        Some(r#"["产品","观察"]"#),
        1_765_000_000_000,
        Some(1_765_000_000_000),
    );
    // 插入一条 AI 分析记录，验证默认关闭时绝不泄露，开启 allowAiClues 后按需独立返回
    conn.execute(
        "INSERT INTO beacon_analyses (
            beacon_id, version, restored_question, hook_sentence,
            core_insights_json, modules_json, topic_tags_json, model_used, created_at
         ) VALUES (?1, 1, '绝不应出现的AI改写标题', '绝不应出现的AI线索句', '[\"AI要点\"]', '[{\"kind\":\"boundary\",\"label\":\"边界条件\",\"content\":\"仅在开启AI线索权限后可见\"}]', '[\"AI标签\"]', 'test-model', 1765000001000)",
        params![draft_id],
    )
    .expect("insert analysis");

    let unfiled_id = insert_beacon(
        "22222222-2222-4222-8222-222222222222",
        "已沉降的旧记录",
        "expired",
        None,
        Some("沉降摘录片段"),
        None,
        None,
        "Edge",
        None,
        1_764_000_000_000,
        None,
    );

    let allowed_rec_id = insert_beacon(
        "33333333-3333-4333-8333-333333333333",
        "工作抽屉里的自动归组权衡",
        "ready",
        Some(allowed_group_id),
        Some("纠偏率超过 20% 即回退"),
        None,
        Some("先做只读 CLI"),
        "Code",
        Some(r#"["架构"]"#),
        1_765_500_000_000,
        None,
    );

    let denied_rec_id = insert_beacon(
        "44444444-4444-4444-8444-444444444444",
        "私人抽屉里的绝密日记注意力",
        "ready",
        Some(denied_group_id),
        Some("私人摘录"),
        Some("attachments/valid-shot.jpg"),
        Some("私人批注"),
        "Notes",
        None,
        1_765_600_000_000,
        None,
    );

    let trashed_rec_id = insert_beacon(
        "55555555-5555-4555-8555-555555555555",
        "废纸篓里的注意力草稿",
        "trashed",
        None,
        None,
        None,
        None,
        "Chrome",
        None,
        1_765_700_000_000,
        None,
    );

    let escape_img_rec_id = insert_beacon(
        "66666666-6666-4666-8666-666666666666",
        "尝试路径穿越的异常记录",
        "ready",
        None,
        None,
        Some("../outside-secret.jpg"),
        None,
        "Chrome",
        None,
        1_765_800_000_000,
        None,
    );

    let missing_img_rec_id = insert_beacon(
        "77777777-7777-4777-8777-777777777777",
        "图片缺失记录",
        "ready",
        None,
        None,
        Some("attachments/does-not-exist.jpg"),
        None,
        "Chrome",
        None,
        1_765_900_000_000,
        None,
    );

    (
        conn,
        SeedIds {
            draft_id,
            unfiled_id,
            allowed_group_id,
            allowed_rec_id,
            denied_group_id,
            denied_rec_id,
            trashed_rec_id,
            escape_img_rec_id,
            missing_img_rec_id,
        },
    )
}

fn temp_dir_with_chinese_name(tag: &str) -> PathBuf {
    std::env::temp_dir().join(format!("mibo_只读测试_{tag}_{}", Uuid::new_v4()))
}

#[test]
fn cli_full_security_and_contract_regression_matrix() {
    let root = temp_dir_with_chinese_name("matrix");
    let (conn, ids) = seed_fixture(&root);

    // 1. 默认关闭态：status 正常返回 enabled=false；search/get/context 一律 ACCESS_DENIED (exit 3)
    let st = run_cli(&root, &["status", "--json"], None);
    assert_eq!(st.exit_code, 0, "stderr: {}", st.stderr);
    let st_json: Value = serde_json::from_str(&st.stdout).expect("parse status json");
    assert_eq!(st_json["enabled"], false);
    assert_eq!(st_json["readOnly"], true);

    let denied_search = run_cli(&root, &["search", "注意力"], None);
    assert_eq!(denied_search.exit_code, 3);
    assert!(denied_search.stdout.trim().is_empty());
    assert!(denied_search.stderr.contains("ACCESS_DENIED"));

    let denied_get = run_cli(&root, &["get", &ids.draft_id.to_string()], None);
    assert_eq!(denied_get.exit_code, 3);

    // 2. 开启授权：允许桌上草稿 + 工作抽屉（不允许未分组、不允许私人抽屉、不允许截图）
    write_external_read_settings(
        &conn,
        serde_json::json!({
            "enabled": true,
            "includeDrafts": true,
            "includeUnfiled": false,
            "allowedGroupIds": [ids.allowed_group_id],
            "allowTextAndNotes": true,
            "allowExcerptAndSource": true,
            "allowImages": false
        }),
    );

    // 2a. stdin 查询 + 中文路径验证 + 绝不返回未授权/废纸篓/AI 线索
    let search_res = run_cli(&root, &["search", "--stdin", "--json"], Some("注意力\n"));
    assert_eq!(search_res.exit_code, 0, "stderr: {}", search_res.stderr);
    let search_json: Value = serde_json::from_str(&search_res.stdout).expect("parse search");
    assert_eq!(search_json["total"], 1);
    assert_eq!(search_json["items"][0]["id"], ids.draft_id);
    assert_eq!(search_json["items"][0]["hasImage"], true);
    assert!(!search_res.stdout.contains("绝不应出现的AI"));
    assert!(!search_res.stdout.contains("私人抽屉"));
    assert!(!search_res.stdout.contains("废纸篓"));

    // 2b. 显式查询未授权分组或越权 ID / 废纸篓 ID 均返回 ACCESS_DENIED (exit 3)
    let group_denied = run_cli(
        &root,
        &["search", "--group", &ids.denied_group_id.to_string()],
        None,
    );
    assert_eq!(group_denied.exit_code, 3);

    let unfiled_denied = run_cli(&root, &["get", &ids.unfiled_id.to_string()], None);
    assert_eq!(unfiled_denied.exit_code, 3);

    let private_denied = run_cli(&root, &["get", &ids.denied_rec_id.to_string()], None);
    assert_eq!(private_denied.exit_code, 3);

    let trash_denied = run_cli(&root, &["get", &ids.trashed_rec_id.to_string()], None);
    assert_eq!(trash_denied.exit_code, 3);

    let ctx_cross_scope = run_cli(
        &root,
        &[
            "context",
            &ids.draft_id.to_string(),
            &ids.denied_rec_id.to_string(),
        ],
        None,
    );
    assert_eq!(ctx_cross_scope.exit_code, 3);

    // 2c. 未开启截图权限时诚实标注 excluded_by_policy，不泄露路径
    let get_no_img = run_cli(&root, &["get", &ids.draft_id.to_string()], None);
    assert_eq!(get_no_img.exit_code, 0);
    let get_json: Value = serde_json::from_str(&get_no_img.stdout).expect("parse get");
    assert_eq!(get_json["record"]["image"]["status"], "excluded_by_policy");
    assert!(get_json["record"]["image"]["path"].is_null());
    assert!(get_json["record"]["aiClues"].is_null());
    assert!(!get_no_img.stdout.contains("valid-shot.jpg"));
    assert!(!get_no_img.stdout.contains("绝不应出现的AI"));

    let search_ai_blocked = run_cli(&root, &["search", "边界条件"], None);
    assert_eq!(search_ai_blocked.exit_code, 0);
    let search_ai_blocked_json: Value =
        serde_json::from_str(&search_ai_blocked.stdout).expect("parse blocked ai search");
    assert_eq!(search_ai_blocked_json["total"], 0);

    // 3. 开启截图权限后：有效截图返回规范真实路径；越界路径被拦截为 invalid_path；缺失文件为 missing
    write_external_read_settings(
        &conn,
        serde_json::json!({
            "enabled": true,
            "includeDrafts": true,
            "includeUnfiled": true,
            "allowedGroupIds": [ids.allowed_group_id],
            "allowTextAndNotes": true,
            "allowExcerptAndSource": true,
            "allowImages": true
        }),
    );

    let get_with_img = run_cli(&root, &["get", "11111111"], None);
    assert_eq!(get_with_img.exit_code, 0, "stderr: {}", get_with_img.stderr);
    let get_img_json: Value = serde_json::from_str(&get_with_img.stdout).expect("parse get img");
    assert_eq!(get_img_json["record"]["image"]["status"], "included");
    let img_path = get_img_json["record"]["image"]["path"]
        .as_str()
        .expect("image path string");
    assert!(
        Path::new(img_path).is_file(),
        "returned image path must exist"
    );
    assert!(img_path.ends_with("valid-shot.jpg"));

    let get_escape = run_cli(&root, &["get", &ids.escape_img_rec_id.to_string()], None);
    assert_eq!(get_escape.exit_code, 0);
    let escape_json: Value = serde_json::from_str(&get_escape.stdout).expect("parse escape");
    assert_eq!(escape_json["record"]["image"]["status"], "invalid_path");
    assert!(escape_json["record"]["image"]["path"].is_null());
    assert!(!get_escape.stdout.contains("outside-secret.jpg"));

    let get_missing = run_cli(&root, &["get", &ids.missing_img_rec_id.to_string()], None);
    assert_eq!(get_missing.exit_code, 0);
    let missing_json: Value = serde_json::from_str(&get_missing.stdout).expect("parse missing");
    assert_eq!(missing_json["record"]["image"]["status"], "missing");
    assert!(missing_json["record"]["image"]["path"].is_null());

    // 4. context 保序、去重、支持 markdown 输出、调用方只能缩小范围（--no-images），并验证桌面并发写入 + 零写入
    let ctx_res = run_cli(
        &root,
        &[
            "context",
            &ids.allowed_rec_id.to_string(),
            &ids.draft_id.to_string(),
            &ids.allowed_rec_id.to_string(),
            "999999",
            "--no-images",
        ],
        None,
    );
    assert_eq!(ctx_res.exit_code, 0, "stderr: {}", ctx_res.stderr);
    let ctx_json: Value = serde_json::from_str(&ctx_res.stdout).expect("parse context");
    assert_eq!(ctx_json["recordCount"], 2);
    assert_eq!(ctx_json["records"][0]["id"], ids.allowed_rec_id);
    assert_eq!(ctx_json["records"][1]["id"], ids.draft_id);
    assert_eq!(
        ctx_json["records"][1]["image"]["status"],
        "excluded_by_request"
    );
    assert_eq!(ctx_json["excludedImageCount"], 1);
    assert_eq!(ctx_json["missingTargets"], serde_json::json!(["999999"]));
    assert!(!ctx_res.stdout.contains("绝不应出现的AI"));

    // 模拟桌面端并发写入新记录（同一时刻 WAL 连接保持打开）
    conn.execute(
        "INSERT INTO beacons (
            uuid, raw_input, input_mode, context_source, source_app, source_title,
            status, created_at, expires_at, touched_at
         ) VALUES ('88888888-8888-4888-8888-888888888888', '并发写入的新想法', 'text', 'none', 'Code', '并发', 'ready', 1766000000000, 1766001000000, 1766000000000)",
        [],
    )
    .expect("concurrent write");
    let concurrent_search = run_cli(&root, &["search", "并发写入"], None);
    assert_eq!(concurrent_search.exit_code, 0);
    assert!(concurrent_search.stdout.contains("并发写入的新想法"));

    // 5. 零写入核验：对比 CLI 只读查询前后的数据库状态（reviewed_at 保持 NULL，数据版本未变）
    let data_ver_before: i64 = conn
        .pragma_query_value(None, "data_version", |row| row.get(0))
        .expect("data_version before");
    let reviewed_before: Option<i64> = conn
        .query_row(
            "SELECT reviewed_at FROM beacons WHERE id = ?1",
            params![ids.draft_id],
            |row| row.get(0),
        )
        .expect("reviewed_at before");
    assert!(reviewed_before.is_none());

    let md_res = run_cli(
        &root,
        &["context", &ids.draft_id.to_string(), "--format", "markdown"],
        None,
    );
    assert_eq!(md_res.exit_code, 0);
    assert!(md_res.stdout.contains("注意力与草稿沉降观察"));
    assert!(md_res.stdout.contains("批注：草稿手写批注"));
    assert!(md_res.stdout.contains("截图："));

    let data_ver_after: i64 = conn
        .pragma_query_value(None, "data_version", |row| row.get(0))
        .expect("data_version after");
    let reviewed_after: Option<i64> = conn
        .query_row(
            "SELECT reviewed_at FROM beacons WHERE id = ?1",
            params![ids.draft_id],
            |row| row.get(0),
        )
        .expect("reviewed_at after");
    assert_eq!(data_ver_before, data_ver_after);
    assert!(reviewed_after.is_none());

    // 5b. 开启 AI 线索权限后：status/search/get/context 按需返回独立 AI 线索，且支持 --no-ai-clues 单次排除
    write_external_read_settings(
        &conn,
        serde_json::json!({
            "enabled": true,
            "includeDrafts": true,
            "includeUnfiled": true,
            "allowedGroupIds": [ids.allowed_group_id],
            "allowTextAndNotes": true,
            "allowExcerptAndSource": true,
            "allowImages": true,
            "allowAiClues": true
        }),
    );

    let st_ai = run_cli(&root, &["status", "--json"], None);
    assert_eq!(st_ai.exit_code, 0, "stderr: {}", st_ai.stderr);
    let st_ai_json: Value = serde_json::from_str(&st_ai.stdout).expect("parse ai status");
    assert_eq!(st_ai_json["fields"]["aiClues"], true);

    let search_ai = run_cli(&root, &["search", "边界条件", "--json"], None);
    assert_eq!(search_ai.exit_code, 0, "stderr: {}", search_ai.stderr);
    let search_ai_json: Value = serde_json::from_str(&search_ai.stdout).expect("parse ai search");
    assert_eq!(search_ai_json["total"], 1);
    assert_eq!(search_ai_json["items"][0]["id"], ids.draft_id);
    assert_eq!(
        search_ai_json["items"][0]["titlePreview"],
        "注意力与草稿沉降观察"
    );
    assert_eq!(
        search_ai_json["items"][0]["matchedIn"],
        serde_json::json!(["ai_clues"])
    );

    let get_ai = run_cli(&root, &["get", &ids.draft_id.to_string()], None);
    assert_eq!(get_ai.exit_code, 0, "stderr: {}", get_ai.stderr);
    let get_ai_json: Value = serde_json::from_str(&get_ai.stdout).expect("parse get ai");
    assert_eq!(
        get_ai_json["record"]["aiClues"]["restoredQuestion"],
        "绝不应出现的AI改写标题"
    );
    assert_eq!(
        get_ai_json["record"]["aiClues"]["hookSentence"],
        "绝不应出现的AI线索句"
    );
    assert_eq!(
        get_ai_json["record"]["aiClues"]["coreInsights"],
        serde_json::json!(["AI要点"])
    );
    assert_eq!(
        get_ai_json["record"]["aiClues"]["modules"][0]["label"],
        "边界条件"
    );
    assert_eq!(get_ai_json["record"]["aiClues"]["modelUsed"], "test-model");

    // 未生成 AI 线索的记录仍返回 null
    let get_no_ai_record = run_cli(&root, &["get", &ids.allowed_rec_id.to_string()], None);
    assert_eq!(get_no_ai_record.exit_code, 0);
    let get_no_ai_json: Value =
        serde_json::from_str(&get_no_ai_record.stdout).expect("parse no ai record");
    assert!(get_no_ai_json["record"]["aiClues"].is_null());

    // 调用方可通过 --no-ai-clues 单次缩小范围
    let get_excluded_ai = run_cli(
        &root,
        &["get", &ids.draft_id.to_string(), "--no-ai-clues"],
        None,
    );
    assert_eq!(get_excluded_ai.exit_code, 0);
    let get_excluded_ai_json: Value =
        serde_json::from_str(&get_excluded_ai.stdout).expect("parse excluded ai");
    assert!(get_excluded_ai_json["record"]["aiClues"].is_null());

    let md_ai_res = run_cli(
        &root,
        &["context", &ids.draft_id.to_string(), "--format", "markdown"],
        None,
    );
    assert_eq!(md_ai_res.exit_code, 0);
    assert!(md_ai_res.stdout.contains("**AI 线索（仅供参考）：**"));
    assert!(md_ai_res.stdout.contains("切入点：绝不应出现的AI改写标题"));
    assert!(md_ai_res.stdout.contains("**绝不应出现的AI线索句**"));
    assert!(md_ai_res
        .stdout
        .contains("[边界条件] 仅在开启AI线索权限后可见"));

    let md_no_ai_res = run_cli(
        &root,
        &[
            "context",
            &ids.draft_id.to_string(),
            "--format",
            "markdown",
            "--no-ai-clues",
        ],
        None,
    );
    assert_eq!(md_no_ai_res.exit_code, 0);
    assert!(!md_no_ai_res.stdout.contains("AI 线索（仅供参考）"));

    // 6. 撤销授权：关闭 enabled 后立刻拒绝访问
    write_external_read_settings(
        &conn,
        serde_json::json!({
            "enabled": false,
            "includeDrafts": true,
            "includeUnfiled": true,
            "allowedGroupIds": [ids.allowed_group_id],
            "allowTextAndNotes": true,
            "allowExcerptAndSource": true,
            "allowImages": true
        }),
    );
    let after_revoke = run_cli(&root, &["get", &ids.draft_id.to_string()], None);
    assert_eq!(after_revoke.exit_code, 3);
    assert!(after_revoke.stderr.contains("ACCESS_DENIED"));

    drop(conn);
    let _ = std::fs::remove_dir_all(&root);
}

#[test]
fn cli_handles_empty_missing_and_incompatible_stores() {
    // 缺失数据库文件 -> exit 4，且绝不创建新文件
    let missing_dir = temp_dir_with_chinese_name("missing");
    std::fs::create_dir_all(&missing_dir).expect("create missing dir");
    let missing_res = run_cli(&missing_dir, &["status"], None);
    assert_eq!(missing_res.exit_code, 4);
    assert!(missing_res.stderr.contains("STORE_INCOMPATIBLE"));
    assert!(
        !missing_dir.join("mibo-note.db").exists(),
        "read-only CLI must never create database file"
    );
    let _ = std::fs::remove_dir_all(&missing_dir);

    // 旧版库（schema v4）-> exit 4
    let old_dir = temp_dir_with_chinese_name("old_schema");
    std::fs::create_dir_all(&old_dir).expect("create old dir");
    {
        let conn = Connection::open(old_dir.join("mibo-note.db")).expect("open old db");
        conn.execute_batch(
            "CREATE TABLE schema_migrations (version INTEGER PRIMARY KEY, applied_at INTEGER NOT NULL);
             INSERT INTO schema_migrations (version, applied_at) VALUES (4, 1760000000000);",
        )
        .expect("seed v4");
    }
    let old_res = run_cli(&old_dir, &["status"], None);
    assert_eq!(old_res.exit_code, 4);
    assert!(old_res.stderr.contains("STORE_INCOMPATIBLE"));
    let _ = std::fs::remove_dir_all(&old_dir);

    // 空库（开启授权后）-> 空结果正常返回 exit 0
    let empty_dir = temp_dir_with_chinese_name("empty");
    std::fs::create_dir_all(&empty_dir).expect("create empty dir");
    {
        let conn = Connection::open(empty_dir.join("mibo-note.db")).expect("open empty db");
        create_v6_schema(&conn);
        write_external_read_settings(
            &conn,
            serde_json::json!({
                "enabled": true,
                "includeDrafts": true,
                "includeUnfiled": true,
                "allowedGroupIds": [],
                "allowTextAndNotes": true,
                "allowExcerptAndSource": true,
                "allowImages": false
            }),
        );
    }
    let empty_search = run_cli(&empty_dir, &["search", "不存在的词"], None);
    assert_eq!(empty_search.exit_code, 0, "stderr: {}", empty_search.stderr);
    let empty_json: Value = serde_json::from_str(&empty_search.stdout).expect("parse empty");
    assert_eq!(empty_json["total"], 0);
    assert_eq!(empty_json["items"], serde_json::json!([]));
    let _ = std::fs::remove_dir_all(&empty_dir);
}

#[test]
fn guided_search_preserves_legacy_behavior_and_scopes_evidence() {
    let root = temp_dir_with_chinese_name("guided");
    let (conn, ids) = seed_fixture(&root);
    let policy = serde_json::json!({
        "enabled":true,"includeDrafts":true,"includeUnfiled":false,
        "allowedGroupIds":[ids.allowed_group_id],"allowTextAndNotes":true,
        "allowExcerptAndSource":true,"allowImages":false,"allowAiClues":false
    });
    write_external_read_settings(&conn, policy.clone());
    let read = |args: &[&str], input: Option<&str>| -> Value {
        let res = run_cli(&root, args, input);
        assert_eq!(res.exit_code, 0, "{}", res.stderr);
        serde_json::from_str(&res.stdout).unwrap()
    };
    let status = read(&["status"], None);
    assert_eq!(
        status["capabilities"],
        serde_json::json!(["search.any", "search.snippets", "search.sort.relevance"])
    );
    let legacy = read(&["search", "自动"], None);
    assert!(legacy["items"][0].get("snippet").is_none());
    assert!(legacy["items"][0].get("matchedGroups").is_none());
    assert_eq!(read(&["search", "注意力", "纠偏率"], None)["total"], 0);
    let query = [
        "search",
        "--any",
        "--sort",
        "relevance",
        "--snippets",
        "--stdin",
    ];
    let input = Some("注意力 批注\n手写\n纠偏率\n边界条件\n私人抽屉\n废纸篓\n");
    let result = read(&query, input);
    assert_eq!(result["total"], 2);
    let first = &result["items"][0];
    assert_eq!(first["id"], ids.draft_id);
    assert_eq!(first["matchedGroups"], serde_json::json!([0, 1]));
    assert_eq!(first["snippet"]["field"], "user_note");
    assert_eq!(first["snippet"]["text"], "草稿手写批注");
    assert_eq!(result["items"][1]["snippet"]["field"], "context_text");
    let page = read(
        &[
            "search",
            "--any",
            "--sort",
            "relevance",
            "--offset",
            "1",
            "--limit",
            "1",
            "注意力 批注",
            "手写",
            "纠偏率",
        ],
        None,
    );
    assert_eq!(page["items"][0]["id"], ids.allowed_rec_id);
    assert_eq!(
        read(&["search", "--any", "注意力 纠偏率"], None)["total"],
        0
    );
    for args in [vec!["search", "--any"], vec!["search", "--sort", "bad"]] {
        assert_eq!(run_cli(&root, &args, None).exit_code, 2);
    }
    let long = format!("{}NeedLE{}", "İ中🌱".repeat(60), "尾".repeat(90));
    conn.execute(
        "UPDATE beacons SET user_note=?1 WHERE id=?2",
        params![long, ids.draft_id],
    )
    .unwrap();
    let hit = read(&query, Some("needle"));
    let snippet = hit["items"][0]["snippet"]["text"].as_str().unwrap();
    assert!(snippet.contains("NeedLE"));
    assert_eq!(snippet.chars().count(), 80);
    let mut limited = policy;
    limited["allowAiClues"] = true.into();
    write_external_read_settings(&conn, limited.clone());
    // Newer record matches the excerpt. Older draft matches two AI fields.
    let ranked = read(&query, Some("边界条件\nAI要点\n纠偏率"));
    assert_eq!(ranked["total"], 2);
    assert_eq!(ranked["items"][0]["id"], ids.allowed_rec_id);
    assert_eq!(ranked["items"][1]["snippet"]["field"], "ai_clues");
    // Both match personal text. Extra AI matches must neither win the tie
    // nor replace the personal snippet. Keep all matched group IDs.
    let mixed = read(&query, Some("边界条件\nAI要点\n注意力\n只读"));
    assert_eq!(mixed["items"][0]["id"], ids.allowed_rec_id);
    assert_eq!(mixed["items"][1]["snippet"]["field"], "raw_input");
    assert_eq!(
        mixed["items"][1]["matchedGroups"],
        serde_json::json!([0, 1, 2])
    );
    let partial = read(&query, Some("注意力 边界条件\n纠偏率"));
    assert_eq!(partial["items"][0]["id"], ids.allowed_rec_id);
    assert_eq!(partial["items"][1]["snippet"]["field"], "raw_input");
    limited["allowAiClues"] = false.into();
    limited["allowTextAndNotes"] = false.into();
    write_external_read_settings(&conn, limited.clone());
    assert_eq!(read(&query, Some("needle\n注意力"))["total"], 0);
    limited["enabled"] = false.into();
    write_external_read_settings(&conn, limited);
    assert_eq!(run_cli(&root, &query, input).exit_code, 3);
    drop(conn);
    std::fs::remove_dir_all(root).unwrap();
}
