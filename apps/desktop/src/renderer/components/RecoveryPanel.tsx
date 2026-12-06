import { useCallback, useEffect, useState } from "react";
import {
  canRestore,
  describeRecoveryPoints,
  discardedText,
  inBrowserStorage,
  restoreDiscardedVersion,
  type ProjectFile,
  type SyncConflict,
} from "@vcwriter/domain";
import type { SnapshotSummary } from "../../preload/index";
import { N_, t, useLanguage } from "../i18n";

const REASON_LABEL: Record<string, string> = {
  autosave: N_("Autosave"),
  manual: N_("Manual"),
  pre_migration: N_("Before a format upgrade"),
  pre_sync: N_("Before a sync that had conflicts"),
  pre_transfer: N_("Before extracts were sent in"),
};

const when = (iso: string): string => new Date(iso).toLocaleString();

const size = (bytes: number): string =>
  bytes < 1024
    ? `${bytes} B`
    : bytes < 1024 * 1024
      ? `${Math.round(bytes / 1024)} KB`
      : `${(bytes / 1048576).toFixed(1)} MB`;

interface Props {
  file: ProjectFile;
  path: string;
  conflicts: SyncConflict[];
  onRestoreVersion(next: ProjectFile): void;
  onRestoreSnapshot(loaded: {
    path: string;
    file: ProjectFile;
    contentHash: string;
  }): void;
  onConflictResolved(id: string): void;
}

/**
 * Recovery (spec §15: no manuscript data loss on crash, update, connectivity
 * interruption or sync conflict).
 *
 * Two ways back, in the order a writer needs them. A sync that overwrote
 * something shows what it overwrote and offers to put it back — which is the
 * only thing that makes the conflict rule honest, because a merge that names
 * the loser and then discards it has still lost the writing. Below that, the
 * snapshots that were being taken all along but which nothing until now could
 * open.
 */
export function RecoveryPanel({
  file,
  path,
  conflicts,
  onRestoreVersion,
  onRestoreSnapshot,
  onConflictResolved,
}: Props) {
  useLanguage();
  const [snapshots, setSnapshots] = useState<SnapshotSummary[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const result = await window.vcwriter.listSnapshots(path);
    if (result.ok && result.data) setSnapshots(result.data);
  }, [path]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const restoreVersion = (conflict: SyncConflict) => {
    if (!canRestore(file, conflict)) {
      setError(
        t("“{label}” cannot be put back on its own — the scene it belonged to is gone. Restore a snapshot from before the sync instead.", { label: conflict.label }),
      );
      return;
    }
    onRestoreVersion(restoreDiscardedVersion(file, conflict));
    onConflictResolved(conflict.id);
    setMessage(
      t("Put back the other version of “{label}”. It will go out on the next sync.", { label: conflict.label }),
    );
    setError(null);
  };

  const restore = async (snapshot: SnapshotSummary) => {
    setBusy(true);
    setError(null);
    setMessage(null);
    const result = await window.vcwriter.restoreSnapshot({
      path,
      snapshotId: snapshot.id,
    });
    setBusy(false);

    if (!result.ok || !result.data) {
      setError(result.error ?? t("That snapshot could not be restored"));
      return;
    }
    onRestoreSnapshot(result.data);
    setMessage(
      t("Restored the copy from {when}. The version you had was snapshotted first.", { when: when(snapshot.createdAt) }),
    );
    void refresh();
  };

  /**
   * **Absent rather than standing empty** (addendum 33 §12). Driving the
   * preview put *Overwritten by a sync — nothing has been overwritten* at the
   * top of the page on a host that has no sync and never will, which is the
   * same fault the sentence below it had just lost: a section advertising
   * what this host cannot do, and the first thing a writer sees on the page
   * they came to for the other one. It stands on the desktop, where a
   * conflict is a real thing and this is where it would appear.
   */
  const syncs = !inBrowserStorage(path);

  return (
    <div className="recovery">
      {syncs ? (
        <section>
          <h2>{t('Overwritten by a sync')}</h2>
          {conflicts.length === 0 ? (
            <p className="muted">
              {t("Nothing has been overwritten. Conflicts from a sync are listed here.")}
            </p>
          ) : (
            <ul className="recovery-list">
              {conflicts.map((conflict) => {
                const text = discardedText(conflict);
                const open = expanded === conflict.id;
                return (
                  <li key={conflict.id}>
                    <div className="recovery-row">
                      <div>
                        <strong>{conflict.label}</strong>
                        <p className="muted">
                          {t(
                            conflict.kept === "local"
                              ? N_("Kept the version from this computer ({kept}). The other was written {other}.")
                              : N_("Kept the version from elsewhere ({kept}). The other was written {other}."),
                            {
                              kept: when(conflict.kept === "local" ? conflict.localUpdatedAt : conflict.remoteUpdatedAt),
                              other: when(conflict.kept === "local" ? conflict.remoteUpdatedAt : conflict.localUpdatedAt),
                            },
                          )}
                        </p>
                      </div>
                      <div className="recovery-actions">
                        {text ? (
                          <button
                            type="button"
                            onClick={() =>
                              setExpanded(open ? null : conflict.id)
                            }
                          >
                            {open ? t("Hide") : t("Show what was overwritten")}
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="primary"
                          onClick={() => restoreVersion(conflict)}
                        >
                          {t('Put that version back')}
                        </button>
                      </div>
                    </div>
                    {open && text ? (
                      <pre className="recovery-text">{text}</pre>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      <section>
        <h2>{t('Snapshots')}</h2>
        {/* **One copy of the promise, and it differs by host** (addendum 33
            §12): on a disk these sit beside the project, and in a browser
            they are in that browser — which is the one thing somebody
            relying on this net has to be told. */}
        <p className="muted">{t(describeRecoveryPoints(path))}</p>
        {snapshots.length === 0 ? (
          <p className="muted">{t('No snapshots yet for this project.')}</p>
        ) : (
          <ul className="recovery-list">
            {snapshots.map((snapshot) => (
              <li key={snapshot.id}>
                <div className="recovery-row">
                  <div>
                    {/* A named point says its name; one taken by a timer has
                        nothing true to say but when (addendum 07 §9). */}
                    <strong>
                      {snapshot.label?.trim() || when(snapshot.createdAt)}
                    </strong>
                    <p className="muted">
                      {snapshot.label?.trim()
                        ? when(snapshot.createdAt)
                        : (REASON_LABEL[snapshot.reason] ? t(REASON_LABEL[snapshot.reason]!) : snapshot.reason)}
                      {snapshot.sizeBytes > 0
                        ? ` · ${size(snapshot.sizeBytes)}`
                        : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void restore(snapshot)}
                  >
                    {t('Restore')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {message ? <p className="notice">{message}</p> : null}
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
