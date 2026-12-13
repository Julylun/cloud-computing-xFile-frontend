"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode, type FormEvent } from "react";
import { useApp, type DemoFile } from "@/components/app-provider";
import { Button, Field, Panel, WorkspaceShell } from "@/components/ui";
import {
  apiRequest,
  type BackendNotification,
  type LinkAnalytics,
  type NotificationListResponse,
  type UserProfile,
} from "@/lib/api";
import { buildShareUrl, ensureEncodedUrl } from "@/lib/share-url";
import "@/styles/workspace.css";

function Asset({ screen, name, alt = "", className = "" }: { screen: string; name: string; alt?: string; className?: string }) {
  const chart = name === "imgTrafficChartEditableVectors";
  const tone = name === "imgIconPlus1" || name === "imgIconLink" || screen === "14-110" ? "ink" : name === "imgIconClock" ? "amber" : name === "imgIconBell2" ? "red" : name === "imgIconTeam1" ? "cyan" : name === "imgIconCheck" ? "green" : name === "imgIconEye" || name === "imgIconSearch" ? "muted" : "primary";
  // Keep the original export and its geometry in both themes; CSS adjusts color.
  return <img className={`ws-asset ${chart ? "ws-asset-chart" : `theme-icon theme-icon-${tone}`} ${className}`} src={`/assets/workspace/${screen}/${name}.svg`} alt={alt} />;
}

function Heading({ title, description, screen, action = true }: { title: string; description: string; screen: string; action?: boolean }) {
  return <div className="ws-heading"><div><h1>{title}</h1><p>{description}</p></div>{action && <Button href="/create" className="ws-create"><Asset screen={screen} name="imgIconPlus1" />Create link</Button>}</div>;
}

function Stats({ items }: { items: { label: string; value: string | number; note: string }[] }) {
  return <div className="ws-stats">{items.map(item => <Panel className="ws-stat" key={item.label}><p>{item.label}</p><strong>{item.value}</strong><small>{item.note}</small></Panel>)}</div>;
}

function fileStatus(file: DemoFile, now: number): "active" | "near-expiry" | "expired" | "disabled" {
  if (file.status === "disabled") return "disabled";
  const expiresAt = new Date(file.expiresAt).getTime();
  if (file.status === "expired" || expiresAt <= now) return "expired";
  if (expiresAt - now <= 24 * 60 * 60 * 1000) return "near-expiry";
  return "active";
}

function Status({ file, now }: { file: DemoFile; now: number }) {
  const status = fileStatus(file, now);
  const labels = { active: "Active", "near-expiry": "Expiring soon", expired: "Expired", disabled: "Paused" };
  return <span className={`ws-badge ${status === "disabled" ? "ws-neutral" : status === "active" ? "ws-green" : "ws-amber"}`}>{labels[status]}</span>;
}

function Modal({ title, children, onClose, eyebrow }: { title: string; children: ReactNode; onClose: () => void; eyebrow?: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => { const dialog = dialogRef.current; dialog?.showModal(); return () => dialog?.close(); }, []);
  return <dialog ref={dialogRef} className="ws-dialog" onCancel={onClose} onClick={event => { if (event.target === event.currentTarget) onClose(); }}><Panel className="ws-modal"><button type="button" className="ws-close" aria-label="Close" onClick={onClose}>×</button>{eyebrow && <span className="ws-badge ws-cyan">{eyebrow}</span>}<h2>{title}</h2>{children}</Panel></dialog>;
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(date);
}

export function DashboardScreen() {
  const { files, user, deleteFile, toast } = useApp();
  const [now, setNow] = useState(() => new Date().getTime());
  useEffect(() => { const timer = setInterval(() => setNow(new Date().getTime()), 60_000); return () => clearInterval(timer); }, []);
  const [search, setSearch] = useState("");
  const [showFilter, setShowFilter] = useState(false);
  const [status, setStatus] = useState("all");
  const [access, setAccess] = useState("all");
  const [sort, setSort] = useState("original");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState("");
  const [modal, setModal] = useState<"delete" | "extend" | null>(null);
  const [actionError, setActionError] = useState("");
  const filtered = files.filter(file => {
    const actualStatus = fileStatus(file, now);
    const matchesStatus = status === "all" || actualStatus === status || status === "active" && actualStatus === "near-expiry";
    return `${file.name} ${file.url}`.toLowerCase().includes(search.toLowerCase()) && matchesStatus && (access === "all" || file.access === access);
  });
  if (sort === "name") filtered.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "views") filtered.sort((a, b) => b.views - a.views);
  const pageCount = Math.max(1, Math.ceil(filtered.length / 3));
  const currentPage = Math.min(page, pageCount);
  const visible = filtered.slice((currentPage - 1) * 3, currentPage * 3);
  const selected = files.find(file => file.id === selectedId) ?? visible[0];
  const accessLabels = { public: "Public", password: "Password", email: "By email", private: "Private" };
  const activeLinks = files.filter(file => fileStatus(file, now) === "active").length;
  const expiringLinks = files.filter(file => fileStatus(file, now) === "near-expiry").length;
  return <WorkspaceShell active="dashboard"><div className="ws-screen">
    <Heading screen="5-10" title="All your files. One workspace." description={`Welcome, ${user?.name || "Alex Morgan"}. Here's your sharing activity today.`} />
    <Stats items={[{ label: "ACTIVE LINKS", value: activeLinks, note: "Based on server data" }, { label: "VISITS", value: files.reduce((sum, file) => sum + file.views, 0).toLocaleString("en-US"), note: "Total recorded visits" }, { label: "DOWNLOADS", value: files.reduce((sum, file) => sum + file.downloads, 0).toLocaleString("en-US"), note: "Total recorded downloads" }, { label: "EXPIRING SOON", value: expiringLinks, note: "Within the next 24 hours" }]} />
    <div className="ws-expiration"><Asset screen="5-10" name="imgIconClock" /><span>{expiringLinks} links will expire in the next 24 hours.</span><Link href="/notifications">View notifications →</Link></div>
    <Panel className="ws-files-panel">
      <div className="ws-toolbar"><h2>Files &amp; links</h2><label className="ws-search"><Asset screen="5-10" name="imgIconSearch" /><input aria-label="Search files" placeholder="Search by file name or link..." value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} /></label><Button variant="secondary" className="ws-filter-button" aria-expanded={showFilter} onClick={() => setShowFilter(!showFilter)}>Filter</Button></div>
      {showFilter && <div className="ws-filters"><label>Status<select value={status} onChange={event => { setStatus(event.target.value); setPage(1); }}><option value="all">All statuses</option><option value="active">Active</option><option value="near-expiry">Expiring soon</option><option value="expired">Expired</option><option value="disabled">Paused</option></select></label><label>Access<select value={access} onChange={event => { setAccess(event.target.value); setPage(1); }}><option value="all">All access types</option>{Object.entries(accessLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label><label>Sort by<select value={sort} onChange={event => setSort(event.target.value)}><option value="original">Newest</option><option value="name">File name A–Z</option><option value="views">Most views</option></select></label><Button variant="ghost" onClick={() => { setSearch(""); setStatus("all"); setAccess("all"); setSort("original"); }}>Reset</Button></div>}
      <div className="ws-table-scroll"><table className="ws-files-table"><thead><tr><th>FILE NAME / LINK</th><th>ACCESS</th><th>VIEWS / DOWNLOADS</th><th>EXPIRES</th><th>STATUS</th></tr></thead><tbody>{visible.map(file => {
        const encodedShareUrl = buildShareUrl(file.id, file.sharePath || file.url);
        return <tr key={file.id} onClick={() => setSelectedId(file.id)} className={selectedId === file.id ? "ws-row-selected" : ""}><td><div className="ws-file-name"><Asset screen="5-10" name="imgIconFile1" /><div><Link href={`/analytics?file=${encodeURIComponent(file.id)}`}>{file.name}</Link><small>{encodedShareUrl.replace(/^https?:\/\//, "")}</small></div></div></td><td>{accessLabels[file.access]}</td><td className="ws-views">{file.views} / {file.downloads}</td><td>{formatDate(file.expiresAt)}</td><td><Status file={file} now={now} /></td></tr>;
      })}</tbody></table></div>
      {visible.length === 0 && <div className="ws-empty"><Asset screen="5-17" name="imgIconFile" /><h3>{search || status !== "all" || access !== "all" ? "No matching files found" : "No files yet"}</h3><p>{search || status !== "all" || access !== "all" ? "Try a different search or filter." : "Create your first share link to get started."}</p><Button href="/create">Create link</Button></div>}
      <div className="ws-pagination"><small>Showing {visible.length} of {filtered.length} links</small><div><button aria-label="Previous page" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>←</button>{Array.from({ length: pageCount }, (_, i) => <button key={i} className={currentPage === i + 1 ? "ws-page-active" : ""} onClick={() => setPage(i + 1)}>{i + 1}</button>)}<button aria-label="Next page" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>→</button></div></div>
    </Panel>
    {selected && <Panel className="ws-actions-panel"><p><strong>{selected.name}</strong><span>· Visits: {selected.views}</span></p><div className="ws-file-actions"><Button href={`/share?file=${encodeURIComponent(selected.id)}`}><Asset screen="5-10" name="imgIconLink" />Share</Button><Button variant="secondary" onClick={() => toast("The backend does not support editing or extending existing links. Create a new link with your preferred settings.")}>Edit access / extend</Button><Button variant="danger" onClick={() => { setActionError(""); setModal("delete"); }}>Delete link</Button></div></Panel>}
    {modal === "delete" && selected && <Modal title="Delete this share link?" onClose={() => setModal(null)}><p>Recipients will no longer be able to access this link after it is deleted.</p>{actionError && <p className="ws-error-text" role="alert">{actionError}</p>}<div className="ws-modal-actions"><Button variant="secondary" onClick={() => setModal(null)}>Keep link</Button><Button variant="danger" onClick={async () => { try { await apiRequest(`/links/${Number(selected.id)}`, { method: "DELETE" }); deleteFile(selected.id); setSelectedId(""); setModal(null); toast("Share link deleted."); } catch (error) { setActionError(error instanceof Error ? error.message : "Unable to delete the link."); } }}>Delete link</Button></div></Modal>}
    {modal === "extend" && selected && <Modal title="Extend share link" onClose={() => setModal(null)}><p>The backend does not support extending links yet. Create a new link to choose a different expiration.</p><div className="ws-modal-actions"><Button variant="secondary" onClick={() => setModal(null)}>Close</Button><Button href="/create">Create link</Button></div></Modal>}
  </div></WorkspaceShell>;
}

export function AnalyticsScreen() {
  const { files, user } = useApp();
  const params = useSearchParams();
  const router = useRouter();
  const analyticsFiles = [...new Map(files.map(item => [item.sourceFileId, item])).values()];
  const selectedFile = analyticsFiles.find(item => item.id === params.get("file")) ?? analyticsFiles[0];
  const [days, setDays] = useState(7);
  const [analytics, setAnalytics] = useState<LinkAnalytics | null>(null);
  const [loadedKey, setLoadedKey] = useState("");
  const [requestError, setRequestError] = useState<{ key: string; message: string } | null>(null);
  const requestKey = selectedFile ? `${selectedFile.id}:${days}` : "";

  useEffect(() => {
    if (!selectedFile) return;
    let active = true;
    apiRequest<LinkAnalytics>(`/links/${Number(selectedFile.id)}/analytics?days=${days}`)
      .then(result => {
        if (!active) return;
        setAnalytics(result);
        setLoadedKey(requestKey);
        setRequestError(null);
      })
      .catch(error => {
        if (!active) return;
        setRequestError({
          key: requestKey,
          message: error instanceof Error ? error.message : "Unable to load analytics.",
        });
      });
    return () => { active = false; };
  }, [selectedFile, days, requestKey]);

  const current = loadedKey === requestKey ? analytics : null;
  const error = requestError?.key === requestKey ? requestError.message : "";
  const loading = !!selectedFile && !current && !error;
  const formatDateTime = (value: string | null) => value
    ? new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value))
    : "No activity yet";
  const maxDaily = Math.max(1, ...(current?.daily.map(item => Math.max(item.view_count, item.download_count)) || []));

  return <WorkspaceShell active="analytics"><div className="ws-screen">
    <Heading screen="5-13" title="Link analytics" description={selectedFile?.name || "Select a link to view analytics"} />
    {user && analyticsFiles.length > 0 && <div className="ws-analytics-controls">
    <label>File<select aria-label="Select a file for analytics" value={selectedFile?.id || ""} onChange={event => router.push(`/analytics?file=${encodeURIComponent(event.target.value)}`)}>{analyticsFiles.map(item => <option key={item.sourceFileId} value={item.id}>{item.name}</option>)}</select></label>
      <label>Time period<select value={days} onChange={event => setDays(Number(event.target.value))}><option value={7}>7 days</option><option value={30}>30 days</option><option value={90}>90 days</option></select></label>
    </div>}
    {!user && <Panel className="ws-empty"><h2>Sign in to view analytics</h2><p>Analytics are only available to the link owner.</p><Button href="/login">Sign in</Button></Panel>}
    {user && analyticsFiles.length === 0 && <Panel className="ws-empty"><h2>No links yet</h2><p>Create a link to start tracking views and downloads.</p><Button href="/create">Create link</Button></Panel>}
    {selectedFile && <Stats items={[
      { label: "VIEWS", value: current?.totals.view_count ?? (loading ? "…" : "—"), note: `Last ${days} days` },
      { label: "DOWNLOADS", value: current?.totals.download_count ?? (loading ? "…" : "—"), note: `Last ${days} days` },
      { label: "UNIQUE VISITORS", value: current?.totals.unique_visitors ?? (loading ? "…" : "—"), note: "Based on anonymous browser IDs" },
      { label: "LAST ACCESS", value: current ? formatDateTime(current.all_time.last_accessed_at) : loading ? "…" : "—", note: "Most recent view or download" },
    ]} />}
    {error && <Panel className="ws-analytics-error" role="alert"><p>{error}</p></Panel>}
    {current && <p className="ws-analytics-all-time">All time: {current.all_time.view_count} views · {current.all_time.download_count} downloads · {current.all_time.unique_visitors} unique visitors</p>}
    {selectedFile && <Panel className="ws-chart-panel"><div className="ws-panel-heading"><h2>Daily activity</h2><div className="ws-chart-legend"><span className="ws-badge ws-primary">● Views</span><span className="ws-badge ws-cyan">● Downloads</span></div></div>
      {current ? <div className="ws-analytics-chart" role="img" aria-label={`Views and downloads over ${days} days`}>
        {current.daily.map(item => <div className="ws-analytics-day" key={item.date} title={`${item.date}: ${item.view_count} views, ${item.download_count} downloads`}>
          <div className="ws-analytics-bars"><span className="ws-analytics-view-bar" style={{ height: `${item.view_count / maxDaily * 100}%` }} /><span className="ws-analytics-download-bar" style={{ height: `${item.download_count / maxDaily * 100}%` }} /></div>
          <small>{new Intl.DateTimeFormat("en-US", { day: "2-digit", month: "2-digit", timeZone: "UTC" }).format(new Date(`${item.date}T00:00:00Z`))}</small>
          <span className="ws-sr-only">{item.view_count} views, {item.download_count} downloads</span>
        </div>)}
      </div> : loading ? <p className="ws-analytics-placeholder">Loading analytics…</p> : error ? <p className="ws-analytics-placeholder">No data to display.</p> : null}
    </Panel>}
    <div className="ws-two-columns">
      {selectedFile && <Panel className="ws-recent"><h2>Recent activity</h2>
        {!current && loading && <p>Loading activity…</p>}
        {current?.recent_activity.map((activity, index) => <p className="ws-activity-row" key={`${activity.occurred_at}-${activity.event_type}-${index}`}><span>{activity.event_type === "view" ? "Link view" : "File download"}</span><time dateTime={activity.occurred_at}>{formatDateTime(activity.occurred_at)}</time></p>)}
        {current?.recent_activity.length === 0 && <p>No activity during this period.</p>}
      </Panel>}
      {selectedFile && <Panel className="ws-link-controls"><h2>Current link</h2><p>{buildShareUrl(selectedFile.id, current?.file.share_path || selectedFile.sharePath || selectedFile.url)}</p><Button href={`/share?file=${encodeURIComponent(selectedFile.id)}`}><Asset screen="5-13" name="imgIconLink" />Open sharing page</Button></Panel>}
    </div>
  </div></WorkspaceShell>;
}

function PasswordField({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (value: string) => void; placeholder?: string }) {
  const [visible, setVisible] = useState(false);
  return <label className="ws-password-field">{label}<span><input required type={visible ? "text" : "password"} autoComplete={label === "Current password" ? "current-password" : "new-password"} value={value} placeholder={placeholder} onChange={event => onChange(event.target.value)} /><button type="button" aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`} aria-pressed={visible} onClick={() => setVisible(!visible)}><Asset screen="5-15" name="imgIconEye" /></button></span></label>;
}

export function SettingsScreen() {
  const { user, updateUser, signOut, theme, setTheme, toast } = useApp();
  const router = useRouter();
  const [editedName, setEditedName] = useState<string | null>(null);
  const name = editedName ?? user?.name ?? "Alex Morgan";
  const [currentPassword, setCurrentPassword] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [profileError, setProfileError] = useState("");
  const [logout, setLogout] = useState(false);
  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    setProfileError("");
    try {
      const profile = await apiRequest<UserProfile>("/users/me", {
        method: "PATCH",
        body: JSON.stringify({ display_name: name.trim() }),
      });
      updateUser(profile);
      setEditedName(null);
      toast("Display name updated.");
    } catch (requestError) {
      setProfileError(requestError instanceof Error ? requestError.message : "Unable to update your name.");
    }
  }
  async function updatePassword(event: FormEvent) {
    event.preventDefault();
    if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) { setError("Use at least 8 characters, including a letter and a number."); return; }
    if (password !== confirm) { setError("The passwords do not match."); return; }
    setError("");
    try {
      await apiRequest("/users/me/password", {
        method: "PATCH",
        body: JSON.stringify({ current_password: currentPassword, new_password: password, confirm_password: confirm }),
      });
      setPassword("");
      setConfirm("");
      setCurrentPassword("");
      toast("Password changed. Please sign in again.");
      signOut();
      router.push("/login");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to change your password.");
    }
  }
  return <WorkspaceShell active="settings"><div className="ws-screen"><Heading screen="5-15" title="Account settings" description="Update your personal information and security preferences." /><div className="ws-two-columns"><div className="ws-settings-main"><Panel className="ws-profile"><h2>Personal information</h2><div className="ws-identity"><span className="ws-badge ws-cyan ws-initials">{(user?.name || "Account").split(" ").map(part => part[0]).slice(0, 2).join("").toUpperCase()}</span><div><strong>{user?.name || "Account"}</strong><small>{user?.email || "Not signed in"}</small></div></div><form className="ws-stack" onSubmit={saveProfile}><Field label="Display name" value={name} required onChange={event => setEditedName(event.target.value)} />{profileError && <small className="ws-error-text" role="alert">{profileError}</small>}<Button type="submit" className="ws-save-profile" disabled={!name.trim()}>Save changes</Button></form></Panel><Panel className="ws-security"><h2>Security</h2><form className="ws-stack" onSubmit={updatePassword}><PasswordField label="Current password" value={currentPassword} onChange={setCurrentPassword} /><div className="ws-password-columns"><PasswordField label="New password" placeholder="Enter a new password" value={password} onChange={setPassword} /><PasswordField label="Confirm password" placeholder="Re-enter your password" value={confirm} onChange={setConfirm} /></div><small className={error ? "ws-error-text" : "ws-subtle"} role={error ? "alert" : undefined}>{error || "Use at least 8 characters, including a letter and a number."}</small><Button variant="secondary" type="submit" className="ws-change-password">Change password</Button></form></Panel><Panel className="ws-theme"><h2>Appearance</h2><p>Choose the theme that works best for your workspace.</p><div className="ws-theme-options"><Button variant={theme === "dark" ? "primary" : "secondary"} onClick={() => setTheme("dark")}>Dark</Button><Button variant={theme === "light" ? "primary" : "secondary"} onClick={() => setTheme("light")}>Light</Button></div></Panel></div><Panel className="ws-plan"><span className="ws-badge ws-cyan">PERSONAL ACCOUNT</span><h2>Your workspace</h2><strong className="ws-storage-value">Up to 100 MB / file</strong><p>{user ? user.email : "Not signed in"}</p><hr /><ul>{["Manage access permissions", "Track views and downloads"].map(text => <li key={text}><Asset screen="5-15" name="imgIconCheck" />{text}</li>)}</ul><hr /><Button variant="danger" onClick={() => setLogout(true)}>Sign out</Button><small>Sign out of this session.</small></Panel></div>{logout && <Modal title="Sign out of xFile?" onClose={() => setLogout(false)}><p>You can sign in again to continue managing your files.</p><div className="ws-modal-actions"><Button variant="secondary" onClick={() => setLogout(false)}>Cancel</Button><Button variant="danger" onClick={() => { signOut(); router.push("/login"); }}>Sign out</Button></div></Modal>}</div></WorkspaceShell>;
}

function formatNotificationTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const diffMs = Date.now() - date.getTime();
  const diffMinutes = Math.floor(diffMs / 60_000);
  if (diffMinutes < 1) return "Just now";
  if (diffMinutes < 60) return `${diffMinutes} minute${diffMinutes === 1 ? "" : "s"} ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours} hour${diffHours === 1 ? "" : "s"} ago`;
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
}

function notificationIconName(type: BackendNotification["type"]) {
  switch (type) {
    case "team_invite":
    case "team_joined":
      return "imgIconTeam1";
    case "file_shared":
    case "team_file_shared":
      return "imgIconFile";
    case "link_expiring":
      return "imgIconClock";
    case "welcome":
    default:
      return "imgIconBell1";
  }
}

export function NotificationsScreen() {
  const { user, accessToken, toast, setUnreadNotificationCount } = useApp();
  const router = useRouter();
  const [notifications, setNotifications] = useState<BackendNotification[]>([]);
  const [loadedUserId, setLoadedUserId] = useState<number | null>(null);
  const [tab, setTab] = useState<"all" | "unread">("all");
  const [error, setError] = useState("");
  const [pendingId, setPendingId] = useState<string>("");

  useEffect(() => {
    if (!user || !accessToken) return;
    let active = true;
    apiRequest<NotificationListResponse>("/notifications")
      .then(result => {
        if (!active) return;
        setNotifications(result.notifications);
        setUnreadNotificationCount(result.unread_count);
        setLoadedUserId(user.id);
        setError("");
      })
      .catch(requestError => {
        if (!active) return;
        setError(requestError instanceof Error ? requestError.message : "Unable to load notifications.");
        setLoadedUserId(user.id);
      });
    return () => { active = false; };
  }, [accessToken, setUnreadNotificationCount, user]);

  const currentItems = loadedUserId === user?.id ? notifications : [];
  const loading = !!user && !!accessToken && loadedUserId !== user.id;
  const unread = currentItems.filter(item => !item.is_read).length;
  const visible = currentItems.filter(item => tab === "all" || !item.is_read);

  async function markOneRead(item: BackendNotification) {
    if (item.is_read) return;
    try {
      const result = await apiRequest<{ notification: BackendNotification; unread_count: number }>(
        `/notifications/${item.id}/read`,
        { method: "PATCH" },
      );
      setNotifications(current => current.map(entry => entry.id === item.id ? result.notification : entry));
      setUnreadNotificationCount(result.unread_count);
    } catch {
      // Keep UI responsive even if mark-read fails transiently.
    }
  }

  async function markAllRead() {
    if (unread === 0) return;
    setPendingId("read-all");
    setError("");
    try {
      await apiRequest<{ updated_count: number; unread_count: number }>("/notifications/read-all", {
        method: "PATCH",
      });
      setNotifications(current => current.map(item => ({ ...item, is_read: true, read_at: item.read_at ?? new Date().toISOString() })));
      setUnreadNotificationCount(0);
      toast("All notifications marked as read.");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to mark notifications as read.");
    } finally {
      setPendingId("");
    }
  }

  async function respondTeamInvite(item: BackendNotification, decision: "accept" | "decline") {
    setPendingId(`${decision}-${item.id}`);
    setError("");
    try {
      const result = await apiRequest<{
        message: string;
        notification: BackendNotification;
        unread_count: number;
      }>(`/notifications/${item.id}/${decision}`, { method: "POST" });
      setNotifications(current => current.map(entry => entry.id === item.id ? result.notification : entry));
      setUnreadNotificationCount(result.unread_count);
      toast(
        decision === "accept"
          ? `You joined ${item.invitation?.team_name || "the team"}!`
          : "Team invitation declined.",
      );
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to process the team invitation.");
    } finally {
      setPendingId("");
    }
  }

  async function openNotificationAction(item: BackendNotification) {
    await markOneRead(item);
    if (!item.action_url) return;
    if (/^https?:\/\//i.test(item.action_url)) {
      window.open(ensureEncodedUrl(item.action_url), "_blank", "noopener,noreferrer");
      return;
    }
    router.push(item.action_url);
  }

  return <WorkspaceShell active="notifications"><div className="ws-screen">
    <Heading screen="5-16" title="Notifications" description="Invitations, shared files, and expiring link alerts." />
    {!user || !accessToken ? (
      <Panel className="ws-empty"><h2>Sign in to view notifications</h2><p>Notifications are available when signed in to your account.</p><Button href="/login">Sign in</Button></Panel>
    ) : <>
      <div className="ws-notification-tabs">
        <Button variant={tab === "all" ? "primary" : "secondary"} onClick={() => setTab("all")}>All</Button>
        <Button variant={tab === "unread" ? "primary" : "secondary"} onClick={() => setTab("unread")}>Unread · {unread}</Button>
        <Button variant="ghost" className="ws-mark-read" disabled={unread === 0 || pendingId === "read-all"} onClick={() => { void markAllRead(); }}>Mark all as read</Button>
      </div>
      {error && <Panel className="ws-analytics-error" role="alert"><p>{error}</p></Panel>}
      <Panel className="ws-notifications">
        {loading && <div className="ws-empty"><p>Loading notifications…</p></div>}
        {!loading && visible.map(item => {
          const inviteStatus = item.invitation?.status;
          const isPendingInvite = item.type === "team_invite" && inviteStatus === "pending";
          return (
            <article className={`ws-notification ${item.is_read ? "ws-read" : "ws-unread"}`} key={item.id}>
              <span className="ws-notification-icon"><Asset screen="5-16" name={notificationIconName(item.type)} /></span>
              <div>
                <h2>{item.title}</h2>
                <p>{item.message}</p>
                <small>{formatNotificationTime(item.created_at)}{!item.is_read ? " · Unread" : ""}</small>
              </div>
              <div className="ws-notification-actions">
                {isPendingInvite ? (
                  <>
                    <Button
                      disabled={pendingId === `accept-${item.id}` || pendingId === `decline-${item.id}`}
                      onClick={() => { void respondTeamInvite(item, "accept"); }}
                    >
                      {pendingId === `accept-${item.id}` ? "Accepting…" : "Accept"}
                    </Button>
                    <Button
                      variant="secondary"
                      disabled={pendingId === `accept-${item.id}` || pendingId === `decline-${item.id}`}
                      onClick={() => { void respondTeamInvite(item, "decline"); }}
                    >
                      {pendingId === `decline-${item.id}` ? "Declining…" : "Decline"}
                    </Button>
                  </>
                ) : item.type === "team_invite" ? (
                  <>
                    <span className={`ws-badge ${inviteStatus === "accepted" ? "ws-green" : "ws-neutral"}`}>
                      {inviteStatus === "accepted" ? "Accepted" : "Declined"}
                    </span>
                    {inviteStatus === "accepted" && <Button variant="secondary" href="/teams">Open teams</Button>}
                  </>
                ) : (
                  <>
                    {item.action_url && (
                      <Button variant="secondary" onClick={() => { void openNotificationAction(item); }}>
                        {item.type === "welcome"
                          ? "Create link"
                          : item.type === "team_joined"
                            ? "Open teams"
                            : item.type === "link_expiring"
                              ? "View link"
                              : "Open link"}
                      </Button>
                    )}
                    {!item.is_read && (
                      <Button variant="ghost" onClick={() => { void markOneRead(item); }}>
                        Mark read
                      </Button>
                    )}
                  </>
                )}
              </div>
            </article>
          );
        })}
        {!loading && visible.length === 0 && (
          <div className="ws-empty">
            <h2>You&apos;re all caught up</h2>
            <p>{tab === "unread" ? "You have no unread notifications." : "New updates will appear here."}</p>
            {tab === "unread" && <Button variant="secondary" onClick={() => setTab("all")}>View all notifications</Button>}
          </div>
        )}
      </Panel>
    </>}
  </div></WorkspaceShell>;
}

export function UIStatesScreen() {
  const { toast } = useApp();
  const [cancelled, setCancelled] = useState(false);
  const [errorEmail, setErrorEmail] = useState("minhlam@");
  const [deleted, setDeleted] = useState(false);
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(errorEmail);
  return <main className="ws-ui-states"><Heading screen="5-17" title="Clarity in every interaction" description="Forms, upload progress, and system feedback." action={false} /><p className="ws-ui-eyebrow">xFile PRISM / UI STATES</p><div className="ws-field-states"><Panel><h2>Default</h2><Field label="Recipient email" placeholder="Enter recipient email" /></Panel><Panel><h2>Focused</h2><Field label="Recipient email" defaultValue="alex@example.com" className="ws-force-focus" /></Panel><Panel><h2>Error</h2><Field label="Recipient email" value={errorEmail} aria-invalid={!valid} className={valid ? "" : "ws-force-error"} onChange={event => setErrorEmail(event.target.value)} />{!valid && <small className="ws-error-text">Please check the information and try again.</small>}</Panel><Panel><h2>Disabled</h2><Field label="Recipient email" disabled placeholder="Select Email access first" /></Panel></div><div className="ws-upload-states"><Panel><Asset screen="5-17" name="imgIconUpload" /><h2>{cancelled ? "Upload cancelled" : "Uploading · 64%"}</h2><p>Sprint assets.zip · {cancelled ? "0" : "64"} / 100 MB</p><div className="ws-progress ws-upload-progress"><span style={{ width: cancelled ? "0%" : "64%" }} /></div><Button variant="secondary" onClick={() => { setCancelled(!cancelled); toast(cancelled ? "Sample upload resumed." : "Upload cancelled."); }}>{cancelled ? "Upload again" : "Cancel upload"}</Button></Panel><Panel><h2 className="ws-error-text">File exceeds the limit</h2><p>The 120 MB file exceeds the 100 MB per-file account limit. Choose a smaller file to continue.</p><Button variant="secondary" href="/create">Choose another file</Button></Panel><Panel><Asset screen="5-17" name="imgIconFile" /><h2>No files yet</h2><p>Create your first share link to get started.</p><Button href="/create">Create link</Button></Panel></div><div className="ws-confirmation-states"><Panel><h2>{deleted ? "Share link deleted" : "Delete this share link?"}</h2><p>Recipients will no longer be able to access this link after it is deleted.</p><div className="ws-modal-actions"><Button variant="secondary" onClick={() => { setDeleted(false); toast("Sample link kept."); }}>Keep link</Button><Button variant="danger" disabled={deleted} onClick={() => { setDeleted(true); toast("Sample link deleted."); }}>Delete link</Button></div></Panel><Panel><h2>Link report</h2><p>Sprint assets.zip · Reason: Inappropriate content</p><div className="ws-modal-actions"><Button variant="secondary" href="/analytics">View file</Button><Button variant="danger" onClick={() => toast("Sample link disabled.")}>Disable link</Button></div></Panel></div></main>;
}



