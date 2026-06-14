export type Action =
  | "uptodate"
  | "pulled"
  | "behind"
  | "ahead"
  | "dirty"
  | "diverged"
  | "noupstream"
  | "detached"
  | "fetcherr"
  | "pullfail"
  | "pending";

export interface RepoStatus {
  name: string;
  path: string;
  branch: string;
  detached: boolean;
  dirty: boolean;
  ownerName: string | null;
  hasUpstream: boolean;
  fetchOk: boolean;
  behind: number;
  ahead: number;
  action: Action;
}

export interface MissingRepo {
  nameWithOwner: string;
  url: string;
}

export interface SearchHit {
  fullName: string;
  description: string;
  url: string;
  stars: number;
  language: string;
}

export interface GoogleHit {
  title: string;
  link: string;
  snippet: string;
}

export interface Account {
  login: string;
  active: boolean;
}

export interface Prereqs {
  git: boolean;
  gh: boolean;
  node: boolean;
  ssh: boolean;
}

export type Theme = "ionity" | "dark" | "light";

export interface Settings {
  theme: Theme; // ionity (branded cyan/blue) | dark (neutral) | light (normal)
  quickScan: boolean; // skip `git fetch` for a fast, offline-safe scan
  concurrency: number; // parallel scan workers
  closeToTray: boolean; // hide to system tray instead of quitting on close
  sound: boolean; // intro sound
  googleApiKey: string; // Google Programmable Search API key
  googleCx: string; // Google Programmable Search engine id (cx)
  identity: string; // "who I am / who we are" metadata written into each copy
  autoSync: boolean; // periodically fast-forward all repos
  autoSyncMin: number; // auto-sync interval (minutes)
  allowPush: boolean; // enable the per-repo push button (safety gate)
  sshEmail: string; // comment/email baked into a generated SSH key
}

export const DEFAULT_IDENTITY = `WHO I AM
  Johan Wilhelm van Antwerp
  Founder · Builder · Creator — Antwerp Ecosystems Designs (AEDi) / Ionity
  Contact: ai@ionity.today

WHO WE ARE
  Antwerp Ecosystems Designs · Ionity
  An ecosystem of IoT, AI, edge-intelligence and network technology.
  Web: https://www.ionity.today  ·  ionity.today

  "By Creator, For Creation — anything is possible."

  © 2018-2026 Antwerp Designs · Ionity. All rights reserved.`;

export const DEFAULT_SETTINGS: Settings = {
  theme: "ionity",
  quickScan: true,
  concurrency: 12,
  closeToTray: true,
  sound: true,
  googleApiKey: "",
  googleCx: "",
  identity: DEFAULT_IDENTITY,
  autoSync: false,
  autoSyncMin: 30,
  allowPush: false,
  sshEmail: "ai@ionity.today",
};

export interface ActionMeta {
  sym: string;
  color: string;
  text: string;
}

// Mirror of overseer.ps1's $ActionMeta status legend.
export const ACTION_META: Record<Action, ActionMeta> = {
  uptodate: { sym: "✓", color: "#2ecc71", text: "up to date" },
  pulled: { sym: "⇣", color: "#00d2ff", text: "pulled (fast-forward)" },
  behind: { sym: "⇣", color: "#00d2ff", text: "behind → can fast-forward" },
  ahead: { sym: "↑", color: "#f5c518", text: "ahead → unpushed commits" },
  dirty: { sym: "✱", color: "#ff9f1c", text: "uncommitted changes → skipped" },
  diverged: { sym: "⤳", color: "#e056fd", text: "diverged → manual merge" },
  noupstream: { sym: "∅", color: "#8a93a3", text: "no upstream tracking branch" },
  detached: { sym: "⚑", color: "#8a93a3", text: "detached HEAD" },
  fetcherr: { sym: "✗", color: "#ff4d4d", text: "fetch failed (offline / auth?)" },
  pullfail: { sym: "✗", color: "#ff4d4d", text: "fast-forward failed" },
  pending: { sym: "…", color: "#8a93a3", text: "pending" },
};
