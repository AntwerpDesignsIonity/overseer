import type { Account } from "../lib/types";

/**
 * Top account strip. Switch the active GitHub identity (personal / business)
 * via the gh CLI, add a new sign-in, or browse in public (signed-out) mode.
 */
export default function AccountBar({
  accounts,
  onSwitch,
  onLogin,
  onRefresh,
}: {
  accounts: Account[];
  onSwitch: (login: string) => void;
  onLogin: () => void;
  onRefresh: () => void;
}) {
  const active = accounts.find((a) => a.active);

  return (
    <div className="acctBar">
      <span className="acctLabel">GitHub account</span>
      <select
        className="acctSelect"
        value={active?.login ?? ""}
        onChange={(e) => onSwitch(e.target.value)}
        title="Switch the active GitHub account. Clones and private data use this identity. Personal and business accounts both appear here."
      >
        {accounts.length === 0 && <option value="">not signed in — public mode</option>}
        {accounts.map((a) => (
          <option key={a.login} value={a.login}>
            {a.login}
            {a.active ? "  ●" : ""}
          </option>
        ))}
      </select>

      <button className="btn tiny" onClick={onLogin} title="Sign in or add another GitHub account (opens a terminal for gh auth login).">
        + Sign in
      </button>
      <button className="iconBtn small" onClick={onRefresh} title="Re-read the signed-in accounts.">
        ↻
      </button>

      <span className="acctHint">
        {active ? (
          <>signed in — using <b>{active.login}</b>'s connected data</>
        ) : (
          <>public mode — read-only public data only</>
        )}
      </span>
    </div>
  );
}
