import { invoke } from "@tauri-apps/api/core";
import type { RepoStatus, MissingRepo, SearchHit, Account, Prereqs } from "./types";

export const api = {
  defaultRoot: () => invoke<string>("default_root"),
  hasTool: (name: string) => invoke<boolean>("has_tool", { name }),
  scanRepos: (root: string, depth: number) =>
    invoke<string[]>("scan_repos", { root, depth }),
  repoStatus: (path: string) => invoke<RepoStatus>("repo_status", { path }),
  // fast parallel scan + status in one call
  scanAndStatus: (root: string, depth: number, fetch: boolean, concurrency: number) =>
    invoke<RepoStatus[]>("scan_and_status", { root, depth, fetch, concurrency }),
  syncRepo: (path: string) => invoke<RepoStatus>("sync_repo", { path }),
  discover: (org: string, includeArchived: boolean, localOwners: string[]) =>
    invoke<MissingRepo[]>("discover", { org, includeArchived, localOwners }),
  searchGithub: (query: string, language: string, limit: number) =>
    invoke<SearchHit[]>("search_github", { query, language, limit }),
  cloneRepo: (nameWithOwner: string, destRoot: string) =>
    invoke<string>("clone_repo", { nameWithOwner, destRoot }),
  openUrl: (url: string) => invoke<void>("open_url", { url }),
  setCloseToTray: (value: boolean) => invoke<void>("set_close_to_tray", { value }),
  minimizeWindow: () => invoke<void>("minimize_window"),
  hideWindow: () => invoke<void>("hide_window"),
  writeIdentity: (dir: string, filename: string, content: string) =>
    invoke<string>("write_identity", { dir, filename, content }),

  // accounts (via gh)
  ghUser: () => invoke<string | null>("gh_user"),
  ghAccounts: () => invoke<Account[]>("gh_accounts"),
  ghSwitch: (user: string) => invoke<string>("gh_switch", { user }),
  ghLogin: () => invoke<void>("gh_login"),

  // git write ops
  gitPush: (path: string) => invoke<string>("git_push", { path }),

  // ssh + prerequisites
  sshPubkey: () => invoke<string | null>("ssh_pubkey"),
  sshKeygen: (email: string, passphrase: string) =>
    invoke<string>("ssh_keygen", { email, passphrase }),
  testGitSsh: () => invoke<string>("test_git_ssh"),
  checkPrereqs: () => invoke<Prereqs>("check_prereqs"),
};
