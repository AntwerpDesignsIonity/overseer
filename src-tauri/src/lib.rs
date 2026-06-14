// OVERSEER - Ionity repo guardian (Rust / Tauri backend)
// Engine: scan repos (parallel), compute status, fast-forward sync, discover &
// search GitHub via `gh`, clone repos. System tray + close-to-tray. Shells out
// to your installed git/gh.

use serde::{Deserialize, Serialize};
use std::path::Path;
use std::process::Command;
use std::sync::Mutex;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, Manager, State, WindowEvent};

// ---------------------------------------------------------------------------
//  Shapes shared with the React frontend (camelCase over the wire)
// ---------------------------------------------------------------------------
#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct RepoStatus {
    name: String,
    path: String,
    branch: String,
    detached: bool,
    dirty: bool,
    owner_name: Option<String>,
    has_upstream: bool,
    fetch_ok: bool,
    behind: i32,
    ahead: i32,
    action: String,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct MissingRepo {
    name_with_owner: String,
    url: String,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct SearchHit {
    full_name: String,
    description: String,
    url: String,
    stars: i64,
    language: String,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Account {
    login: String,
    active: bool,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Prereqs {
    git: bool,
    gh: bool,
    node: bool,
    ssh: bool,
}

#[derive(Deserialize)]
struct GhRepo {
    #[serde(rename = "nameWithOwner")]
    name_with_owner: String,
    url: String,
    #[serde(rename = "isArchived", default)]
    is_archived: bool,
}

#[derive(Deserialize)]
struct GhSearchItem {
    #[serde(rename = "fullName")]
    full_name: String,
    #[serde(default)]
    description: Option<String>,
    url: String,
    #[serde(rename = "stargazersCount", default)]
    stars: i64,
    #[serde(default)]
    language: Option<String>,
}

// runtime state -------------------------------------------------------------
struct AppState {
    close_to_tray: Mutex<bool>,
}

// ---------------------------------------------------------------------------
//  Small process helpers
// ---------------------------------------------------------------------------
fn exec(cmd: &str, args: &[&str], cwd: Option<&str>) -> (bool, String) {
    let mut c = Command::new(cmd);
    c.args(args);
    if let Some(d) = cwd {
        c.current_dir(d);
    }
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    match c.output() {
        Ok(o) => {
            let text = if o.status.success() {
                String::from_utf8_lossy(&o.stdout).trim().to_string()
            } else {
                let e = String::from_utf8_lossy(&o.stderr).trim().to_string();
                if e.is_empty() {
                    String::from_utf8_lossy(&o.stdout).trim().to_string()
                } else {
                    e
                }
            };
            (o.status.success(), text)
        }
        Err(e) => (false, e.to_string()),
    }
}

fn git(path: &str, args: &[&str]) -> (bool, String) {
    exec("git", args, Some(path))
}

// like exec() but returns stdout AND stderr merged — needed for tools (gh auth
// status, ssh -T) that print useful info to stderr and/or exit non-zero on success.
fn exec_full(cmd: &str, args: &[&str]) -> (bool, String) {
    let mut c = Command::new(cmd);
    c.args(args);
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000);
    }
    match c.output() {
        Ok(o) => {
            let mut s = String::from_utf8_lossy(&o.stdout).to_string();
            let err = String::from_utf8_lossy(&o.stderr);
            if !err.trim().is_empty() {
                s.push('\n');
                s.push_str(&err);
            }
            (o.status.success(), s.trim().to_string())
        }
        Err(e) => (false, e.to_string()),
    }
}

fn home_dir() -> std::path::PathBuf {
    if let Ok(h) = std::env::var("USERPROFILE") {
        return std::path::PathBuf::from(h);
    }
    if let Ok(h) = std::env::var("HOME") {
        return std::path::PathBuf::from(h);
    }
    std::path::PathBuf::from(".")
}

fn owner_name(url: &str) -> Option<String> {
    let u = url.trim().trim_end_matches(".git");
    if let Some(idx) = u.to_lowercase().find("github.com") {
        let rest = &u[idx + "github.com".len()..];
        let rest = rest.trim_start_matches([':', '/']);
        let parts: Vec<&str> = rest.split('/').filter(|s| !s.is_empty()).collect();
        if parts.len() >= 2 {
            return Some(format!("{}/{}", parts[0], parts[1]).to_lowercase());
        }
    }
    None
}

fn resolve_action(st: &RepoStatus) -> String {
    if !st.fetch_ok {
        return "fetcherr".into();
    }
    if st.detached {
        return "detached".into();
    }
    if !st.has_upstream {
        return "noupstream".into();
    }
    if st.dirty {
        return "dirty".into();
    }
    if st.behind > 0 && st.ahead > 0 {
        return "diverged".into();
    }
    if st.behind > 0 {
        return "behind".into();
    }
    if st.ahead > 0 {
        return "ahead".into();
    }
    "uptodate".into()
}

// core status computation; `do_fetch=false` skips the slow network fetch.
fn status_of(path: &str, do_fetch: bool) -> RepoStatus {
    let name = Path::new(path)
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_default();

    let (_, branch) = git(path, &["rev-parse", "--abbrev-ref", "HEAD"]);
    let detached = branch == "HEAD";
    let (_, porcelain) = git(path, &["status", "--porcelain"]);
    let dirty = !porcelain.trim().is_empty();
    let (_, origin) = git(path, &["remote", "get-url", "origin"]);
    let owner = owner_name(&origin);

    let fetch_ok = if do_fetch {
        git(path, &["fetch", "--prune", "--quiet"]).0
    } else {
        true
    };
    let (has_up, _) = git(
        path,
        &["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}"],
    );

    let (mut behind, mut ahead) = (0i32, 0i32);
    if has_up {
        let (ok, c) = git(path, &["rev-list", "--left-right", "--count", "@{u}...HEAD"]);
        if ok {
            let parts: Vec<&str> = c.split_whitespace().collect();
            if parts.len() >= 2 {
                behind = parts[0].parse().unwrap_or(0);
                ahead = parts[1].parse().unwrap_or(0);
            }
        }
    }

    let mut st = RepoStatus {
        name,
        path: path.to_string(),
        branch,
        detached,
        dirty,
        owner_name: owner,
        has_upstream: has_up,
        fetch_ok,
        behind,
        ahead,
        action: "pending".into(),
    };
    st.action = resolve_action(&st);
    st
}

// ---------------------------------------------------------------------------
//  Repo discovery (filesystem walk)
// ---------------------------------------------------------------------------
fn walk(dir: &Path, depth: i32, hits: &mut Vec<String>) {
    let rd = match std::fs::read_dir(dir) {
        Ok(r) => r,
        Err(_) => return,
    };
    let mut subdirs: Vec<std::path::PathBuf> = Vec::new();
    let mut is_repo = false;
    for entry in rd.flatten() {
        let p = entry.path();
        if p.is_dir() {
            let fname = entry.file_name().to_string_lossy().to_string();
            if fname == ".git" {
                is_repo = true;
            } else if fname != "node_modules" {
                subdirs.push(p);
            }
        }
    }
    if is_repo {
        hits.push(dir.to_string_lossy().to_string());
    }
    if depth > 0 {
        for s in subdirs {
            walk(&s, depth - 1, hits);
        }
    }
}

// ---------------------------------------------------------------------------
//  Tauri commands
// ---------------------------------------------------------------------------
#[tauri::command]
fn default_root() -> String {
    if let Ok(h) = std::env::var("USERPROFILE") {
        return h;
    }
    if let Ok(h) = std::env::var("HOME") {
        return h;
    }
    ".".into()
}

#[tauri::command]
fn has_tool(name: String) -> bool {
    exec(&name, &["--version"], None).0
}

#[tauri::command]
fn scan_repos(root: String, depth: i32) -> Vec<String> {
    let mut hits = Vec::new();
    walk(Path::new(&root), depth, &mut hits);
    hits.sort();
    hits.dedup();
    hits
}

#[tauri::command]
fn repo_status(path: String) -> RepoStatus {
    status_of(&path, true)
}

// Fast path: scan + compute every repo's status in parallel.
#[tauri::command]
fn scan_and_status(root: String, depth: i32, fetch: bool, concurrency: usize) -> Vec<RepoStatus> {
    let mut paths = Vec::new();
    walk(Path::new(&root), depth, &mut paths);
    paths.sort();
    paths.dedup();
    if paths.is_empty() {
        return vec![];
    }

    let workers = concurrency.clamp(1, 32).min(paths.len());
    // round-robin the paths into N buckets
    let mut buckets: Vec<Vec<String>> = (0..workers).map(|_| Vec::new()).collect();
    for (i, p) in paths.into_iter().enumerate() {
        buckets[i % workers].push(p);
    }

    let results: Mutex<Vec<RepoStatus>> = Mutex::new(Vec::new());
    let results_ref = &results;
    std::thread::scope(|s| {
        for bucket in &buckets {
            s.spawn(move || {
                let mut local: Vec<RepoStatus> = Vec::with_capacity(bucket.len());
                for p in bucket {
                    local.push(status_of(p, fetch));
                }
                results_ref.lock().unwrap().extend(local);
            });
        }
    });

    let mut out = results.into_inner().unwrap();
    out.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    out
}

#[tauri::command]
fn sync_repo(path: String) -> RepoStatus {
    let mut st = status_of(&path, true);
    if st.action == "behind" {
        let (ok, _) = git(&path, &["merge", "--ff-only", "@{u}"]);
        st.action = if ok { "pulled".into() } else { "pullfail".into() };
    }
    st
}

#[tauri::command]
fn discover(
    org: String,
    include_archived: bool,
    local_owners: Vec<String>,
) -> Result<Vec<MissingRepo>, String> {
    if org.trim().is_empty() {
        return Err("No GitHub org/user set.".into());
    }
    let (ok, out) = exec(
        "gh",
        &[
            "repo",
            "list",
            &org,
            "--limit",
            "500",
            "--json",
            "nameWithOwner,url,isArchived",
        ],
        None,
    );
    if !ok {
        return Err(format!("gh repo list failed: {out}"));
    }
    let remote: Vec<GhRepo> = serde_json::from_str(&out).map_err(|e| e.to_string())?;

    let local: std::collections::HashSet<String> =
        local_owners.iter().map(|s| s.to_lowercase()).collect();

    let missing: Vec<MissingRepo> = remote
        .into_iter()
        .filter(|r| include_archived || !r.is_archived)
        .filter(|r| !local.contains(&r.name_with_owner.to_lowercase()))
        .map(|r| MissingRepo {
            name_with_owner: r.name_with_owner,
            url: r.url,
        })
        .collect();

    Ok(missing)
}

// Search all of GitHub for repos by query (+ optional language/type filter).
#[tauri::command]
fn search_github(query: String, language: String, limit: i32) -> Result<Vec<SearchHit>, String> {
    if query.trim().is_empty() {
        return Err("empty query".into());
    }
    let lim = limit.clamp(1, 100).to_string();
    let mut args: Vec<&str> = vec![
        "search",
        "repos",
        query.as_str(),
        "--limit",
        lim.as_str(),
        "--json",
        "fullName,description,url,stargazersCount,language",
    ];
    if !language.trim().is_empty() {
        args.push("--language");
        args.push(language.as_str());
    }
    let (ok, out) = exec("gh", &args, None);
    if !ok {
        return Err(format!("gh search failed: {out}"));
    }
    let items: Vec<GhSearchItem> = serde_json::from_str(&out).map_err(|e| e.to_string())?;
    Ok(items
        .into_iter()
        .map(|i| SearchHit {
            full_name: i.full_name,
            description: i.description.unwrap_or_default(),
            url: i.url,
            stars: i.stars,
            language: i.language.unwrap_or_default(),
        })
        .collect())
}

#[tauri::command]
fn clone_repo(name_with_owner: String, dest_root: String) -> Result<String, String> {
    let leaf = name_with_owner
        .split('/')
        .next_back()
        .unwrap_or(&name_with_owner)
        .to_string();
    let dest = Path::new(&dest_root).join(&leaf);
    if dest.exists() {
        return Err(format!("folder exists: {leaf}"));
    }
    let (ok, out) = exec(
        "gh",
        &["repo", "clone", &name_with_owner, &dest.to_string_lossy()],
        None,
    );
    if ok {
        Ok(dest.to_string_lossy().to_string())
    } else {
        Err(out)
    }
}

#[tauri::command]
fn open_url(url: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    let spawned = Command::new("cmd").args(["/C", "start", "", &url]).spawn();
    #[cfg(target_os = "macos")]
    let spawned = Command::new("open").arg(&url).spawn();
    #[cfg(all(unix, not(target_os = "macos")))]
    let spawned = Command::new("xdg-open").arg(&url).spawn();

    spawned.map(|_| ()).map_err(|e| e.to_string())
}

#[tauri::command]
fn set_close_to_tray(state: State<AppState>, value: bool) {
    *state.close_to_tray.lock().unwrap() = value;
}

// window controls (called from the custom header)
#[tauri::command]
fn minimize_window(window: tauri::Window) {
    let _ = window.minimize();
}

#[tauri::command]
fn hide_window(window: tauri::Window) {
    let _ = window.hide();
}

// --- GitHub accounts (via gh CLI; gh owns the tokens, we never store them) ---
#[tauri::command]
fn gh_user() -> Option<String> {
    let (ok, out) = exec("gh", &["api", "user", "--jq", ".login"], None);
    if ok && !out.is_empty() {
        Some(out)
    } else {
        None
    }
}

// Parse `gh auth status` into the list of authenticated accounts.
#[tauri::command]
fn gh_accounts() -> Vec<Account> {
    let (_, out) = exec_full("gh", &["auth", "status"]);
    let mut accounts: Vec<Account> = Vec::new();
    let mut current: Option<String> = None;
    for line in out.lines() {
        let l = line.trim();
        if let Some(idx) = l.find("account ") {
            let after = &l[idx + "account ".len()..];
            let name = after.split_whitespace().next().unwrap_or("").to_string();
            if !name.is_empty() {
                accounts.push(Account {
                    login: name.clone(),
                    active: false,
                });
                current = Some(name);
            }
        } else if l.contains("Active account: true") {
            if let Some(c) = current.clone() {
                if let Some(a) = accounts.iter_mut().rev().find(|a| a.login == c) {
                    a.active = true;
                }
            }
        }
    }
    accounts
}

#[tauri::command]
fn gh_switch(user: String) -> Result<String, String> {
    let (ok, out) = exec_full(
        "gh",
        &["auth", "switch", "--hostname", "github.com", "--user", &user],
    );
    if ok {
        Ok(gh_user().unwrap_or(user))
    } else {
        Err(out)
    }
}

// Open an interactive terminal to add/sign in to another account.
#[tauri::command]
fn gh_login() -> Result<(), String> {
    #[cfg(target_os = "windows")]
    let spawned = Command::new("cmd")
        .args([
            "/C",
            "start",
            "OVERSEER - GitHub sign in",
            "cmd",
            "/k",
            "gh auth login --web --hostname github.com",
        ])
        .spawn();
    #[cfg(target_os = "macos")]
    let spawned = Command::new("osascript")
        .args([
            "-e",
            "tell app \"Terminal\" to do script \"gh auth login --web\"",
        ])
        .spawn();
    #[cfg(all(unix, not(target_os = "macos")))]
    let spawned = Command::new("x-terminal-emulator")
        .args(["-e", "gh auth login --web"])
        .spawn();

    spawned.map(|_| ()).map_err(|e| e.to_string())
}

#[tauri::command]
fn git_push(path: String) -> Result<String, String> {
    let (ok, out) = git(&path, &["push"]);
    if ok {
        Ok(if out.is_empty() { "pushed".into() } else { out })
    } else {
        Err(out)
    }
}

// --- SSH ---------------------------------------------------------------------
fn ssh_key_path() -> std::path::PathBuf {
    home_dir().join(".ssh").join("id_ed25519_ionity")
}

#[tauri::command]
fn ssh_pubkey() -> Option<String> {
    let pubp = ssh_key_path().with_file_name("id_ed25519_ionity.pub");
    std::fs::read_to_string(pubp).ok().map(|s| s.trim().to_string())
}

#[tauri::command]
fn ssh_keygen(email: String, passphrase: String) -> Result<String, String> {
    let key = ssh_key_path();
    let pubp = key.with_file_name("id_ed25519_ionity.pub");
    if pubp.exists() {
        return std::fs::read_to_string(&pubp)
            .map(|s| s.trim().to_string())
            .map_err(|e| e.to_string());
    }
    if let Some(dir) = key.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    let comment = if email.trim().is_empty() {
        "overseer@ionity".to_string()
    } else {
        email
    };
    let key_str = key.to_string_lossy().to_string();
    let (ok, out) = exec_full(
        "ssh-keygen",
        &[
            "-t", "ed25519", "-C", &comment, "-f", &key_str, "-N", &passphrase,
        ],
    );
    if !ok {
        return Err(format!("ssh-keygen failed: {out}"));
    }
    std::fs::read_to_string(&pubp)
        .map(|s| s.trim().to_string())
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn test_git_ssh() -> Result<String, String> {
    let (_, out) = exec_full("ssh", &["-T", "git@github.com"]);
    if out.to_lowercase().contains("successfully authenticated") {
        Ok(out)
    } else {
        Err(if out.is_empty() {
            "no response from github (is your key added?)".into()
        } else {
            out
        })
    }
}

#[tauri::command]
fn check_prereqs() -> Prereqs {
    Prereqs {
        git: exec("git", &["--version"], None).0,
        gh: exec("gh", &["--version"], None).0,
        node: exec("node", &["--version"], None).0,
        ssh: exec("ssh", &["-V"], None).0 || exec_full("ssh", &["-V"]).0,
    }
}

// Write the identity / "who we are" metadata file into the copy root.
#[tauri::command]
fn write_identity(dir: String, filename: String, content: String) -> Result<String, String> {
    let name = if filename.trim().is_empty() {
        "IONITY-IDENTITY.txt".to_string()
    } else {
        filename
    };
    let path = Path::new(&dir).join(name);
    std::fs::write(&path, content).map_err(|e| e.to_string())?;
    Ok(path.to_string_lossy().to_string())
}

// ---------------------------------------------------------------------------
//  App entry
// ---------------------------------------------------------------------------
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(AppState {
            close_to_tray: Mutex::new(false),
        })
        .setup(|app| {
            let show = MenuItem::with_id(app, "show", "Show OVERSEER", true, None::<&str>)?;
            let scan = MenuItem::with_id(app, "scan", "Scan now", true, None::<&str>)?;
            let sync = MenuItem::with_id(app, "sync", "Sync now (fast-forward)", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &scan, &sync, &quit])?;

            TrayIconBuilder::new()
                .icon(app.default_window_icon().unwrap().clone())
                .tooltip("OVERSEER · Ionity repo guardian")
                .menu(&menu)
                .on_menu_event(|app, event| {
                    let reveal = || {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.show();
                            let _ = w.set_focus();
                        }
                    };
                    match event.id.as_ref() {
                        "show" => reveal(),
                        "scan" => {
                            reveal();
                            let _ = app.emit("tray://scan", ());
                        }
                        "sync" => {
                            reveal();
                            let _ = app.emit("tray://sync", ());
                        }
                        "quit" => app.exit(0),
                        _ => {}
                    }
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.show();
                            let _ = w.set_focus();
                        }
                    }
                })
                .build(app)?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let app = window.app_handle();
                let state = app.state::<AppState>();
                let to_tray = *state.close_to_tray.lock().unwrap();
                if to_tray {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            default_root,
            has_tool,
            scan_repos,
            repo_status,
            scan_and_status,
            sync_repo,
            discover,
            search_github,
            clone_repo,
            open_url,
            set_close_to_tray,
            write_identity,
            gh_user,
            gh_accounts,
            gh_switch,
            gh_login,
            git_push,
            ssh_pubkey,
            ssh_keygen,
            test_git_ssh,
            check_prereqs,
            minimize_window,
            hide_window
        ])
        .run(tauri::generate_context!())
        .expect("error while running OVERSEER");
}
