import { useEffect, useState } from "react";
import { BellRing, Save, Send, ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";

import { getProfile, updateProfile, type Profile } from "@/api/dashboardApi";
import { broadcastNotification } from "@/api/notificationsApi";
import { useAuth } from "@/contexts/AuthContext";

import {
  fieldClass,
  getErrorMessage,
  LoadingState,
  Notice,
  PageHeader,
  Panel,
  textAreaClass,
} from "./PagePrimitives";

export default function SettingsPage() {
  const { user, updateUser } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [username, setUsername] = useState(user?.username ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [notificationTitle, setNotificationTitle] = useState("");
  const [notificationDescription, setNotificationDescription] = useState("");
  const [sendingNotification, setSendingNotification] = useState(false);
  const [notificationError, setNotificationError] = useState<string | null>(null);
  const [notificationMessage, setNotificationMessage] = useState<string | null>(null);

  useEffect(() => {
    getProfile()
      .then((nextProfile) => {
        setProfile(nextProfile);
        setUsername(nextProfile.username);
        setEmail(nextProfile.email);
      })
      .catch((loadError) =>
        setError(getErrorMessage(loadError, "Failed to load account settings"))
      )
      .finally(() => setLoading(false));
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const response = await updateProfile({
        username: username.trim(),
        email: email.trim(),
      });
      updateUser(response.user);
      setMessage(response.message);
    } catch (saveError) {
      setError(getErrorMessage(saveError, "Failed to update profile"));
    } finally {
      setSaving(false);
    }
  }

  async function sendNotification(event: React.FormEvent) {
    event.preventDefault();
    const title = notificationTitle.trim();
    const description = notificationDescription.trim();

    if (!title || !description) {
      setNotificationError("Enter both a title and description.");
      return;
    }

    setSendingNotification(true);
    setNotificationError(null);
    setNotificationMessage(null);

    try {
      const response = await broadcastNotification({ title, description });
      setNotificationMessage(
        `${response.message}. ${response.result.failed} failed.`
      );
      setNotificationTitle("");
      setNotificationDescription("");
    } catch (sendError) {
      setNotificationError(
        getErrorMessage(sendError, "Failed to send notification")
      );
    } finally {
      setSendingNotification(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Settings"
        description="Manage your Aura account and review plan details."
      />

      {loading ? (
        <Panel><LoadingState label="Loading settings" /></Panel>
      ) : (
        <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
          <div className="space-y-4">
            {user?.role === "admin" && (
              <Panel>
                <div className="flex items-center gap-2">
                  <BellRing className="text-cyan-300" size={19} />
                  <h2 className="font-semibold text-white">Broadcast notification</h2>
                </div>
                <p className="mt-1 text-sm text-slate-400">
                  Send a normal push notification to every registered AURA device.
                </p>
                <form onSubmit={sendNotification} className="mt-4 space-y-4">
                  {notificationError && <Notice>{notificationError}</Notice>}
                  {notificationMessage && (
                    <Notice tone="success">{notificationMessage}</Notice>
                  )}
                  <label className="block">
                    <span className="mb-1.5 block text-xs text-slate-400">
                      Title
                    </span>
                    <input
                      value={notificationTitle}
                      onChange={(event) => setNotificationTitle(event.target.value)}
                      maxLength={100}
                      placeholder="AURA update"
                      className={fieldClass}
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1.5 block text-xs text-slate-400">
                      Description
                    </span>
                    <textarea
                      value={notificationDescription}
                      onChange={(event) =>
                        setNotificationDescription(event.target.value)
                      }
                      maxLength={240}
                      placeholder="Write the message users should receive."
                      className={textAreaClass}
                    />
                    <span className="mt-1 block text-right text-xs text-slate-500">
                      {notificationDescription.length}/240
                    </span>
                  </label>
                  <button
                    type="submit"
                    disabled={sendingNotification}
                    className="inline-flex h-11 items-center gap-2 rounded-xl bg-cyan-400 px-5 text-sm font-semibold text-slate-950 hover:bg-cyan-300 disabled:opacity-50"
                  >
                    <Send size={16} />
                    {sendingNotification ? "Sending..." : "Send to all users"}
                  </button>
                </form>
              </Panel>
            )}

            {error && <Notice>{error}</Notice>}
            {message && <Notice tone="success">{message}</Notice>}
            <Panel>
              <h2 className="font-semibold text-white">Profile</h2>
              <form onSubmit={submit} className="mt-4 space-y-4">
                <label className="block">
                  <span className="mb-1.5 block text-xs text-slate-400">Username</span>
                  <input
                    value={username}
                    onChange={(event) => setUsername(event.target.value)}
                    minLength={3}
                    maxLength={50}
                    className={fieldClass}
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs text-slate-400">Email</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className={fieldClass}
                  />
                </label>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-cyan-400 px-5 text-sm font-semibold text-slate-950 hover:bg-cyan-300 disabled:opacity-50"
                >
                  <Save size={16} />
                  Save changes
                </button>
              </form>
            </Panel>
          </div>

          <div className="space-y-4">
            <Panel>
              <div className="flex items-center gap-2">
                <ShieldCheck className="text-cyan-300" size={19} />
                <h2 className="font-semibold text-white">Account plan</h2>
              </div>
              <p className="mt-4 text-2xl font-bold capitalize text-white">{profile?.role}</p>
              <p className="mt-1 text-sm text-slate-400">
                Level {profile?.level ?? 1} • {profile?.xp ?? 0} XP
              </p>
              {profile?.role !== "admin" && (
                <Link
                  to="/membership"
                  className="mt-4 inline-flex h-10 items-center rounded-xl border border-cyan-300/20 bg-cyan-400/10 px-4 text-sm font-semibold text-cyan-100 hover:bg-cyan-400/20"
                >
                  {profile?.role === "premium" ? "View membership" : "Explore Premium"}
                </Link>
              )}
            </Panel>

            <Panel>
              <h2 className="font-semibold text-white">Activity</h2>
              <dl className="mt-4 space-y-3 text-sm">
                <div className="flex justify-between"><dt className="text-slate-400">Tasks today</dt><dd className="text-white">{profile?.tasksDoneToday ?? 0}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-400">Current streak</dt><dd className="text-white">{profile?.currentStreak ?? 0} days</dd></div>
                <div className="flex justify-between"><dt className="text-slate-400">Best streak</dt><dd className="text-white">{profile?.longestStreak ?? 0} days</dd></div>
              </dl>
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}
