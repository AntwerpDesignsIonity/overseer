import { useState } from "react";
import type { Settings, Prereqs } from "../lib/types";
import { api } from "../lib/api";

export default function SettingsPanel({
  settings,
  onChange,
  onClose,
}: {
  settings: Settings;
  onChange: (s: Settings) => void;
  onClose: () => void;
}) {
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) =>
    onChange({ ...settings, [key]: value });

  const [pubkey, setPubkey] = useState<string | null>(null);
  const [sshMsg, setSshMsg] = useState<string>("");
  const [prereqs, setPrereqs] = useState<Prereqs | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function genKey() {
    setBusy("generating SSH key…");
    try {
      const k = await api.sshKeygen(settings.sshEmail, "");
      setPubkey(k);
      setSshMsg("Key ready. Add it to GitHub, then test the connection.");
    } catch (e) {
      setSshMsg(`keygen failed: ${String(e)}`);
    }
    setBusy(null);
  }
  async function loadKey() {
    setPubkey(await api.sshPubkey());
  }
  async function testConn() {
    setBusy("testing…");
    try {
      setSshMsg("✓ " + (await api.testGitSsh()));
    } catch (e) {
      setSshMsg("✗ " + String(e));
    }
    setBusy(null);
  }
  async function copyKey() {
    if (pubkey) {
      try {
        await navigator.clipboard.writeText(pubkey);
        setSshMsg("public key copied to clipboard.");
      } catch {
        setSshMsg("select the key text above and copy it.");
      }
    }
  }
  async function runPrereqs() {
    setBusy("checking…");
    setPrereqs(await api.checkPrereqs());
    setBusy(null);
  }

  const dot = (ok: boolean) => (
    <span style={{ color: ok ? "#2ecc71" : "#ff4d4d" }}>{ok ? "✓" : "✗"}</span>
  );

  return (
    <div className="drawerBackdrop" onClick={onClose}>
      <aside className="drawer" onClick={(e) => e.stopPropagation()}>
        <header className="drawerHead">
          <h2>Settings</h2>
          <button className="iconBtn" onClick={onClose} title="Close settings">✕</button>
        </header>

        <section className="setGroup">
          <h3>Appearance</h3>
          <label className="setRow" title="Ionity = branded cyan/blue. Dark = neutral dark. Normal = light theme.">
            <span>Theme</span>
            <select
              className="setSelect"
              value={settings.theme}
              onChange={(e) => set("theme", e.target.value as Settings["theme"])}
            >
              <option value="ionity">Ionity (branded)</option>
              <option value="dark">Dark (neutral)</option>
              <option value="light">Normal (light)</option>
            </select>
          </label>
        </section>

        <section className="setGroup">
          <h3>Scanning</h3>
          <label className="setRow" title="Skip the network 'git fetch' for a fast, offline-safe scan. Ahead/behind is read from your last fetch. Turn off for live remote comparison.">
            <span>Quick scan (no fetch)</span>
            <input type="checkbox" checked={settings.quickScan} onChange={(e) => set("quickScan", e.target.checked)} />
          </label>
          <label className="setRow" title="How many repositories are checked in parallel. Higher = faster on many repos.">
            <span>Parallel workers</span>
            <input type="number" min={1} max={32} value={settings.concurrency} onChange={(e) => set("concurrency", Number(e.target.value))} />
          </label>
        </section>

        <section className="setGroup">
          <h3>Auto-sync &amp; push</h3>
          <label className="setRow" title="Periodically fast-forward every repo in the background. Only ever pulls safe fast-forwards — never overwrites local work.">
            <span>Auto-sync repos</span>
            <input type="checkbox" checked={settings.autoSync} onChange={(e) => set("autoSync", e.target.checked)} />
          </label>
          <label className="setRow" title="How often auto-sync runs, in minutes.">
            <span>Interval (minutes)</span>
            <input type="number" min={1} max={1440} value={settings.autoSyncMin} onChange={(e) => set("autoSyncMin", Number(e.target.value))} />
          </label>
          <label className="setRow" title="Show a Push button on repos that are ahead. Pushing writes to the remote — off by default for safety.">
            <span>Enable push button</span>
            <input type="checkbox" checked={settings.allowPush} onChange={(e) => set("allowPush", e.target.checked)} />
          </label>
        </section>

        <section className="setGroup">
          <h3>SSH &amp; connection</h3>
          <p className="setHint">
            Connect to GitHub over SSH. Generate a key, add it to your account, then test. Your
            private key never leaves this machine.
          </p>
          <label className="setRow col" title="Email/comment baked into the generated SSH key.">
            <span>Key email</span>
            <input value={settings.sshEmail} onChange={(e) => set("sshEmail", e.target.value)} />
          </label>
          <div className="setLinks">
            <button className="btn tiny" disabled={!!busy} onClick={genKey} title="Create an ed25519 SSH key (~/.ssh/id_ed25519_ionity) if one doesn't exist.">Generate key</button>
            <button className="btn tiny" disabled={!!busy} onClick={loadKey} title="Load an existing OVERSEER SSH public key.">Load key</button>
            <button className="btn tiny" disabled={!!busy} onClick={testConn} title="Run ssh -T git@github.com to verify the connection.">Test connection</button>
          </div>
          {pubkey && (
            <>
              <textarea className="identityBox" readOnly rows={3} value={pubkey} />
              <div className="setLinks">
                <button className="btn tiny" onClick={copyKey} title="Copy the public key to the clipboard.">Copy public key</button>
                <button className="link" onClick={() => api.openUrl("https://github.com/settings/ssh/new")} title="Open GitHub → add a new SSH key.">add key on GitHub ↗</button>
              </div>
            </>
          )}
          {sshMsg && <p className="setHint">{sshMsg}</p>}
        </section>

        <section className="setGroup">
          <h3>Prerequisites</h3>
          <div className="setLinks">
            <button className="btn tiny" disabled={!!busy} onClick={runPrereqs} title="Check that git, gh, node and ssh are installed.">Check dependencies</button>
          </div>
          {prereqs && (
            <div className="prereqGrid">
              <span>{dot(prereqs.git)} git</span>
              <span>{dot(prereqs.gh)} gh (GitHub CLI)</span>
              <span>{dot(prereqs.node)} node</span>
              <span>{dot(prereqs.ssh)} ssh</span>
            </div>
          )}
          {prereqs && (!prereqs.git || !prereqs.gh || !prereqs.node) && (
            <div className="setLinks">
              {!prereqs.git && <button className="link" onClick={() => api.openUrl("https://git-scm.com/downloads")}>install git ↗</button>}
              {!prereqs.gh && <button className="link" onClick={() => api.openUrl("https://cli.github.com/")}>install gh ↗</button>}
              {!prereqs.node && <button className="link" onClick={() => api.openUrl("https://nodejs.org/")}>install node ↗</button>}
            </div>
          )}
        </section>

        <section className="setGroup">
          <h3>Window &amp; sound</h3>
          <label className="setRow" title="Hide OVERSEER to the system tray instead of quitting when you close the window.">
            <span>Minimize to tray on close</span>
            <input type="checkbox" checked={settings.closeToTray} onChange={(e) => set("closeToTray", e.target.checked)} />
          </label>
          <label className="setRow" title="Play the 8-bit sound during the intro animation.">
            <span>Intro sound</span>
            <input type="checkbox" checked={settings.sound} onChange={(e) => set("sound", e.target.checked)} />
          </label>
        </section>

        <section className="setGroup">
          <h3>Identity (written into each copy)</h3>
          <p className="setHint">
            Saved as <b>IONITY-IDENTITY.txt</b> in your root folder whenever you clone — your
            "who I am / who we are" stamped onto the collection.
          </p>
          <textarea className="identityBox" value={settings.identity} onChange={(e) => set("identity", e.target.value)} rows={11} spellCheck={false} />
        </section>

        <section className="setGroup">
          <h3>Google deep search</h3>
          <p className="setHint">
            Searches the web for related projects from inside OVERSEER. Uses a Google
            <b> Programmable Search</b> API key + engine id (no account login needed). Leave
            blank to fall back to opening results in your browser.
          </p>
          <label className="setRow col" title="Your Google Programmable Search Engine API key."><span>API key</span>
            <input type="password" value={settings.googleApiKey} placeholder="AIza…" onChange={(e) => set("googleApiKey", e.target.value)} />
          </label>
          <label className="setRow col" title="Your Programmable Search Engine ID (cx)."><span>Search engine id (cx)</span>
            <input value={settings.googleCx} placeholder="0123…:abcd" onChange={(e) => set("googleCx", e.target.value)} />
          </label>
          <div className="setLinks">
            <button className="link" onClick={() => api.openUrl("https://programmablesearchengine.google.com/")}>create a search engine ↗</button>
            <button className="link" onClick={() => api.openUrl("https://developers.google.com/custom-search/v1/overview")}>get an API key ↗</button>
          </div>
        </section>

        <p className="setHint" style={{ marginTop: 18, opacity: 0.7 }}>
          🔒 Security: OVERSEER never stores GitHub tokens — sign-in is handled by the gh CLI's OS
          keychain. SSH private keys stay on this machine. Only your Google API key (if set) is
          saved locally.
        </p>
      </aside>
    </div>
  );
}
