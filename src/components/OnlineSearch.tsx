import { useState } from "react";
import { api } from "../lib/api";
import type { SearchHit, GoogleHit, Settings } from "../lib/types";

const LANGS = [
  "",
  "TypeScript",
  "JavaScript",
  "Python",
  "Rust",
  "Go",
  "C++",
  "C",
  "C#",
  "Java",
  "Kotlin",
  "Swift",
  "PHP",
  "Ruby",
  "Shell",
  "PowerShell",
  "HTML",
  "Dart",
];

interface GoogleResponse {
  items?: { title: string; link: string; snippet: string }[];
  error?: { message: string };
}

export default function OnlineSearch({
  root,
  settings,
  addLog,
}: {
  root: string;
  settings: Settings;
  addLog: (m: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [language, setLanguage] = useState("");
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [google, setGoogle] = useState<GoogleHit[]>([]);
  const [busy, setBusy] = useState(false);
  const [gBusy, setGBusy] = useState(false);

  async function searchGithub() {
    const q = query.trim();
    if (!q) return;
    setBusy(true);
    try {
      const r = await api.searchGithub(q, language, 30);
      setHits(r);
      addLog(`GitHub: ${r.length} result(s) for "${q}"${language ? ` (${language})` : ""}.`);
    } catch (e) {
      addLog(`GitHub search failed: ${String(e)}`);
    }
    setBusy(false);
  }

  async function deepSearch() {
    const q = query.trim();
    if (!q) return;
    const term = `${q} github repository`;
    if (settings.googleApiKey && settings.googleCx) {
      setGBusy(true);
      try {
        const url =
          `https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(settings.googleApiKey)}` +
          `&cx=${encodeURIComponent(settings.googleCx)}&q=${encodeURIComponent(term)}`;
        const resp = await fetch(url);
        const j: GoogleResponse = await resp.json();
        if (j.error) {
          addLog(`Google: ${j.error.message}`);
          setGoogle([]);
        } else {
          setGoogle((j.items ?? []).map((i) => ({ title: i.title, link: i.link, snippet: i.snippet })));
          addLog(`Google: ${j.items?.length ?? 0} related result(s).`);
        }
      } catch (e) {
        addLog(`Google search failed: ${String(e)}`);
      }
      setGBusy(false);
    } else {
      api.openUrl(`https://www.google.com/search?q=${encodeURIComponent(term)}`);
      addLog("Opened Google in your browser (add a Google API key in Settings for in-app results).");
    }
  }

  async function clone(fullName: string) {
    setBusy(true);
    try {
      await api.cloneRepo(fullName, root);
      addLog(`✓ cloned ${fullName} → ${root}`);
    } catch (e) {
      addLog(`✗ clone ${fullName}: ${String(e)}`);
    }
    setBusy(false);
  }

  return (
    <div className="online">
      <div className="onlineBar">
        <input
          className="onlineQuery"
          value={query}
          placeholder="Search GitHub for repositories…  (e.g. iot dashboard, esp32, ai agent)"
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && searchGithub()}
          title="Type keywords. Searches all of GitHub, not just your org."
          spellCheck={false}
        />
        <select
          className="onlineLang"
          value={language}
          onChange={(e) => setLanguage(e.target.value)}
          title="Filter results by primary programming language / type."
        >
          {LANGS.map((l) => (
            <option key={l} value={l}>
              {l === "" ? "any language" : l}
            </option>
          ))}
        </select>
        <button className="btn primary" disabled={busy} onClick={searchGithub} title="Search GitHub repositories by these keywords + language.">
          ⌕ GitHub
        </button>
        <button className="btn" disabled={gBusy} onClick={deepSearch} title="Search the wider web with Google for related projects and repos. Uses your Google API key if set, otherwise opens your browser.">
          🌐 Deep search
        </button>
      </div>

      <div className="onlineResults">
        {hits.length > 0 && (
          <div className="resGroup">
            <h3>GitHub · {hits.length}</h3>
            {hits.map((h) => (
              <div key={h.fullName} className="hitRow">
                <div className="hitMain">
                  <span className="hitName">{h.fullName}</span>
                  {h.language && <span className="hitLang">{h.language}</span>}
                  <span className="hitStars" title="stars">
                    ★ {h.stars}
                  </span>
                </div>
                {h.description && <div className="hitDesc">{h.description}</div>}
                <div className="hitActions">
                  <button className="link" onClick={() => api.openUrl(h.url)} title="Open on GitHub">
                    open ↗
                  </button>
                  <button className="btn tiny" disabled={busy} onClick={() => clone(h.fullName)} title={`git clone into ${root}`}>
                    clone
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {google.length > 0 && (
          <div className="resGroup">
            <h3>Google · related on the web</h3>
            {google.map((g) => (
              <div key={g.link} className="hitRow">
                <div className="hitMain">
                  <span className="hitName">{g.title}</span>
                </div>
                {g.snippet && <div className="hitDesc">{g.snippet}</div>}
                <div className="hitActions">
                  <button className="link" onClick={() => api.openUrl(g.link)} title="Open in browser">
                    {g.link} ↗
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {hits.length === 0 && google.length === 0 && (
          <div className="empty">
            Search all of GitHub by keyword + language, or run a <b>Deep search</b> to find
            related projects across the web. Clone any result straight into your root folder.
          </div>
        )}
      </div>
    </div>
  );
}
