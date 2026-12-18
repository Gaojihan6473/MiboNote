use crate::models::{BatchCopyMode, BatchCopyPayload, BeaconRecordItem};
use chrono::{Local, TimeZone};

fn format_local_time(unix_ms: i64) -> String {
    Local
        .timestamp_millis_opt(unix_ms)
        .single()
        .unwrap_or_else(Local::now)
        .format("%Y-%m-%d %H:%M")
        .to_string()
}

fn format_source_line(rec: &BeaconRecordItem) -> Option<String> {
    let title = rec.source_title.trim();
    let app = rec.source_app.trim();
    let anchor = rec
        .source_anchor
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty());

    let mut parts: Vec<String> = Vec::new();
    match (title.is_empty(), app.is_empty()) {
        (false, false) => {
            if title.to_lowercase().contains(&app.to_lowercase()) {
                parts.push(title.to_string());
            } else {
                parts.push(format!("{title}（{app}）"));
            }
        }
        (false, true) => parts.push(title.to_string()),
        (true, false) => parts.push(app.to_string()),
        (true, true) => {}
    }
    if let Some(link) = anchor {
        parts.push(link.to_string());
    }
    if parts.is_empty() {
        None
    } else {
        Some(parts.join(" · "))
    }
}

fn describe_flag_without_raw(rec: &BeaconRecordItem) -> &'static str {
    let has_ctx = rec
        .context_text
        .as_deref()
        .map(str::trim)
        .is_some_and(|s| !s.is_empty());
    let has_img = rec
        .image_path
        .as_deref()
        .map(str::trim)
        .is_some_and(|s| !s.is_empty());
    match (has_ctx, has_img) {
        (true, true) => "（无原话 · 划词与截图插旗）",
        (true, false) => "（无原话 · 划词插旗）",
        (false, true) => "（无原话 · 截图插旗）",
        (false, false) => "（无原话）",
    }
}

/// 统一按记录列表顺序组装批量复制文本（桌面端批量复制与后续只读 CLI 复用同一读模型规则）。
/// 严格排除 AI 衍生字段，不以 AI 标题替代缺失原话，并如实统计缺失原话与未携带截图条数。
pub fn format_beacons_for_copy(
    records: &[BeaconRecordItem],
    mode: BatchCopyMode,
    missing_record_ids: Vec<i64>,
) -> BatchCopyPayload {
    let mut missing_raw_count = 0usize;
    let mut image_count = 0usize;
    let mut blocks: Vec<String> = Vec::with_capacity(records.len());

    match mode {
        BatchCopyMode::Raw => {
            for (idx, rec) in records.iter().enumerate() {
                let raw = rec.raw_input.trim();
                let body = if raw.is_empty() {
                    missing_raw_count += 1;
                    describe_flag_without_raw(rec)
                } else {
                    raw
                };
                if records.len() == 1 {
                    blocks.push(body.to_string());
                } else {
                    blocks.push(format!("{}. {}", idx + 1, body));
                }
            }
            BatchCopyPayload {
                text: blocks.join("\n\n"),
                record_count: records.len(),
                missing_raw_count,
                image_count: 0,
                missing_record_ids,
            }
        }
        BatchCopyMode::Context => {
            for (idx, rec) in records.iter().enumerate() {
                let raw = rec.raw_input.trim();
                let heading = if raw.is_empty() {
                    missing_raw_count += 1;
                    describe_flag_without_raw(rec)
                } else {
                    raw
                };
                let short_id: String = rec.uuid.chars().take(8).collect();
                let time_str = format_local_time(rec.created_at);

                let mut lines: Vec<String> = Vec::new();
                if records.len() == 1 {
                    lines.push(format!("### {heading}"));
                } else {
                    lines.push(format!("### {}. {}", idx + 1, heading));
                }

                let mut meta = format!("- 标识：`{short_id}` · 时间：{time_str}");
                if let Some(src) = format_source_line(rec) {
                    meta.push_str(&format!(" · 来源：{src}"));
                }
                lines.push(meta);

                if let Some(ctx) = rec
                    .context_text
                    .as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                {
                    let quoted = ctx
                        .lines()
                        .map(|line| format!("> {line}"))
                        .collect::<Vec<_>>()
                        .join("\n");
                    lines.push(String::new());
                    lines.push(quoted);
                }

                if let Some(note) = rec
                    .user_note
                    .as_deref()
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                {
                    lines.push(String::new());
                    lines.push(format!("批注：{note}"));
                }

                if rec
                    .image_path
                    .as_deref()
                    .map(str::trim)
                    .is_some_and(|s| !s.is_empty())
                {
                    image_count += 1;
                    lines.push(String::new());
                    lines.push(
                        "[含截图现场：纯文本剪贴板未携带，请按需在记录详情中查看]".to_string(),
                    );
                }

                blocks.push(lines.join("\n"));
            }

            BatchCopyPayload {
                text: blocks.join("\n\n---\n\n"),
                record_count: records.len(),
                missing_raw_count,
                image_count,
                missing_record_ids,
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_record(id: i64, raw: &str, ctx: Option<&str>, img: Option<&str>) -> BeaconRecordItem {
        BeaconRecordItem {
            id,
            uuid: format!("12345678-0000-0000-0000-{id:012}"),
            status: "ready".to_string(),
            discard_reason: None,
            drawer_group_id: None,
            raw_input: raw.to_string(),
            user_note: Some("我的手写批注".to_string()),
            context_source: "L1_selection".to_string(),
            context_text: ctx.map(str::to_string),
            image_path: img.map(str::to_string),
            source_app: "Chrome".to_string(),
            source_title: "Paper.pdf".to_string(),
            source_anchor: Some("https://example.com/paper".to_string()),
            created_at: 1_760_000_000_000,
            touched_at: 1_760_000_000_000,
            analyzed_at: None,
            reviewed_at: None,
            exported_at: None,
            exported_path: None,
            trashed_at: None,
            starred_at: None,
            restored_question: Some("AI 生成的改写标题，绝不应出现在复制结果中".to_string()),
            hook_sentence: Some("AI 线索句，绝不应出现在复制结果中".to_string()),
            core_insights: vec!["AI 要点".to_string()],
            modules: vec![],
            topic_tags: vec!["论文".to_string()],
            model_used: Some("test-model".to_string()),
        }
    }

    #[test]
    fn raw_copy_preserves_order_and_never_substitutes_ai_title() {
        let recs = vec![
            sample_record(1, "第一条原话", Some("选区一"), None),
            sample_record(2, "   ", Some("选区二"), Some("attachments/a.jpg")),
        ];
        let payload = format_beacons_for_copy(&recs, BatchCopyMode::Raw, vec![99]);
        assert_eq!(payload.record_count, 2);
        assert_eq!(payload.missing_raw_count, 1);
        assert_eq!(payload.missing_record_ids, vec![99]);
        assert!(payload.text.contains("1. 第一条原话"));
        assert!(payload.text.contains("2. （无原话 · 划词与截图插旗）"));
        assert!(!payload.text.contains("AI 生成的改写标题"));
    }

    #[test]
    fn context_copy_excludes_ai_and_counts_images_honestly() {
        let recs = vec![
            sample_record(
                1,
                "回归表样本量为何骤降？",
                Some("Table 3 N=980"),
                Some("attachments/t3.jpg"),
            ),
            sample_record(2, "第二条想法", None, None),
        ];
        let payload = format_beacons_for_copy(&recs, BatchCopyMode::Context, vec![]);
        assert_eq!(payload.record_count, 2);
        assert_eq!(payload.missing_raw_count, 0);
        assert_eq!(payload.image_count, 1);
        assert!(payload.text.contains("### 1. 回归表样本量为何骤降？"));
        assert!(payload.text.contains("> Table 3 N=980"));
        assert!(payload.text.contains("批注：我的手写批注"));
        assert!(payload.text.contains("[含截图现场：纯文本剪贴板未携带"));
        assert!(payload.text.contains("---"));
        assert!(!payload.text.contains("AI 线索句"));
        assert!(!payload.text.contains("AI 要点"));
    }
}
