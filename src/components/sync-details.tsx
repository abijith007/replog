"use client";
import { Modal } from "./ui";

export default function SyncDetails({
  status,
  syncedAt,
  pending,
  durable,
  issue,
  onSync,
  onClose,
  onRecoveryExport,
}: {
  status: string;
  syncedAt: string | null;
  pending: { label: string; count: number }[] | null;
  durable: boolean;
  issue?: string;
  onSync: () => void;
  onClose: () => void;
  onRecoveryExport?: (source: "local" | "remote") => void;
}) {
  const count = pending?.reduce((n, group) => n + group.count, 0);
  return (
    <Modal
      title="Sync details"
      onClose={onClose}
      className="sync-details-modal"
    >
      <p className="sync-detail-state">
        {status === "saved"
          ? "Up to date"
          : status === "saving"
            ? "Syncing changes…"
            : status === "local"
              ? "Server offline"
              : "Sync needs attention"}
      </p>
      <dl className="sync-detail-facts">
        <div>
          <dt>Last successful sync</dt>
          <dd>
            {syncedAt ? (
              <time dateTime={syncedAt}>
                {new Date(syncedAt).toLocaleString(undefined, {
                  month: "short",
                  day: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                })}
              </time>
            ) : (
              "Not confirmed on this device"
            )}
          </dd>
        </div>
        <div>
          <dt>Pending changes</dt>
          <dd>
            {status === "saved"
              ? "None"
              : count === undefined
                ? "Waiting to compare with server"
                : `${count} changed ${count === 1 ? "record" : "records"}`}
          </dd>
        </div>
        <div>
          <dt>Device copy</dt>
          <dd>
            {durable
              ? "Saved on this device"
              : status === "saved"
                ? "Saved on server"
                : "Saving — keep this tab open"}
          </dd>
        </div>
      </dl>
      {status !== "saved" && !!pending?.length && (
        <ul className="sync-pending-list">
          {pending.map((group) => (
            <li key={group.label}>
              <span>{group.label}</span>
              <strong>{group.count}</strong>
            </li>
          ))}
        </ul>
      )}
      {issue && status === "error" && <p className="form-error">{issue}</p>}
      {onRecoveryExport && (
        <details className="sync-review-backups">
          <summary>Copies from your last sync review</summary>
          <p>Saved on this device before your choices were applied.</p>
          <button
            className="text-btn"
            onClick={() => onRecoveryExport("local")}
          >
            Download previous device copy
          </button>
          <button
            className="text-btn"
            onClick={() => onRecoveryExport("remote")}
          >
            Download previous online copy
          </button>
        </details>
      )}
      <button
        className="btn primary"
        disabled={status === "saving"}
        onClick={onSync}
      >
        Sync now
      </button>
    </Modal>
  );
}
