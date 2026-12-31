import { useEffect, useMemo, useRef, useState } from "react";
import type { AdminTableSettings, AdminUser, TableMode } from "../api/admin";
import { clearAllGames } from "../api/profile";
import { useAuth } from "../auth/useAuth";
import ErrorAlert, { SuccessAlert } from "../components/ErrorAlert";
import { AdminRowsSkeleton } from "../components/Skeleton";
import { TablePicker } from "../components/TableSwitcher";
import { invalidateGames, useAdminUsersQuery, useProfileQuery, useSaveTableSettingsMutation, useSetUserBlockedMutation, useSetUserTesterMutation } from "../data/queries";
import "../styles/admin.css";
import "../styles/admin-mobile.css";
import "../styles/admin-user-email.css";

type PendingChange = { user: AdminUser; blocked: boolean };

const PAGE_SIZE = 5;

export default function Admin() {
  const { token } = useAuth();
  const ownId = useMemo(() => subjectOf(token), [token]);
  const usersQuery = useAdminUsersQuery(token);
  const blockMutation = useSetUserBlockedMutation(token);
  const testerMutation = useSetUserTesterMutation(token);
  const users: AdminUser[] = usersQuery.data ?? [];
  const loading = usersQuery.isPending;
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const listRef = useRef<HTMLDivElement>(null);
  const [pending, setPending] = useState<PendingChange | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showDoomsdayConfirmation, setShowDoomsdayConfirmation] = useState(false);
  const [confirmationText, setConfirmationText] = useState("");
  const [clearing, setClearing] = useState(false);

  useEffect(() => {
    if (usersQuery.isError) setError(messageOf(usersQuery.error, "Couldn't load users."));
  }, [usersQuery.isError, usersQuery.error]);

  useEffect(() => {
    if (!pending) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPending(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pending]);

  const visibleUsers = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return users;
    return users.filter((user) =>
      (user.username ?? "").toLowerCase().includes(needle) || user.userId.toLowerCase().includes(needle));
  }, [users, query]);

  // Filtering happens over all users first; the page is then clamped so it never points past the last page.
  const totalPages = Math.max(1, Math.ceil(visibleUsers.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  useEffect(() => {
    if (page !== currentPage) setPage(currentPage);
  }, [page, currentPage]);
  const pageStart = (currentPage - 1) * PAGE_SIZE;
  const pagedUsers = visibleUsers.slice(pageStart, pageStart + PAGE_SIZE);
  const rangeStart = visibleUsers.length === 0 ? 0 : pageStart + 1;
  const rangeEnd = Math.min(pageStart + PAGE_SIZE, visibleUsers.length);

  const goToPage = (next: number) => {
    setPage(next);
    // The pager sits below the list, so bring the top of the list back into view after a page change.
    const list = listRef.current;
    if (list && list.getBoundingClientRect().top < 0) list.scrollIntoView({ block: "start" });
  };

  const confirmChange = async () => {
    if (!pending) return;
    const { user, blocked } = pending;
    setPending(null);
    setBusyUserId(user.userId);
    setError(null);
    try {
      // The row updates optimistically and rolls back on error; the mutation refetches the list when it settles.
      await blockMutation.mutateAsync({ userId: user.userId, blocked });
    } catch (cause) {
      setError(messageOf(cause, blocked ? "Couldn't block this user." : "Couldn't unblock this user."));
    } finally {
      setBusyUserId(null);
    }
  };

  const changeTester = async (user: AdminUser, tester: boolean) => {
    setError(null);
    try {
      await testerMutation.mutateAsync({ userId: user.userId, tester });
    } catch (cause) {
      setError(messageOf(cause, "Couldn't change the testers."));
    }
  };

  const handleClearGames = async () => {
    if (confirmationText !== "DELETE") return;
    setError(null);
    setNotice(null);
    setClearing(true);
    try {
      const result = await clearAllGames(token);
      void invalidateGames(token);
      setShowDoomsdayConfirmation(false);
      setConfirmationText("");
      setNotice(result.failedConnections === 0
        ? `Removed ${result.deletedGames} games and closed ${result.closedConnections} live connections. Your profiles and ratings are unchanged.`
        : `Removed ${result.deletedGames} games. Closed ${result.closedConnections} connections; ${result.failedConnections} could not be closed. Please try again.`);
    } catch (cause) {
      setError(messageOf(cause, "Couldn't clear the active games."));
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="admin-page fade-in">
      <ErrorAlert message={error} onDismiss={() => setError(null)} />
      <SuccessAlert message={notice} onDismiss={() => setNotice(null)} />
      <header className="lobby-welcome">
        <div>
          <h1>Admin</h1>
          <p>Review players, block accounts that break the rules and choose who tests new tables.</p>
        </div>
      </header>

      <div className="admin-toolbar">
        <input
          className="input admin-search"
          type="search"
          placeholder="Search by nickname or user id"
          aria-label="Search users"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(1);
          }}
        />
        {/* Always rendered so the toolbar keeps its height while loading (on phones the count sits on its own line). */}
        <p className="admin-count">{loading ? " " : `${visibleUsers.length} of ${users.length} users`}</p>
      </div>

      {loading ? (
        <AdminRowsSkeleton rows={PAGE_SIZE} />
      ) : visibleUsers.length === 0 ? (
        <p className="lobby-rankings-message">No users match your search.</p>
      ) : (
        <>
        <div className="admin-table-wrap glass" ref={listRef}>
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">User</th>
                <th scope="col"><span className="visually-hidden">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {pagedUsers.map((user) => {
                const isSelf = user.userId === ownId;
                const busy = busyUserId === user.userId;
                const email = user.email || null;
                return (
                  <tr key={user.userId} className={user.blocked ? "admin-row blocked" : "admin-row"}>
                    {/* One cell for the user: name, email, id, then ELO and status on one line. */}
                    <td data-label="User">
                      <span className="admin-username">{user.username || "(no nickname)"}</span>
                      {email
                        ? <span className="admin-email">{email}</span>
                        : <span className="admin-email admin-email-empty" role="img" aria-label="No email on record">—</span>}
                      <span className="admin-userid">
                        {user.userId}
                        {isSelf && <span className="admin-you">This is you</span>}
                      </span>
                      <span className="admin-meta">
                        <span className="admin-meta-elo">{Math.round(user.eloScore)} Elo</span>
                        {user.blocked
                          ? <span className="badge admin-blocked-badge">Blocked</span>
                          : <span className="admin-active">Active</span>}
                      </span>
                    </td>
                    <td data-label="Action" className="admin-action-cell">
                      <label className="admin-tester">
                        <input
                          type="checkbox"
                          aria-label={`Tester: ${user.username || user.userId}`}
                          checked={user.tester}
                          disabled={testerMutation.isPending}
                          onChange={(event) => void changeTester(user, event.target.checked)}
                        />
                        Tester
                      </label>
                      {user.blocked ? (
                        <button
                          className="button secondary admin-action"
                          type="button"
                          disabled={busy}
                          onClick={() => setPending({ user, blocked: false })}
                        >
                          {busy ? "Saving…" : "Unblock"}
                        </button>
                      ) : (
                        <button
                          className="button danger admin-action"
                          type="button"
                          disabled={busy || isSelf}
                          title={isSelf ? "You cannot block your own account" : undefined}
                          onClick={() => setPending({ user, blocked: true })}
                        >
                          {busy ? "Saving…" : "Block"}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <nav className="admin-pager" aria-label="User list pages">
          <button
            className="button secondary admin-pager-button"
            type="button"
            aria-label="Previous page"
            disabled={currentPage <= 1}
            onClick={() => goToPage(currentPage - 1)}
          >
            Previous
          </button>
          <p className="admin-pager-status" aria-live="polite">
            <span>Page {currentPage} of {totalPages}</span>
            <span className="admin-pager-range">{rangeStart}–{rangeEnd} of {visibleUsers.length} users</span>
          </p>
          <button
            className="button secondary admin-pager-button"
            type="button"
            aria-label="Next page"
            disabled={currentPage >= totalPages}
            onClick={() => goToPage(currentPage + 1)}
          >
            Next
          </button>
        </nav>
        </>
      )}

      <TableSettingsCard token={token} users={usersQuery.data} onError={setError} onNotice={setNotice} />

      <section className="glass card admin-maintenance" aria-labelledby="admin-maintenance-title">
        <h3 className="title" id="admin-maintenance-title">Game Maintenance</h3>
        <p className="admin-dialog-text">
          Clear all active game sessions and disconnect their players. Player profiles and ratings stay saved.
        </p>
        <button className="button danger" type="button" onClick={() => setShowDoomsdayConfirmation(true)}>
          Clear All Active Games
        </button>
      </section>

      {showDoomsdayConfirmation && (
        <div className="modal-backdrop" role="presentation">
          <div className="glass card admin-dialog" role="dialog" aria-modal="true" aria-labelledby="doomsday-title">
            <h3 className="title" id="doomsday-title">Clear every active game?</h3>
            <p className="admin-dialog-text">
              This permanently deletes every active game and closes every live game connection. User profiles and ratings are kept. Type DELETE to confirm.
            </p>
            <input
              className="input"
              aria-label="Type DELETE to confirm"
              value={confirmationText}
              onChange={(event) => setConfirmationText(event.target.value)}
              disabled={clearing}
            />
            <div className="admin-dialog-actions">
              <button className="button danger" type="button" onClick={handleClearGames} disabled={confirmationText !== "DELETE" || clearing}>
                {clearing ? "Clearing..." : "Confirm and Clear Games"}
              </button>
              <button className="button secondary" type="button" onClick={() => setShowDoomsdayConfirmation(false)} disabled={clearing}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {pending && (
        <div className="modal-backdrop" role="presentation">
          <div className="glass card admin-dialog" role="dialog" aria-modal="true" aria-labelledby="admin-confirm-title">
            <h3 className="title" id="admin-confirm-title">
              {pending.blocked ? "Block" : "Unblock"} {pending.user.username || "this user"}?
            </h3>
            <p className="admin-dialog-text">
              {pending.blocked
                ? "They will be signed out of live games and removed from lobbies they have not started. Every request they make will be refused until you unblock them."
                : "They will be able to play and join games again."}
            </p>
            <div className="admin-dialog-actions">
              <button
                className={pending.blocked ? "button danger" : "button"}
                type="button"
                onClick={confirmChange}
              >
                {pending.blocked ? "Block user" : "Unblock user"}
              </button>
              <button className="button secondary" type="button" onClick={() => setPending(null)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const MODES: { mode: TableMode; name: string; saved: string }[] = [
  { mode: "off", name: "Off", saved: "Extra tables are off. Everyone plays on Classic." },
  { mode: "test", name: "Test", saved: "Extra tables are in test. Only testers get them." },
  { mode: "prod", name: "Prod", saved: "Extra tables are on for everyone." }
];

function modeText(mode: TableMode, users?: AdminUser[]): string {
  if (mode === "off") return "Everyone plays on Classic. Players get their own table back when you turn this on again.";
  if (mode === "prod") return "Every player can use the extra tables, and the sign-in page shows the new design.";
  const rule = "Only testers can use the extra tables. Everyone else plays on Classic.";
  if (!users) return rule;
  const testers = users.filter((user) => user.tester).map((user) => user.username || "(no nickname)");
  return `${rule} ${testers.length ? `Testers now: ${testers.join(", ")}.` : "There are no testers yet. Tick Tester next to a player above."}`;
}

type TableSettingsCardProps = {
  token: string;
  /** Missing until the list has loaded. */
  users?: AdminUser[];
  onError: (message: string | null) => void;
  onNotice: (message: string | null) => void;
};

/** Who gets the extra tables, and the table for those who haven't picked one. Nothing changes for players until Save. */
function TableSettingsCard({ token, users, onError, onNotice }: TableSettingsCardProps) {
  const saved = useProfileQuery(token).data?.tableSettings;
  const saveMutation = useSaveTableSettingsMutation(token);
  const [draft, setDraft] = useState<AdminTableSettings | null>(null);
  const settings = draft ?? saved;
  const saving = saveMutation.isPending;

  if (!settings) return null;

  const save = async () => {
    onError(null);
    onNotice(null);
    try {
      await saveMutation.mutateAsync(settings);
      setDraft(null);
      onNotice(MODES.find(({ mode }) => mode === settings.mode)!.saved);
    } catch (cause) {
      onError(messageOf(cause, "Couldn't save the table settings."));
    }
  };

  return (
    <section className="glass card admin-maintenance" aria-labelledby="admin-tables-title">
      <h3 className="title" id="admin-tables-title">Tables</h3>
      <fieldset className="admin-modes" disabled={saving}>
        <legend>Extra tables</legend>
        {MODES.map(({ mode, name }) => (
          <label key={mode}>
            <input type="radio" name="table-mode" checked={settings.mode === mode} onChange={() => setDraft({ ...settings, mode })} />
            <span>{name}</span>
          </label>
        ))}
      </fieldset>
      <p className="admin-dialog-text">{modeText(settings.mode, users)}</p>
      {settings.mode !== "off" && (
        <>
          <p className="admin-dialog-text admin-default-table">Default table, for those who haven't picked one themselves.</p>
          <TablePicker look={settings.defaultLook} onPick={(defaultLook) => setDraft({ ...settings, defaultLook })} />
        </>
      )}
      <button className="button" type="button" onClick={save} disabled={!draft || saving}>
        {saving ? "Saving…" : "Save"}
      </button>
    </section>
  );
}

// Cognito subject (user id) from the ID token payload, used to stop admins blocking themselves.
function subjectOf(token: string): string | null {
  try {
    const base64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const claims = JSON.parse(atob(base64)) as { sub?: unknown };
    return typeof claims.sub === "string" ? claims.sub : null;
  } catch {
    return null;
  }
}

function messageOf(cause: unknown, fallback: string): string {
  return cause instanceof Error ? cause.message : fallback;
}
