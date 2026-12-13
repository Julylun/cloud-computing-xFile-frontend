"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import QRCode from "qrcode";
import { useApp, type DemoFile } from "@/components/app-provider";
import { Badge, Button, Field, Panel, WorkspaceShell } from "@/components/ui";
import { apiRequest, downloadSharedFile, type BackendLink, toDemoFile } from "@/lib/api";
import { MAX_ACCOUNT_UPLOAD_SIZE_MB, MAX_GUEST_UPLOAD_SIZE_MB } from "@/lib/upload-limits";
import "@/styles/sharing.css";

type AccessMode = "public" | "private" | "email" | "team";
type ShareSettings = {
  mode: AccessMode;
  team: string;
  teamId?: string;
  email: string;
  password: string;
  passwordEnabled: boolean;
  expiry: string;
  expiryMode: "none" | "time" | "access_count";
  maxViews: number;
  maxDownloads: number;
  slug: string;
  guest?: boolean;
};
type SelectedFile = { name: string; size: string; type: string; sourceUrl?: string; demo?: boolean; rawFile?: File };
type SharedTeam = { id: string; name: string; members: { email: string }[] };

const SETTINGS_KEY = "xfile-share-settings-v1";
let sessionSettings = "{}";
const defaultSettings: ShareSettings = {
  mode: "public", team: "", email: "", password: "",
  passwordEnabled: false, expiry: "", expiryMode: "none", maxViews: 100,
  maxDownloads: 50, slug: "",
};
const guestExample: SelectedFile = { name: "example.pdf", size: "", type: "PDF", demo: true };
const registeredExample: SelectedFile = { name: "example.pdf", size: "", type: "PDF", demo: true };

function SharingAsset({ node, name, alt = "" }: { node: string; name: string; alt?: string }) {
  const tone = name === "IconCheck" ? "green" : ["IconFile1", "IconUpload1", "IconLock1", "IconPlus"].includes(name) ? "primary" : "";
  const iconClass = name.startsWith("Icon") ? ` theme-icon${tone ? ` theme-icon-${tone}` : ""}` : "";
  return <img className={`sharing-asset${iconClass}`} src={`/assets/sharing/${node}-img${name}.svg`} alt={alt} />;
}

function SuccessIcon({ node, locked = false }: { node: string; locked?: boolean }) {
  return <span className={`sharing-success-icon${locked ? " sharing-success-icon-file" : ""}`}><SharingAsset node={node} name={locked ? "IconFile1" : "IconCheck"} /></span>;
}

function formatSize(bytes: number) {
  return bytes < 1024 * 1024
    ? `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(bytes / 1024)} KB`
    : `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 }).format(bytes / 1024 / 1024)} MB`;
}

function validUrl(value: string) {
  try { return ["https:", "http:"].includes(new URL(value).protocol); } catch { return false; }
}

function expiryTimestamp(value: string) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return `${value}T23:59:00+07:00`;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(value)) return `${value}+07:00`;
  return value;
}

function dateLabel(value: string, includeTime = false) {
  const date = new Date(expiryTimestamp(value));
  if (Number.isNaN(date.getTime())) return "Không giới hạn";
  return new Intl.DateTimeFormat("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric",
    ...(includeTime ? { hour: "2-digit", minute: "2-digit", hour12: false } : {}),
  }).format(date);
}

function dateTimeInput(value: string) {
  if (!value) return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return `${value}T23:59`;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date);
  const part = (name: string) => parts.find(item => item.type === name)?.value || "00";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

function readSettings(): Record<string, ShareSettings> {
  try { return JSON.parse(localStorage.getItem(SETTINGS_KEY) || sessionSettings); } catch { return JSON.parse(sessionSettings); }
}

function saveSettings(id: string, settings: ShareSettings, previousId?: string) {
  const updated = { ...readSettings(), [id]: settings };
  if (previousId && previousId !== id) delete updated[previousId];
  sessionSettings = JSON.stringify(updated);
  try { localStorage.setItem(SETTINGS_KEY, sessionSettings); } catch { /* The demo remains available for this session. */ }
  window.dispatchEvent(new Event("xfile-share-settings"));
}

function subscribeSettings(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("xfile-share-settings", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("xfile-share-settings", callback);
  };
}

function useSavedSettings(id: string) {
  const raw = useSyncExternalStore(subscribeSettings, () => { try { return localStorage.getItem(SETTINGS_KEY) || sessionSettings; } catch { return sessionSettings; } }, () => "{}");
  try { return (JSON.parse(raw) as Record<string, ShareSettings>)[id]; } catch { return undefined; }
}

function useSavedTeams(): SharedTeam[] {
  const raw = useSyncExternalStore(subscribeSettings, () => { try { return localStorage.getItem("xfile-teams") || "null"; } catch { return "null"; } }, () => "null");
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed.filter(item => typeof item.id === "string" && typeof item.name === "string" && Array.isArray(item.members));
  } catch { /* Keep the design's sample group available. */ }
  return [{ id: "design", name: "Design Team", members: [{ email: "minhlam@example.com" }, { email: "linh@example.com" }, { email: "an@example.com" }, { email: "khoa@example.com" }] }];
}

function FileCard({ file, node = "5-3", status, progress }: { file: SelectedFile; node?: string; status?: string; progress?: number }) {
  return <div className="sharing-file-card">
    <span className="sharing-file-icon"><SharingAsset node={node} name="IconFile1" /></span>
    <div className="sharing-file-info"><p>{file.name}</p><span>{file.size && `${file.size} · `}{status || (file.demo ? "File mẫu · Sẵn sàng chia sẻ" : "Đã chọn từ thiết bị")}</span>
      {progress !== undefined && progress < 100 && <div className="sharing-progress"><span style={{ width: `${progress}%` }} /></div>}
    </div>
  </div>;
}

function useFileSelection(limit: number, sample: SelectedFile) {
  const { toast } = useApp();
  const [file, setFile] = useState<SelectedFile>(sample);
  const [progress, setProgress] = useState(100);
  const progressTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => () => { if (progressTimer.current) clearInterval(progressTimer.current); }, []);
  function selectFile(selected?: File) {
    if (!selected) return;
    if (selected.size > limit * 1024 * 1024) { toast(`File vượt quá giới hạn ${limit} MB. Vui lòng chọn file nhỏ hơn.`); return; }
    if (progressTimer.current) clearInterval(progressTimer.current);
    setFile({ name: selected.name, size: formatSize(selected.size), type: selected.name.split(".").pop()?.toUpperCase() || "FILE", rawFile: selected });
    setProgress(0);
    let next = 0;
    progressTimer.current = setInterval(() => {
      next += 25;
      setProgress(next);
      if (next >= 100 && progressTimer.current) { clearInterval(progressTimer.current); progressTimer.current = null; }
    }, 140);
  }
  const input = <input ref={inputRef} type="file" className="sharing-hidden-input" aria-label="Chọn file từ thiết bị" onChange={event => { selectFile(event.target.files?.[0]); event.target.value = ""; }} />;
  return { file, setFile, progress, selectFile, inputRef, input };
}

export function UploadScreen() {
  const { addFile, toast, user } = useApp();
  const router = useRouter();
  const [source, setSource] = useState<"file" | "link">("file");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [dragging, setDragging] = useState(false);
  const uploadLimitMb = user ? MAX_ACCOUNT_UPLOAD_SIZE_MB : MAX_GUEST_UPLOAD_SIZE_MB;
  const selection = useFileSelection(uploadLimitMb, guestExample);

  async function createLink() {
    setError("");
    if (source === "link") {
      setError("Backend hiện chỉ nhận file upload, chưa hỗ trợ tạo link từ URL.");
      return;
    }
    if (!selection.file.rawFile) {
      setError("Hãy chọn file thật từ thiết bị trước khi tạo link.");
      return;
    }
    if (selection.progress < 100) return;
    setPending(true);
    try {
      const formData = new FormData();
      formData.append("file", selection.file.rawFile);
      if (user) {
        formData.append("upload_type", "file");
        const uploaded = await apiRequest<{ id: number }>("/files", { method: "POST", body: formData });
        const link = await apiRequest<BackendLink>("/links", {
          method: "POST",
          body: JSON.stringify({
            file_id: uploaded.id,
            access_mode: "public",
            expiry_mode: "time",
            expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
          }),
        });
        const created = toDemoFile(link);
        addFile(created);
        toast("Đã upload file và tạo link.");
        router.push(`/share?file=${encodeURIComponent(created.id)}`);
      } else {
        const result = await apiRequest<{
          slug: string;
          share_path: string;
          expires_at: string;
          file: { id: number; original_name: string; size_bytes: string; mime_type: string; created_at: string };
        }>("/guess/files", { method: "POST", body: formData });
        const id = result.slug.split("/").pop() || result.slug;
        const created: DemoFile = {
          id,
          name: result.file.original_name,
          size: formatSize(Number(result.file.size_bytes)),
          type: result.file.mime_type.split("/").pop()?.toUpperCase() || "FILE",
          url: result.share_path,
          sharePath: result.share_path,
          sourceFileId: result.file.id,
          access: "public",
          views: 0,
          downloads: 0,
          createdAt: result.file.created_at,
          expiresAt: result.expires_at,
          status: "active",
        };
        addFile(created);
        saveSettings(id, { ...defaultSettings, guest: true, slug: result.share_path, expiry: result.expires_at, expiryMode: "time" });
        toast("Đã upload file khách. Link có hiệu lực 24 giờ.");
        router.push(`/share?file=${encodeURIComponent(id)}&guest=1`);
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Không thể upload file hoặc tạo link.");
    } finally {
      setPending(false);
    }
  }

  return <main className="sharing-guest-page">
    <header className="sharing-guest-heading"><p className="sharing-eyebrow">KHÔNG CẦN TÀI KHOẢN</p><h1>Chia sẻ file trong tích tắc</h1><p>Tải file hoặc dán link. Nhận ngay đường dẫn và mã QR để chia sẻ.</p></header>
    <div className="sharing-guest-grid">
      <Panel className="sharing-upload-panel">
        <div className="sharing-source-tabs" role="tablist" aria-label="Nguồn chia sẻ">
          <Button role="tab" aria-selected={source === "file"} variant={source === "file" ? "primary" : "secondary"} onClick={() => { setSource("file"); setError(""); }}><SharingAsset node="5-3" name="IconUpload" />Tải file lên</Button>
          <Button role="tab" aria-selected={source === "link"} variant={source === "link" ? "primary" : "secondary"} onClick={() => { setSource("link"); setError(""); }}><SharingAsset node="5-3" name="IconLink" />Nhập đường link</Button>
        </div>
        {source === "file" ? <>
          <div className={`sharing-dropzone${dragging ? " is-dragging" : ""}`} onDragOver={event => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={event => { event.preventDefault(); setDragging(false); selection.selectFile(event.dataTransfer.files[0]); }}>
            <SharingAsset node="5-3" name="IconUpload1" /><h2>Kéo thả file vào đây</h2><p>hoặc chọn từ thiết bị · tối đa {uploadLimitMb} MB</p><Button variant="secondary" onClick={() => selection.inputRef.current?.click()}>Chọn file</Button>
          </div>
          {selection.input}<FileCard file={selection.file} progress={selection.progress} status={selection.progress < 100 ? `Đang chuẩn bị bản xem thử · ${selection.progress}%` : `${selection.file.demo ? "Chọn file từ thiết bị" : "Đã chọn từ thiết bị"} · ${uploadLimitMb} MB tối đa`} />
        </> : <div className="sharing-link-intro"><SharingAsset node="5-3" name="IconLink" /><h2>Chia sẻ mọi đường dẫn</h2><p>Dán link tài liệu, thư mục hoặc website mà bạn muốn chia sẻ.</p></div>}
        {source === "link" && <p className="sharing-small-text">Backend hiện chỉ hỗ trợ upload file; tạo link từ URL chưa khả dụng.</p>}
        {error && <p role="alert" id="sharing-url-error" className="sharing-error">{error}</p>}
        <Button onClick={createLink} disabled={pending || selection.progress < 100} className="sharing-full-button"><SharingAsset node="5-3" name="IconLink1" />{pending ? "Đang upload…" : "Tạo link chia sẻ"}</Button>
        <p className="sharing-small-text">Đăng nhập để đặt mật khẩu, tùy chỉnh hạn dùng và quản lý link.</p>
      </Panel>
      <Panel className="sharing-benefits-panel"><Badge>NHIỀU QUYỀN KIỂM SOÁT HƠN</Badge><h2>File lớn hơn. <br />Chia sẻ thông minh hơn.</h2>
        <ul>{["Khách: tối đa 50 MB, hết hạn sau 24 giờ", "Tài khoản: upload đến 100 MB mỗi file", "Tài khoản: mật khẩu & giới hạn tải", "Quản lý link khi đăng nhập"].map(item => <li key={item}><SharingAsset node="5-3" name="IconCheck" /><span>{item}</span></li>)}</ul>
        <Button href="/register" className="sharing-full-button">Đăng ký tài khoản</Button>
      </Panel>
    </div>
    <p className="sharing-demo-note">{user ? "File sẽ được tải lên máy chủ khi bạn tạo link." : "Khách có thể upload file tối đa 50 MB; link tự hết hạn sau 24 giờ."}</p>
  </main>;
}

export function CreateScreen() {
  const { files, addFile, toast, user, accessToken } = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const editingId = params.get("edit") || "";
  const existing = files.find(file => file.id === editingId);
  const saved = useSavedSettings(editingId);
  const [teams, setTeams] = useState<SharedTeam[]>([]);
  const [teamsUserId, setTeamsUserId] = useState<number | null>(null);
  const [teamsError, setTeamsError] = useState("");
  const uploadLimitMb = user ? MAX_ACCOUNT_UPLOAD_SIZE_MB : MAX_GUEST_UPLOAD_SIZE_MB;
  const selection = useFileSelection(uploadLimitMb, registeredExample);
  const setSelectedFile = selection.setFile;
  const [settings, setSettings] = useState<ShareSettings>(defaultSettings);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const lastEditing = useRef("");
  useEffect(() => {
    if (!user || !accessToken) return;
    let active = true;
    apiRequest<{ id: number; name: string; members: { email: string }[] }[]>("/teams")
      .then(result => {
        if (!active) return;
        setTeams(result.map(team => ({ ...team, id: String(team.id) })));
        setTeamsUserId(user.id);
        setTeamsError("");
      })
      .catch(requestError => {
        if (active) setTeamsError(requestError instanceof Error ? requestError.message : "Không thể tải danh sách nhóm.");
      });
    return () => { active = false; };
  }, [accessToken, user]);

  useEffect(() => {
    if (!existing || lastEditing.current === existing.id) return;
    const frame = requestAnimationFrame(() => {
      setSelectedFile({ name: existing.name, size: existing.size, type: existing.type, sourceUrl: existing.url || undefined });
      setSettings({ ...(saved || { ...defaultSettings, mode: existing.access === "password" ? "public" : existing.access, passwordEnabled: existing.access === "password", slug: existing.id }), expiry: dateTimeInput(existing.expiresAt) });
      lastEditing.current = existing.id;
    });
    return () => cancelAnimationFrame(frame);
  }, [existing, saved, setSelectedFile]);

  const accountTeams = teamsUserId === user?.id ? teams : [];
  const teamsLoading = !!user && teamsUserId !== user.id && !teamsError;
  const selectedGroup = accountTeams.find(team => settings.teamId ? team.id === settings.teamId : team.name === settings.team);

  function change<K extends keyof ShareSettings>(key: K, value: ShareSettings[K]) { setSettings(current => ({ ...current, [key]: value })); }
  function resetForm() {
    selection.setFile(registeredExample); setSettings(defaultSettings); setError("");
    if (editingId) router.push("/create");
  }
  async function submit() {
    setError("");
    if (editingId) {
      setError("Backend chưa có API chỉnh sửa cấu hình link đã tạo. Hãy tạo link mới với cài đặt mong muốn.");
      return;
    }
    if (selection.progress < 100) return;
    if (!selection.file.rawFile) { setError("Hãy chọn file thật từ thiết bị trước khi tạo link."); return; }
    if (settings.mode === "team" && !selectedGroup) { setError("Chọn một nhóm hiện có hoặc tạo nhóm trong màn hình Quản lý nhóm."); return; }
    if (settings.mode === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(settings.email)) { setError("Nhập email hợp lệ của người nhận."); return; }
    if (settings.passwordEnabled && settings.password.length < 6) { setError("Mật khẩu cần ít nhất 6 ký tự."); return; }
    if (settings.passwordEnabled && settings.mode === "private") { setError("Backend không hỗ trợ đồng thời chế độ Riêng tư và mật khẩu trên cùng một link."); return; }
    if (settings.expiryMode === "time" && (!settings.expiry || new Date(expiryTimestamp(settings.expiry)).getTime() <= Date.now())) { setError("Thời gian hết hạn cần ở trong tương lai."); return; }
    if (settings.expiryMode === "access_count" && (!Number.isSafeInteger(settings.maxDownloads) || settings.maxDownloads < 1 || settings.maxDownloads > 1000000)) { setError("Giới hạn lượt tải phải là số nguyên từ 1 đến 1.000.000."); return; }
    const slug = settings.slug.trim().split("/").filter(Boolean).pop() || "";
    if (slug && !/^[a-zA-Z0-9_-]+$/.test(slug)) { setError("Đường dẫn chỉ được chứa chữ, số, dấu gạch ngang và gạch dưới."); return; }
    if (slug.length > 64) { setError("Đường dẫn tùy chỉnh tối đa 64 ký tự."); return; }
    setPending(true);
    try {
      const uploadData = new FormData();
      uploadData.append("file", selection.file.rawFile);
      uploadData.append("upload_type", "file");
      const uploaded = await apiRequest<{ id: number }>("/files", { method: "POST", body: uploadData });
      const body: {
        file_id: number;
        custom_slug?: string;
        access_mode: "public" | "private" | "password";
        password?: string;
        allowed_emails?: string[];
        team_ids?: number[];
        expiry_mode: "none" | "time" | "access_count";
        expires_at?: string;
        max_access_count?: number;
      } = {
        file_id: uploaded.id,
        access_mode: settings.passwordEnabled ? "password" : settings.mode === "private" ? "private" : "public",
        expiry_mode: settings.expiryMode,
      };
      if (slug) body.custom_slug = slug;
      if (settings.passwordEnabled) body.password = settings.password;
      if (settings.mode === "email") body.allowed_emails = [settings.email.trim()];
      if (settings.mode === "team" && selectedGroup) body.team_ids = [Number(selectedGroup.id)];
      if (settings.expiryMode === "time") body.expires_at = new Date(expiryTimestamp(settings.expiry)).toISOString();
      if (settings.expiryMode === "access_count") body.max_access_count = settings.maxDownloads;
      const link = await apiRequest<BackendLink>("/links", { method: "POST", body: JSON.stringify(body) });
      const created = toDemoFile(link);
      addFile(created);
      saveSettings(created.id, { ...settings, slug: link.share_path, guest: false });
      toast("Đã upload file và tạo link.");
      router.push(settings.mode === "team" ? "/teams" : `/share?file=${encodeURIComponent(created.id)}`);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Không thể upload file hoặc tạo link.");
    } finally {
      setPending(false);
    }
  }
  const recipientLabel = settings.mode === "team" ? selectedGroup?.name || "Nhóm không còn khả dụng" : settings.mode === "email" ? settings.email || "Chưa nhập email" : settings.mode === "private" ? "Chỉ bạn" : "Bất kỳ ai có link";

  const selectedFileBytes = selection.file.rawFile?.size;
  return <WorkspaceShell active="create" uploadFileSize={selectedFileBytes === undefined ? undefined : { bytes: selectedFileBytes, label: selection.file.size }}><div className="sharing-create-page">
    <header className="sharing-create-heading"><div><h1>{editingId ? "Chỉnh sửa link chia sẻ" : "Tạo link chia sẻ"}</h1><p>Chọn file, đặt quyền truy cập và chia sẻ theo cách của bạn.</p></div><Button onClick={resetForm}><SharingAsset node="5-11" name="IconPlus1" />Tạo link mới</Button></header>
    <div className="sharing-create-grid">
      <Panel className="sharing-security-panel">
        <FileCard file={selection.file} node="5-11" progress={selection.progress} status={selection.progress < 100 ? `Đang chuẩn bị · ${selection.progress}%` : `${selection.file.demo ? "Chọn file từ thiết bị" : "Đã chọn từ thiết bị"} · ${uploadLimitMb} MB tối đa`} />
        <div className="sharing-upload-options"><button onClick={() => selection.inputRef.current?.click()}>↑ Thay file khác</button><span>Up to {uploadLimitMb} MB per file</span>{selection.input}</div>
        <h2>Ai có thể truy cập?</h2><div className="sharing-access-modes" aria-label="Quyền truy cập">
          {([{ mode: "public", label: "Công khai", icon: "IconGlobe" }, { mode: "private", label: "Riêng tư", icon: "IconLock" }, { mode: "email", label: "Email", icon: "IconMail" }, { mode: "team", label: "Nhóm", icon: "IconTeam1" }] as const).map(item => <Button key={item.mode} variant={settings.mode === item.mode ? "primary" : "secondary"} aria-pressed={settings.mode === item.mode} onClick={() => change("mode", item.mode)}><SharingAsset node="5-11" name={item.icon} />{item.label}</Button>)}
        </div>
        {teamsError && <p className="sharing-error" role="alert">{teamsError}</p>}
        <div className="sharing-fields-row"><label className="sharing-field-label">Nhóm được truy cập<select value={selectedGroup?.id || ""} disabled={settings.mode !== "team"} onChange={event => { const chosen = accountTeams.find(team => team.id === event.target.value); if (chosen) setSettings(current => ({ ...current, team: chosen.name, teamId: chosen.id })); }}>{!selectedGroup && <option value="">{teamsLoading ? "Đang tải nhóm…" : "Chọn nhóm"}</option>}{accountTeams.map(team => <option key={team.id} value={team.id}>{team.name}</option>)}</select></label><Field label="Email được mời (khi chọn Email)" type="email" disabled={settings.mode !== "email"} value={settings.email} placeholder="Nhập email người nhận" onChange={event => change("email", event.target.value)} /></div>
        {settings.mode === "team" && accountTeams.length === 0 && !teamsError && <p className="sharing-small-text">{teamsLoading ? "Đang tải danh sách nhóm…" : <>Bạn chưa có nhóm. <Link href="/teams">Tạo hoặc tham gia nhóm tại Quản lý nhóm.</Link></>}</p>}
        <div className="sharing-password-heading"><SharingAsset node="5-11" name="IconLock1" /><span>Bảo vệ bằng mật khẩu</span><button className={`sharing-status-toggle${settings.passwordEnabled ? " is-on" : ""}`} aria-pressed={settings.passwordEnabled} onClick={() => change("passwordEnabled", !settings.passwordEnabled)}>{settings.passwordEnabled ? "Đang bật" : "Đang tắt"}</button></div>
        <label className="sharing-field-label">Mật khẩu truy cập<div className="sharing-password-input"><input type={showPassword ? "text" : "password"} value={settings.password} disabled={!settings.passwordEnabled} onChange={event => change("password", event.target.value)} minLength={6} autoComplete="new-password" /><button aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"} onClick={() => setShowPassword(value => !value)}><SharingAsset node="5-11" name="IconEye" /></button></div></label>
        <div className="sharing-divider" /><label className="sharing-field-label">Điều kiện hết hạn<select value={settings.expiryMode} onChange={event => change("expiryMode", event.target.value as ShareSettings["expiryMode"])}><option value="none">Không giới hạn</option><option value="time">Theo thời gian</option><option value="access_count">Theo số lượt tải</option></select></label>
        {settings.expiryMode === "time" && <Field label="Hết hạn vào" type="datetime-local" value={settings.expiry} onChange={event => change("expiry", event.target.value)} />}
        {settings.expiryMode === "access_count" && <Field label="Số lượt tải tối đa" type="number" min={1} max={1000000} value={settings.maxDownloads} onChange={event => change("maxDownloads", Number(event.target.value) || 1)} />}
        <Field className="sharing-custom-path" label="Đường dẫn tùy chỉnh" value={settings.slug} onChange={event => change("slug", event.target.value)} placeholder="brand-kit" aria-describedby="sharing-custom-hint" />
        <p className="sharing-small-text" id="sharing-custom-hint">Link sẽ dừng khi đạt một trong các giới hạn đã đặt.</p>
        {error && <p className="sharing-error" role="alert">{error}</p>}
      </Panel>
      <Panel className="sharing-summary-panel"><h2>Tóm tắt chia sẻ</h2><dl>{[["File", selection.file.name], ["Dung lượng", selection.file.size || "Chưa chọn"], ["Người nhận", recipientLabel], ["Bảo vệ", settings.passwordEnabled ? "Có mật khẩu" : "Không có mật khẩu"], ["Hết hạn", settings.expiryMode === "time" ? dateLabel(settings.expiry, true) : "Không giới hạn"], ["Giới hạn", settings.expiryMode === "access_count" ? `${settings.maxDownloads} lượt tải` : "Không giới hạn"]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><div className="sharing-divider" /><Button className="sharing-full-button" onClick={submit} disabled={pending || selection.progress < 100}><SharingAsset node="5-11" name="IconLink" />{pending ? "Đang tạo link…" : editingId ? "Lưu thay đổi" : "Tạo link chia sẻ"}</Button><Button href="/dashboard" variant="ghost" className="sharing-full-button">Hủy</Button><p>Để thay đổi quyền của link đã tạo, hãy tạo link mới.</p></Panel>
    </div><p className="sharing-demo-note">Link được tạo trên backend. Backend hiện chưa có API chỉnh sửa bảo mật cho link đã tạo.</p>
  </div></WorkspaceShell>;
}

export function ShareScreen({ team: isTeamScreen = false }: { team?: boolean }) {
  const { files, toast } = useApp();
  const params = useSearchParams();
  const team = isTeamScreen || params.has("team");
  const teamId = params.get("team") || "design";
  const teams = useSavedTeams();
  const group = teams.find(item => item.id === teamId);
  const teamName = group?.name || "Không gian nhóm";
  const teamUnavailable = team && !group;
  const queryGuest = params.get("guest") === "1";
  const id = params.get("file") || (team ? `team-${teamId}` : queryGuest ? "example.pdf" : "brand-kit");
  const settings = useSavedSettings(id);
  const fileGroup = settings?.mode === "team" ? teams.find(item => settings.teamId ? item.id === settings.teamId : item.name === settings.team) : undefined;
  const shareGroupUnavailable = teamUnavailable || settings?.mode === "team" && !fileGroup;
  const guest = queryGuest || !!settings?.guest;
  const file = files.find(item => item.id === id);
  const node = team ? "14-56" : guest ? "14-2" : "5-12";
  const [qr, setQr] = useState<{ link: string; dataUrl: string } | null>(null);
  const [qrError, setQrError] = useState("");
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (shareGroupUnavailable) return;
    let alive = true;
    const shareLink = file?.sharePath
      ? `${window.location.origin}/g/${encodeURIComponent(id)}?path=${encodeURIComponent(file.sharePath)}`
      : `${window.location.origin}/g/${encodeURIComponent(id)}${team ? `?team=${encodeURIComponent(teamId)}` : ""}`;
    QRCode.toDataURL(shareLink, { width: 196, margin: 2, color: { dark: "#111827", light: "#ffffff" }, errorCorrectionLevel: "M" })
      .then(dataUrl => {
        if (!alive) return;
        setQr({ link: shareLink, dataUrl });
        setQrError("");
        setLink(shareLink);
      })
      .catch(() => {
        if (!alive) return;
        setQr(null);
        setQrError("Không thể tạo mã QR. Hãy thử tải lại trang.");
        setLink(shareLink);
      });
    return () => { alive = false; };
  }, [id, team, teamId, shareGroupUnavailable, file?.sharePath]);
  async function copyLink() {
    if (shareGroupUnavailable || !link) return;
    try { await navigator.clipboard.writeText(link); setCopied(true); toast("Đã sao chép link chia sẻ."); }
    catch { toast("Không thể sao chép tự động. Hãy chọn đường link và sao chép."); }
  }
  async function shareLink() {
    if (shareGroupUnavailable || !link) return;
    if (navigator.share) { try { await navigator.share({ title: team ? teamName : file?.name || "xFile", url: link }); } catch (error) { if (error instanceof Error && error.name !== "AbortError") await copyLink(); } }
    else await copyLink();
  }
  const selected = file || (guest ? guestExample : registeredExample);
  const accessLabel = guest || settings?.mode === "public" || (!settings && file?.access === "public") ? "Chia sẻ công khai" : settings?.mode === "team" ? fileGroup?.name || settings.team : settings?.mode === "email" || file?.access === "email" ? "Chia sẻ qua email" : settings?.mode === "private" || file?.access === "private" ? "Chỉ bạn" : "Design Team";
  const passwordEnabled = settings?.passwordEnabled ?? (file ? file.access === "password" : !guest);
  const status = team ? "Không gian nhóm" : `${accessLabel}${passwordEnabled ? " · Có mật khẩu" : ""}`;

  if (shareGroupUnavailable) return <main className="sharing-success-stage"><Panel className="sharing-success-panel"><SuccessIcon node={node} locked /><h1>Nhóm không còn khả dụng</h1><p className="sharing-success-description">Không gian nhóm này đã được giải tán hoặc không tồn tại trong bản xem thử.</p><Button href="/teams" className="sharing-full-button">Về quản lý nhóm</Button></Panel></main>;

  return <main className={`sharing-success-stage${guest ? " sharing-success-guest" : team ? " sharing-success-team" : ""}`}><Panel className="sharing-success-panel">
    <SuccessIcon node={node} /><h1>Link đã sẵn sàng!</h1><p className="sharing-success-description">{team ? "Mời đồng đội truy cập bằng đường dẫn hoặc mã QR." : "Chia sẻ file bằng đường dẫn hoặc mã QR."}</p>
    <FileCard file={team ? { name: teamName, size: `${group?.members.length || 0} thành viên`, type: "TEAM" } : selected} node={node} status={status} />
    <div className="sharing-qr-box">{qr?.link === link ? <img className="sharing-dynamic-qr" src={qr.dataUrl} alt="Mã QR mở đường link chia sẻ" width={196} height={196} /> : qrError ? <p role="alert">{qrError}</p> : <p>Đang tạo mã QR…</p>}</div>
    <div className="sharing-link-box"><SharingAsset node={node} name="IconLink" /><a href={link || "#"} target="_blank" rel="noreferrer">{link || `/g/${id}`}</a><button onClick={copyLink} aria-label="Sao chép đường link" disabled={!link}><SharingAsset node={node} name="IconCopy" /></button></div>
    <p className="sharing-expiry">{team ? "Không gian nhóm" : guest ? "Không cần tài khoản · Tối đa 50 MB · Hết hạn sau 24 giờ" : `${file?.expiresAt ? `Hết hạn ${dateLabel(file.expiresAt)}` : "Không giới hạn thời gian"}${file?.maxAccessCount ? ` · Tối đa ${file.maxAccessCount} lượt tải` : ""}`}</p>
    <div className="sharing-success-buttons"><Button onClick={copyLink} disabled={!link}><SharingAsset node={node} name="IconCopy1" />{copied ? "Đã sao chép" : "Sao chép link"}</Button><Button variant="secondary" onClick={shareLink} disabled={!link}><SharingAsset node={node} name="IconArrow" />Chia sẻ</Button></div>
    <Button variant="ghost" className="sharing-full-button" href={team ? "/teams" : guest ? "/upload" : "/dashboard"}>{team ? "Về quản lý nhóm" : guest ? "Tạo link khác" : "Về trang quản lý"}</Button>
  </Panel></main>;
}

function isBackendSharePath(path: string) {
  const normalized = path.replace(/^\/+/, "");
  return /^\d+\/files\/[a-zA-Z0-9_-]+$/.test(normalized) || /^guess\/files\/[0-9a-f-]+$/i.test(normalized);
}

function BackendRecipientScreen({ path, id }: { path: string; id: string }) {
  const { user } = useApp();
  const [link, setLink] = useState<BackendLink | null>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const validPath = isBackendSharePath(path);
  useEffect(() => {
    let active = true;
    if (!validPath) return () => { active = false; };
    apiRequest<BackendLink>(`/${path.replace(/^\/+/, "")}`).then(result => {
      if (active) setLink(result);
    }).catch(requestError => {
      if (active) setError(requestError instanceof Error ? requestError.message : "Không thể tải thông tin link.");
    });
    return () => { active = false; };
  }, [path, validPath]);

  async function download() {
    setError("");
    setPending(true);
    try {
      const blob = await downloadSharedFile(`/${path.replace(/^\/+/, "")}`, password || undefined);
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = link?.file.original_name || "xfile-download";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Không thể tải file.");
    } finally {
      setPending(false);
    }
  }

  const shareFile = link ? toDemoFile(link) : null;
  const loginRequired = !!link && (link.access_mode === "private" || !!link.allowed_emails?.length) && !user;
  const visibleError = validPath ? error : "Đường dẫn chia sẻ không hợp lệ.";

  return <main className="sharing-success-stage"><Panel className="sharing-success-panel sharing-recipient-panel">
    <SuccessIcon node="5-12" locked={!!visibleError || loginRequired} />
    <h1>{visibleError ? "Không thể mở link" : link ? "File được chia sẻ với bạn" : "Đang tải link…"}</h1>
    <p className="sharing-success-description">{visibleError || (link ? "Thông tin và quyền truy cập được kiểm tra bởi máy chủ." : "Đang lấy thông tin chia sẻ…")}</p>
    {shareFile && <FileCard file={shareFile} node="5-12" status={link?.access_mode === "private" ? "Riêng tư" : link?.access_mode === "password" ? "Bảo vệ bằng mật khẩu" : "Chia sẻ qua xFile"} />}
    {link && !loginRequired && link.access_mode === "password" && <Field label="Mật khẩu truy cập" type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete="current-password" />}
    {loginRequired && <Button href={`/login?next=${encodeURIComponent(`/g/${id}?path=${encodeURIComponent(path)}`)}`} className="sharing-full-button">Đăng nhập để truy cập</Button>}
    {link && !loginRequired && <Button onClick={download} disabled={pending} className="sharing-full-button">{pending ? "Đang tải…" : "Tải file"}</Button>}
    {visibleError && <p className="sharing-error" role="alert">{visibleError}</p>}
    {link && <p className="sharing-expiry">{link.expires_at ? `Hết hạn ${dateLabel(link.expires_at)}` : "Không giới hạn thời gian"}{link.max_access_count ? ` · Tối đa ${link.max_access_count} lượt tải` : ""}</p>}
    <Link className="sharing-text-link" href="/">Chia sẻ file của bạn với xFile</Link>
  </Panel></main>;
}

export function RecipientScreen({ id }: { id: string }) {
  const params = useSearchParams();
  const path = params.get("path");
  if (path) return <BackendRecipientScreen path={path} id={id} />;
  return <DemoRecipientScreen id={id} />;
}

function DemoRecipientScreen({ id }: { id: string }) {
  const { files, updateFile, toast, user } = useApp();
  const params = useSearchParams();
  const team = params.has("team");
  const teamId = params.get("team") || "design";
  const teams = useSavedTeams();
  const group = teams.find(item => item.id === teamId);
  const canOpenGroup = !!user && !!group?.members.some(member => member.email.toLowerCase() === user.email.toLowerCase());
  const file = files.find(item => item.id === id);
  const settings = useSavedSettings(id);
  const accessGroup = settings?.mode === "team" ? teams.find(item => settings.teamId ? item.id === settings.teamId : item.name === settings.team) : undefined;
  const [password, setPassword] = useState("");
  const [email, setEmail] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [error, setError] = useState("");
  const [openedAt] = useState(() => Date.now());
  const [countedViewId, setCountedViewId] = useState("");
  const lastCountedView = useRef("");
  const expired = file?.status === "expired" || !!(file?.expiresAt && new Date(expiryTimestamp(file.expiresAt)).getTime() < openedAt);
  const limitReached = !!(settings && file && (file.views >= settings.maxViews && countedViewId !== id || file.downloads >= settings.maxDownloads));
  const accessGroupUnavailable = settings?.mode === "team" && !accessGroup;
  const disabled = file?.status === "disabled" || expired || limitReached || accessGroupUnavailable;
  const passwordRequired = (settings?.passwordEnabled ?? file?.access === "password") && !unlocked;
  const emailRequired = (settings?.mode === "email" || file?.access === "email") && !unlocked;
  const teamDenied = settings?.mode === "team" && !!user && !accessGroup?.members.some(member => member.email.toLowerCase() === user.email.toLowerCase());
  const privateRequired = !user && (settings?.mode === "private" || settings?.mode === "team" || file?.access === "private") || teamDenied;
  const locked = passwordRequired || emailRequired || privateRequired;
  useEffect(() => {
    if (!file || locked || disabled || lastCountedView.current === file.id) return;
    const frame = requestAnimationFrame(() => {
      lastCountedView.current = file.id;
      setCountedViewId(file.id);
      updateFile(file.id, { views: file.views + 1 });
    });
    return () => cancelAnimationFrame(frame);
  }, [file, locked, disabled, updateFile]);

  function unlock() {
    setError("");
    if (passwordRequired && password !== (settings?.password || "demo12345678")) { setError("Mật khẩu chưa đúng. Vui lòng thử lại."); return; }
    if (emailRequired && email.trim().toLowerCase() !== (settings?.email || "minhlam@example.com").trim().toLowerCase()) { setError("Email này không nằm trong danh sách được mời."); return; }
    setUnlocked(true);
  }
  function downloadDemo() {
    if (!file) return;
    if (settings && file.downloads >= settings.maxDownloads) { toast("Link đã đạt giới hạn lượt tải."); return; }
    updateFile(file.id, { downloads: file.downloads + 1 });
    toast("Đã mô phỏng một lượt tải. Bản UI không lưu nội dung file.");
  }

  return <main className="sharing-success-stage"><Panel className="sharing-success-panel sharing-recipient-panel">
    <SuccessIcon node="5-12" locked={disabled || locked} /><h1>{team ? group ? `Tham gia ${group.name}` : "Nhóm không còn khả dụng" : disabled ? "Link không còn khả dụng" : locked ? "File được bảo vệ" : "File được chia sẻ với bạn"}</h1>
    <p className="sharing-success-description">{team ? group ? "Cùng chia sẻ tài liệu và làm việc trong không gian nhóm." : "Không gian nhóm này đã được giải tán." : expired ? "Đường link này đã hết hạn." : limitReached ? "Đường link đã đạt giới hạn truy cập." : accessGroupUnavailable ? "Nhóm được cấp quyền truy cập không còn hoạt động." : disabled ? "Chủ sở hữu đã vô hiệu hóa đường link này." : teamDenied ? "Tài khoản của bạn chưa nằm trong nhóm được cấp quyền." : "Mở file hoặc lưu lại đường dẫn để truy cập sau."}</p>
    {team ? group && <><FileCard file={{ name: group.name, size: `${group.members.length} thành viên`, type: "TEAM" }} node="14-56" status="Không gian nhóm" />{!user || canOpenGroup ? <Button href={canOpenGroup ? "/teams" : `/login?next=${encodeURIComponent(`/g/${id}?team=${teamId}`)}`} className="sharing-full-button">{canOpenGroup ? "Mở không gian nhóm" : "Đăng nhập để tham gia"}</Button> : <p className="sharing-small-text">Tài khoản này chưa được mời vào nhóm. Liên hệ chủ nhóm để được cấp quyền.</p>}</> : !file ? <><p className="sharing-small-text">Link xem thử chỉ có dữ liệu trong trình duyệt đã tạo link. Hãy tạo một link mới để thử giao diện.</p><Button href="/upload">Tạo link chia sẻ</Button></> : <>
      <FileCard file={file} node="5-12" status={file.type === "LINK" ? "Chia sẻ qua xFile" : `${file.type} · Chia sẻ qua xFile`} />
      {!disabled && (privateRequired ? <Button href={teamDenied ? "/teams" : `/login?next=${encodeURIComponent(`/g/${id}`)}`} className="sharing-full-button">{teamDenied ? "Về quản lý nhóm" : "Đăng nhập để truy cập"}</Button> : locked ? <form className="sharing-unlock-form" onSubmit={event => { event.preventDefault(); unlock(); }}>
        {passwordRequired && <Field label="Mật khẩu truy cập" type="password" value={password} onChange={event => setPassword(event.target.value)} placeholder="Nhập mật khẩu" autoComplete="current-password" required />}
        {emailRequired && <Field label="Email được mời" type="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" required />}
        {error && <p className="sharing-error" role="alert">{error}</p>}<Button type="submit" className="sharing-full-button">Mở file</Button><p className="sharing-small-text">Bản UI mô phỏng quyền truy cập. {passwordRequired && !settings ? "Mật khẩu mẫu: demo12345678." : ""} {emailRequired && !settings ? "Email mẫu: minhlam@example.com." : ""}</p>
      </form> : <><div className="sharing-recipient-details"><span>Hết hạn</span><strong>{dateLabel(file.expiresAt)}</strong></div>{file.url && validUrl(file.url) ? <a className="sharing-external-link" href={file.url} target="_blank" rel="noreferrer">Mở đường link nguồn ↗</a> : <Button onClick={downloadDemo} className="sharing-full-button">Tải file · {file.size}</Button>}<p className="sharing-demo-note">Bản xem thử giao diện · Nội dung file không được lưu trên máy chủ.</p></>)}
    </>}
    <Link className="sharing-text-link" href="/">Chia sẻ file của bạn với xFile</Link>
  </Panel></main>;
}
