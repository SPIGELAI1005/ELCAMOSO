"use client";

import { useState } from "react";
import { Link } from "@tanstack/react-router";

import { deleteAccountDataFn, exportAccountDataFn } from "@/lib/account/server-fns";
import { useAccount } from "@/lib/account/AccountProvider";

/** Export and delete personal account data from Settings → Privacy. */
export function AccountPrivacyControls() {
  const { isAuthenticated, isLoading, refresh } = useAccount();
  const [exporting, setExporting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (isLoading) {
    return <p className="mt-2 text-sm text-muted-foreground">Loading account…</p>;
  }
  if (!isAuthenticated) {
    return (
      <p className="mt-2 text-sm text-muted-foreground">
        Sign in to export or delete the personal data stored with your account.
      </p>
    );
  }

  async function handleExport() {
    setExporting(true);
    setError(null);
    setMessage(null);
    try {
      const data = await exportAccountDataFn();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "elcamoso-account-export.json";
      a.click();
      URL.revokeObjectURL(url);
      setMessage("A copy of your account data was downloaded.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not export your data.");
    } finally {
      setExporting(false);
    }
  }

  async function handleDelete() {
    if (confirmText !== "DELETE") {
      setError("Type DELETE to confirm.");
      return;
    }
    setDeleting(true);
    setError(null);
    setMessage(null);
    try {
      const result = await deleteAccountDataFn({ data: { confirm: "DELETE" } });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      await refresh();
      setConfirmOpen(false);
      setConfirmText("");
      setMessage("Your account data has been deleted and you have been signed out.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete your data.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="mt-4 space-y-4">
      <p className="text-sm text-muted-foreground">
        Download a copy of the account details we store, or permanently delete that data. Deleting
        an account does not cancel an active paid subscription — cancel billing first.
      </p>
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          disabled={exporting || deleting}
          onClick={() => void handleExport()}
          className="inline-flex h-11 items-center justify-center rounded-full border border-border px-4 text-[11px] tracking-[0.16em] uppercase disabled:opacity-50"
        >
          {exporting ? "Preparing…" : "Export my data"}
        </button>
        <button
          type="button"
          disabled={exporting || deleting}
          onClick={() => {
            setConfirmOpen(true);
            setError(null);
            setMessage(null);
          }}
          className="inline-flex h-11 items-center justify-center rounded-full border border-border px-4 text-[11px] tracking-[0.16em] uppercase disabled:opacity-50"
        >
          Delete my data
        </button>
      </div>
      {confirmOpen ? (
        <div className="space-y-3 border border-border p-4" data-testid="delete-data-confirm">
          <p className="text-sm text-foreground">
            This erases your ELCAMOSO account record and signs you out. If you have an active or
            past-due subscription, go to{" "}
            <Link to="/legal/cancel" className="underline underline-offset-2">
              Cancel contract
            </Link>{" "}
            first — we will not cancel Stripe billing for you. A Lifetime purchase is not a
            recurring subscription; deleting the account ends that access and is not a refund.
          </p>
          <label className="block space-y-2 text-sm">
            <span className="text-[11px] tracking-[0.16em] text-foreground/80 uppercase">
              Type DELETE to confirm
            </span>
            <input
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              className="h-11 w-full rounded-full border border-border bg-transparent px-4 text-sm outline-none focus:border-foreground/30"
              autoComplete="off"
            />
          </label>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={deleting}
              onClick={() => void handleDelete()}
              className="inline-flex h-11 items-center justify-center rounded-full bg-primary px-4 text-[11px] tracking-[0.16em] text-primary-foreground uppercase disabled:opacity-50"
            >
              {deleting ? "Deleting…" : "Delete permanently"}
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={() => {
                setConfirmOpen(false);
                setConfirmText("");
              }}
              className="inline-flex h-11 items-center justify-center rounded-full border border-border px-4 text-[11px] tracking-[0.16em] uppercase"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}
      {message ? (
        <p className="text-sm text-muted-foreground" role="status">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}{" "}
          {error.includes("Cancel contract") ? (
            <Link to="/legal/cancel" className="underline underline-offset-2">
              Open cancellation
            </Link>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
