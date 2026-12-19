use mibo_note_lib::external_read::{
    resolve_default_data_dir, BucketFilter, ExternalReadError, ReadOnlyStore, ReadRecordOptions,
    SearchRequest, DEFAULT_SEARCH_LIMIT, EXIT_OK,
};
use serde::Serialize;
use std::io::{self, Read};
use std::path::PathBuf;
use std::process::ExitCode;

const MAIN_HELP: &str = r#"mibo - Mibo Note 本机只读命令行工具

用法：
  mibo <子命令> [选项]

子命令：
  status                 查看外部读取是否开启及已授权范围
  search [关键词...]      在授权范围内检索记录（返回轻量目录）
  get <id|uuid>          读取单条已授权记录
  context <id|uuid>...   按顺序批量读取并组装多条已授权记录

通用选项：
  --data-dir <目录>       指定 Mibo Note 数据目录（默认自动定位本机数据目录）
  --json                 以 JSON 输出结果（默认即为 JSON）
  -h, --help             显示帮助信息
  -V, --version          显示版本号

退出码：
  0  成功（包含空检索结果）
  2  参数无效或记录不存在
  3  未开启外部读取或越权访问被拒绝
  4  数据库不存在或结构版本不兼容
  5  只读查询失败

提示：所有操作均为严格只读，不会修改数据库、标记已读或启动桌面窗口。
运行 `mibo <子命令> --help` 查看各子命令详细参数。"#;

const STATUS_HELP: &str = r#"用法：mibo status [--data-dir <目录>] [--json]

查看当前外部读取开关状态、已授权的抽屉范围与允许读取的内容字段。
本命令不返回任何记录正文或凭据。"#;

const SEARCH_HELP: &str = r#"用法：mibo search [关键词...] [选项]

在当前已授权的抽屉与草稿范围内搜索记录（废纸篓始终排除），返回轻量元数据与命中依据。

选项：
  --any                   任一组命中即可。每个参数为一组，组内按空白拆词并全部匹配
                          示例：mibo search --any "记录 麻烦" "打断"（--stdin 每行一组，最多 16 组）
  --sort <time|relevance> 默认时间倒序，可选相关性优先
  --snippets              每条最多返回一处已授权的命中片段（最多 80 字）
  --stdin                 从标准输入读取查询词（避免敏感词留在命令历史）
  --group <范围>           按授权范围筛选：draft（桌上草稿）、unfiled（未分组）或抽屉数字 ID
  --source <来源>          按来源应用或窗口标题筛选（需开启「摘录与来源」权限）
  --since <YYYY-MM-DD>    起始日期（含当天，按本地时区）
  --until <YYYY-MM-DD>    截止日期（含当天，按本地时区）
  --starred               仅返回已标星记录
  --limit <1..50>         每页条数（默认 20）
  --offset <N>            分页偏移量（默认 0）
  --data-dir <目录>        指定数据目录
  --json                  以 JSON 输出"#;

const GET_HELP: &str = r#"用法：mibo get <id|uuid> [选项]

读取单条已授权记录。调用方参数只能缩小返回字段，不能超出桌面端授权范围。

选项：
  --no-text               不返回想法与批注
  --no-excerpt            不返回摘录与来源
  --no-images             不返回截图本机路径
  --no-ai-clues           不返回 AI 线索
  --data-dir <目录>        指定数据目录
  --json                  以 JSON 输出"#;

const CONTEXT_HELP: &str = r#"用法：mibo context <id|uuid>... [选项]

按传入顺序去重读取多条已授权记录，排除废纸篓（AI 线索默认关闭，仅在桌面端开启对应权限时返回），并诚实报告缺失项与图片状态。

选项：
  --format <json|markdown> 输出格式（默认 json）
  --no-text                不返回想法与批注
  --no-excerpt             不返回摘录与来源
  --no-images              不返回截图本机路径
  --no-ai-clues            不返回 AI 线索
  --data-dir <目录>         指定数据目录
  --json                   等价于 --format json"#;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct CliErrorPayload<'a> {
    schema: &'static str,
    error: &'a str,
    message: &'a str,
    exit_code: i32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum ContextFormat {
    Json,
    Markdown,
}

fn next_value<'a>(
    args: &'a [String],
    idx: &mut usize,
    flag: &str,
) -> Result<&'a str, ExternalReadError> {
    *idx += 1;
    let Some(val) = args.get(*idx) else {
        return Err(ExternalReadError::InvalidArgs(format!(
            "参数 {flag} 缺少取值"
        )));
    };
    Ok(val.as_str())
}

fn parse_bucket_filter(raw: &str) -> Result<BucketFilter, ExternalReadError> {
    let trimmed = raw.trim();
    if trimmed.eq_ignore_ascii_case("draft") || trimmed.eq_ignore_ascii_case("drafts") {
        return Ok(BucketFilter::Draft);
    }
    if trimmed.eq_ignore_ascii_case("unfiled") {
        return Ok(BucketFilter::Unfiled);
    }
    if let Ok(id) = trimmed.parse::<i64>() {
        if id > 0 {
            return Ok(BucketFilter::Group(id));
        }
    }
    Err(ExternalReadError::InvalidArgs(format!(
        "无效的 --group 取值：{trimmed}（支持 draft、unfiled 或抽屉数字 ID）"
    )))
}

fn print_json<T: Serialize>(value: &T) -> Result<(), ExternalReadError> {
    let text = serde_json::to_string_pretty(value)
        .map_err(|e| ExternalReadError::ReadFailed(format!("序列化输出失败：{e}")))?;
    println!("{text}");
    Ok(())
}

fn run_cli(raw_args: &[String]) -> Result<(), ExternalReadError> {
    let mut global_data_dir: Option<PathBuf> = None;
    let mut leading_idx = 0usize;
    while leading_idx < raw_args.len() {
        match raw_args[leading_idx].as_str() {
            "--data-dir" => {
                let val = next_value(raw_args, &mut leading_idx, "--data-dir")?;
                global_data_dir = Some(PathBuf::from(val));
                leading_idx += 1;
            }
            "--json" => {
                leading_idx += 1;
            }
            _ => break,
        }
    }

    let args = &raw_args[leading_idx..];
    if args.is_empty() {
        println!("{MAIN_HELP}");
        return Ok(());
    }

    let first = args[0].as_str();
    if first == "-h" || first == "--help" || first == "help" {
        if let Some(sub) = args.get(1).map(String::as_str) {
            match sub {
                "status" => println!("{STATUS_HELP}"),
                "search" => println!("{SEARCH_HELP}"),
                "get" => println!("{GET_HELP}"),
                "context" => println!("{CONTEXT_HELP}"),
                _ => println!("{MAIN_HELP}"),
            }
        } else {
            println!("{MAIN_HELP}");
        }
        return Ok(());
    }
    if first == "-V" || first == "--version" {
        println!("mibo {}", env!("CARGO_PKG_VERSION"));
        return Ok(());
    }

    let subcommand = first;
    let rest = &args[1..];

    if rest.iter().any(|a| a == "-h" || a == "--help") {
        match subcommand {
            "status" => println!("{STATUS_HELP}"),
            "search" => println!("{SEARCH_HELP}"),
            "get" => println!("{GET_HELP}"),
            "context" => println!("{CONTEXT_HELP}"),
            _ => {
                return Err(ExternalReadError::InvalidArgs(format!(
                    "未知子命令：{subcommand}（运行 `mibo --help` 查看可用命令）"
                )));
            }
        }
        return Ok(());
    }

    match subcommand {
        "status" => {
            let mut data_dir = global_data_dir;
            let mut i = 0;
            while i < rest.len() {
                match rest[i].as_str() {
                    "--data-dir" => {
                        let val = next_value(rest, &mut i, "--data-dir")?;
                        data_dir = Some(PathBuf::from(val));
                    }
                    "--json" => {}
                    unknown => {
                        return Err(ExternalReadError::InvalidArgs(format!(
                            "status 不支持参数：{unknown}"
                        )));
                    }
                }
                i += 1;
            }
            let dir = match data_dir {
                Some(d) => d,
                None => resolve_default_data_dir()?,
            };
            let store = ReadOnlyStore::open(&dir)?;
            print_json(&store.status())
        }
        "search" => {
            let mut data_dir = global_data_dir;
            let mut any = false;
            let mut req = SearchRequest {
                limit: DEFAULT_SEARCH_LIMIT,
                ..Default::default()
            };
            let mut read_stdin = false;
            let mut positional: Vec<String> = Vec::new();
            let mut i = 0;
            while i < rest.len() {
                match rest[i].as_str() {
                    "--data-dir" => {
                        let val = next_value(rest, &mut i, "--data-dir")?;
                        data_dir = Some(PathBuf::from(val));
                    }
                    "--json" => {}
                    "--stdin" => read_stdin = true,
                    "--starred" => req.starred_only = true,
                    "--any" => any = true,
                    "--snippets" => req.snippets = true,
                    "--sort" => {
                        req.relevance = match next_value(rest, &mut i, "--sort")? {
                            "time" => false,
                            "relevance" => true,
                            _ => {
                                return Err(ExternalReadError::InvalidArgs(
                                    "--sort 仅支持 time 或 relevance".into(),
                                ))
                            }
                        }
                    }
                    "--group" => {
                        let val = next_value(rest, &mut i, "--group")?;
                        req.bucket = Some(parse_bucket_filter(val)?);
                    }
                    "--source" => {
                        let val = next_value(rest, &mut i, "--source")?;
                        req.source_app = Some(val.to_string());
                    }
                    "--since" => {
                        let val = next_value(rest, &mut i, "--since")?;
                        req.since_date = Some(val.to_string());
                    }
                    "--until" => {
                        let val = next_value(rest, &mut i, "--until")?;
                        req.until_date = Some(val.to_string());
                    }
                    "--limit" => {
                        let val = next_value(rest, &mut i, "--limit")?;
                        req.limit = val.parse::<usize>().map_err(|_| {
                            ExternalReadError::InvalidArgs(format!("--limit 必须为正整数：{val}"))
                        })?;
                    }
                    "--offset" => {
                        let val = next_value(rest, &mut i, "--offset")?;
                        req.offset = val.parse::<usize>().map_err(|_| {
                            ExternalReadError::InvalidArgs(format!(
                                "--offset 必须为非负整数：{val}"
                            ))
                        })?;
                    }
                    "--" => {
                        positional.extend(rest[i + 1..].iter().cloned());
                        break;
                    }
                    arg if arg.starts_with('-') => {
                        return Err(ExternalReadError::InvalidArgs(format!(
                            "search 不支持参数：{arg}"
                        )));
                    }
                    term => positional.push(term.to_string()),
                }
                i += 1;
            }

            if read_stdin {
                if !positional.is_empty() {
                    return Err(ExternalReadError::InvalidArgs(
                        "--stdin 不能与命令行关键词同时使用".to_string(),
                    ));
                }
                let mut stdin_buf = String::new();
                io::stdin()
                    .read_to_string(&mut stdin_buf)
                    .map_err(|e| ExternalReadError::ReadFailed(format!("读取标准输入失败：{e}")))?;
                let trimmed = stdin_buf.trim();
                if any {
                    positional = trimmed.lines().map(str::to_owned).collect();
                } else if !trimmed.is_empty() {
                    positional.push(trimmed.to_string());
                }
            }
            if any {
                req.alternatives = Some(positional);
            } else if !positional.is_empty() {
                req.query = Some(positional.join(" "));
            }

            let dir = match data_dir {
                Some(d) => d,
                None => resolve_default_data_dir()?,
            };
            let store = ReadOnlyStore::open(&dir)?;
            let out = store.search(&req)?;
            print_json(&out)
        }
        "get" => {
            let mut data_dir = global_data_dir;
            let mut opts = ReadRecordOptions::default();
            let mut target: Option<String> = None;
            let mut i = 0;
            while i < rest.len() {
                match rest[i].as_str() {
                    "--data-dir" => {
                        let val = next_value(rest, &mut i, "--data-dir")?;
                        data_dir = Some(PathBuf::from(val));
                    }
                    "--json" => {}
                    "--no-text" => opts.include_text = false,
                    "--no-excerpt" => opts.include_excerpt = false,
                    "--no-images" => opts.include_images = false,
                    "--no-ai-clues" => opts.include_ai_clues = false,
                    arg if arg.starts_with('-') => {
                        return Err(ExternalReadError::InvalidArgs(format!(
                            "get 不支持参数：{arg}"
                        )));
                    }
                    val => {
                        if target.is_some() {
                            return Err(ExternalReadError::InvalidArgs(
                                "get 仅接受单个记录 ID 或 UUID，读取多条请使用 context".to_string(),
                            ));
                        }
                        target = Some(val.to_string());
                    }
                }
                i += 1;
            }
            let Some(target) = target else {
                return Err(ExternalReadError::InvalidArgs(
                    "get 需要指定记录 ID 或 UUID".to_string(),
                ));
            };
            let dir = match data_dir {
                Some(d) => d,
                None => resolve_default_data_dir()?,
            };
            let store = ReadOnlyStore::open(&dir)?;
            let out = store.get(&target, opts)?;
            print_json(&out)
        }
        "context" => {
            let mut data_dir = global_data_dir;
            let mut opts = ReadRecordOptions::default();
            let mut format = ContextFormat::Json;
            let mut targets: Vec<String> = Vec::new();
            let mut i = 0;
            while i < rest.len() {
                match rest[i].as_str() {
                    "--data-dir" => {
                        let val = next_value(rest, &mut i, "--data-dir")?;
                        data_dir = Some(PathBuf::from(val));
                    }
                    "--json" => format = ContextFormat::Json,
                    "--format" => {
                        let val = next_value(rest, &mut i, "--format")?;
                        format = match val.to_lowercase().as_str() {
                            "json" => ContextFormat::Json,
                            "markdown" | "md" => ContextFormat::Markdown,
                            _ => {
                                return Err(ExternalReadError::InvalidArgs(format!(
                                    "不支持的 --format：{val}（仅支持 json 或 markdown）"
                                )));
                            }
                        };
                    }
                    "--no-text" => opts.include_text = false,
                    "--no-excerpt" => opts.include_excerpt = false,
                    "--no-images" => opts.include_images = false,
                    "--no-ai-clues" => opts.include_ai_clues = false,
                    arg if arg.starts_with('-') => {
                        return Err(ExternalReadError::InvalidArgs(format!(
                            "context 不支持参数：{arg}"
                        )));
                    }
                    val => targets.push(val.to_string()),
                }
                i += 1;
            }
            let dir = match data_dir {
                Some(d) => d,
                None => resolve_default_data_dir()?,
            };
            let store = ReadOnlyStore::open(&dir)?;
            let out = store.context(&targets, opts)?;
            match format {
                ContextFormat::Json => print_json(&out),
                ContextFormat::Markdown => {
                    println!("{}", out.markdown);
                    Ok(())
                }
            }
        }
        unknown => Err(ExternalReadError::InvalidArgs(format!(
            "未知子命令：{unknown}（运行 `mibo --help` 查看可用命令）"
        ))),
    }
}

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match run_cli(&args) {
        Ok(()) => ExitCode::from(EXIT_OK as u8),
        Err(err) => {
            let payload = CliErrorPayload {
                schema: "mibo.error.v1",
                error: err.code(),
                message: err.message(),
                exit_code: err.exit_code(),
            };
            if let Ok(json) = serde_json::to_string(&payload) {
                eprintln!("{json}");
            } else {
                eprintln!("{}: {}", err.code(), err.message());
            }
            ExitCode::from(err.exit_code() as u8)
        }
    }
}
