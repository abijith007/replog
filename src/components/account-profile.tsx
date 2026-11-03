"use client";
import { useRef, useState } from "react";
import {
  Check,
  KeyRound,
  Pencil,
  UserRound,
  Camera,
  Trash2,
} from "lucide-react";
import type { User } from "./auth-screen";
import { Modal } from "./ui";
import Avatar, { prepareAvatar } from "./avatar";

export default function AccountProfile({
  user,
  onSave,
  onPassword,
}: {
  user: User;
  onSave: (user: User) => void;
  onPassword: () => void;
}) {
  const [editing, setEditing] = useState(false);
  const [preview, setPreview] = useState(""),
    [photoBusy, setPhotoBusy] = useState(false),
    [photoError, setPhotoError] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);
  async function savePhoto(remove = false) {
    if (photoBusy) return;
    setPhotoBusy(true);
    setPhotoError("");
    try {
      const response = await fetch("/api/avatar", {
        method: remove ? "DELETE" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerId: user.id,
          ...(!remove ? { image: preview.split(",")[1] } : {}),
        }),
      });
      const body = await response.json();
      if (!response.ok)
        throw new Error(body.error ?? "Unable to save your photo.");
      onSave(body.user);
      setPreview("");
    } catch (error) {
      setPhotoError(
        error instanceof Error
          ? error.message
          : "Connect to your server to save your photo.",
      );
    } finally {
      setPhotoBusy(false);
    }
  }
  return (
    <section className="card account-profile" id="account-settings">
      <div className="card-heading">
        <div>
          <h2>Account</h2>
          <p>Your profile and sign-in details.</p>
        </div>
        <span className="soft-icon">
          <UserRound size={20} />
        </span>
      </div>
      <div className="account-avatar-row">
        <Avatar
          user={user}
          className="account-avatar-preview"
          preview={preview}
        />
        <div className="account-avatar-controls">
          <strong>Profile photo</strong>
          <div className="account-avatar-actions">
            <button
              className="btn secondary"
              disabled={photoBusy}
              onClick={() => fileInput.current?.click()}
            >
              <Camera size={16} />
              {user.avatarVersion ? "Change photo" : "Upload photo"}
            </button>
            {preview ? (
              <>
                <button
                  className="btn primary"
                  disabled={photoBusy}
                  onClick={() => void savePhoto()}
                >
                  {photoBusy ? "Saving…" : "Save photo"}
                </button>
                <button
                  className="text-btn"
                  disabled={photoBusy}
                  onClick={() => setPreview("")}
                >
                  Cancel
                </button>
              </>
            ) : (
              user.avatarVersion && (
                <button
                  className="text-btn"
                  disabled={photoBusy}
                  onClick={() => void savePhoto(true)}
                >
                  <Trash2 size={15} />
                  Remove photo
                </button>
              )
            )}
          </div>
          <small>
            {preview
              ? "Preview · centered square crop"
              : "Shown on your account across devices."}
          </small>
        </div>
        <input
          className="avatar-file-input"
          ref={fileInput}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif"
          aria-label="Choose profile photo"
          disabled={photoBusy}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (!file) return;
            setPhotoBusy(true);
            setPhotoError("");
            try {
              setPreview(await prepareAvatar(file));
            } catch (error) {
              setPhotoError(
                error instanceof Error
                  ? error.message
                  : "Unable to open photo.",
              );
            } finally {
              setPhotoBusy(false);
            }
          }}
        />
      </div>
      {photoError && (
        <div className="form-error" role="alert">
          {photoError}
        </div>
      )}
      <dl className="account-details">
        <div>
          <dt>Name</dt>
          <dd>{user.name}</dd>
        </div>
        <div>
          <dt>Email address</dt>
          <dd>{user.email}</dd>
        </div>
        <div>
          <dt>Username</dt>
          <dd>{user.username || "Not set"}</dd>
        </div>
      </dl>
      <p className="fineprint">Sign in with your email or username.</p>
      <div className="sample-actions">
        <button className="btn primary" onClick={() => setEditing(true)}>
          <Pencil size={16} />
          Edit profile
        </button>
        <button className="btn secondary" onClick={onPassword}>
          <KeyRound size={16} />
          Change password
        </button>
      </div>
      {editing && (
        <ProfileEditor
          user={user}
          onClose={() => setEditing(false)}
          onSave={onSave}
        />
      )}
    </section>
  );
}

function ProfileEditor({
  user,
  onSave,
  onClose,
}: {
  user: User;
  onSave: (user: User) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(user.name),
    [email, setEmail] = useState(user.email),
    [username, setUsername] = useState(user.username ?? ""),
    [current, setCurrent] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const emailChanged = email.trim().toLowerCase() !== user.email;
  const changed =
    name.trim() !== user.name ||
    emailChanged ||
    username.trim().toLowerCase() !== (user.username ?? "");
  return (
    <Modal
      title="Edit profile"
      subtitle="Update your name, email, and username."
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy || !changed) return;
          setBusy(true);
          setError("");
          try {
            const response = await fetch("/api/auth/profile", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                ownerId: user.id,
                name,
                email,
                username: username.trim() || null,
                ...(emailChanged ? { current } : {}),
              }),
            });
            const body = await response.json();
            if (!response.ok)
              throw new Error(body.error ?? "Unable to save your profile.");
            onSave(body.user);
            onClose();
          } catch (error) {
            setError(
              error instanceof Error
                ? error.message
                : "Connect to your server to update your profile.",
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <fieldset disabled={busy} className="account-profile-fields">
          <label>
            Name
            <input
              name="name"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              required
            />
          </label>
          <label>
            Email address
            <input
              name="email"
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              maxLength={254}
              required
            />
          </label>
          <label>
            Username
            <input
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              minLength={3}
              maxLength={30}
              pattern="[a-zA-Z0-9_]+"
              placeholder="Choose a username"
              aria-describedby="account-username-help"
            />
          </label>
          <small id="account-username-help">
            3–30 letters, numbers, or underscores.
          </small>
          {emailChanged && (
            <>
              <p className="account-email-note">
                You’ll sign in with this email next time. Your workouts stay
                with this account. Saving signs out your other devices.
              </p>
              <label>
                Current password
                <input
                  name="current"
                  type="password"
                  autoComplete="current-password"
                  value={current}
                  onChange={(e) => setCurrent(e.target.value)}
                  maxLength={256}
                  required
                />
              </label>
            </>
          )}
        </fieldset>
        {error && (
          <div className="form-error" role="alert">
            {error}
          </div>
        )}
        <div className="modal-actions">
          <button
            type="button"
            className="btn secondary"
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </button>
          <button className="btn primary" disabled={busy || !changed}>
            <Check size={16} />
            {busy ? "Saving…" : "Save profile"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
