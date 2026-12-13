"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import QRCode from "qrcode";
import { useApp, type DemoFile } from "@/components/app-provider";
import { Badge, Button, Field, Panel, WorkspaceShell } from "@/components/ui";
import { apiRequest, downloadSharedFile, type BackendLink, toDemoFile } from "@/lib/api";
import { buildShareUrl, decodePathSegments, encodePathSegments } from "@/lib/share-url";
import {
  MAX_ACCOUNT_UPLOAD_SIZE_MB,
  MAX_FOLDER_FILES,
  MAX_FOLDER_UPLOAD_SIZE_MB,
  MAX_GUEST_UPLOAD_SIZE_MB,
} from "@/lib/upload-limits";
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
type FolderFileEntry = { file: File; relativePath: string };
type SelectedFile = {
  name: string;
  size: string;
  type: string;
  sourceUrl?: string;
  demo?: boolean;
  rawFile?: File;
  uploadType?: "file" | "folder";
  rawFiles?: FolderFileEntry[];
  totalBytes?: number;
  fileCount?: number;
};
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
    ? `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(bytes / 1024)} KB`
    : `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(bytes / 1024 / 1024)} MB`;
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
  if (Number.isNaN(date.getTime())) return "No expiration";
  return new Intl.DateTimeFormat("en-US", {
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
    <div className="sharing-file-info"><p>{file.name}</p><span>{file.size && `${file.size} · `}{status || (file.demo ? "Sample file · Ready to share" : "Selected from your device")}</span>
      {progress !== undefined && progress < 100 && <div className="sharing-progress"><span style={{ width: `${progress}%` }} /></div>}
    </div>
  </div>;
}

async function readDirectoryEntry(entry: FileSystemEntry, prefix = ""): Promise<FolderFileEntry[]> {
  if (entry.isFile) {
    const fileEntry = entry as FileSystemFileEntry;
    const file = await new Promise<File>((resolve, reject) => {
      fileEntry.file(resolve, reject);
    });
    const relativePath = `${prefix}${entry.name}`.replace(/^\/+/, "");
    return [{ file, relativePath }];
  }

  if (entry.isDirectory) {
    const dirEntry = entry as FileSystemDirectoryEntry;
    const reader = dirEntry.createReader();
    const collected: FileSystemEntry[] = [];
    while (true) {
      const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => {
        reader.readEntries(resolve, reject);
      });
      if (batch.length === 0) break;
      collected.push(...batch);
    }

    const nextPrefix = `${prefix}${entry.name}/`;
    const nested = await Promise.all(
      collected.map((child) => readDirectoryEntry(child, nextPrefix)),
    );
    return nested.flat();
  }

  return [];
}

async function extractDroppedSelection(
  dataTransfer: DataTransfer,
): Promise<{ uploadType: "file" | "folder"; entries: FolderFileEntry[]; rootName?: string }> {
  const items = Array.from(dataTransfer.items ?? []);
  const webkitEntries = items
    .map((item) => item.webkitGetAsEntry?.() ?? null)
    .filter((entry): entry is FileSystemEntry => entry !== null);

  if (webkitEntries.length > 0) {
    const hasDirectory = webkitEntries.some((entry) => entry.isDirectory);
    if (hasDirectory) {
      const allEntries = (await Promise.all(webkitEntries.map((entry) => readDirectoryEntry(entry)))).flat();
      const firstDir = webkitEntries.find((entry) => entry.isDirectory);
      const rootName = webkitEntries.length === 1 && firstDir ? firstDir.name : "folder";
      const normalized = allEntries.map((item) => ({
        file: item.file,
        relativePath: item.relativePath.includes("/") ? item.relativePath : `${rootName}/${item.file.name}`,
      }));
      return { uploadType: "folder", entries: normalized, rootName };
    }
  }

  const droppedFiles = Array.from(dataTransfer.files ?? []);
  if (droppedFiles.length > 1) {
    return {
      uploadType: "folder",
      entries: droppedFiles.map((file) => {
        const webkitPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
        return {
          file,
          relativePath: webkitPath || `folder/${file.name}`,
        };
      }),
      rootName: "folder",
    };
  }

  if (droppedFiles.length === 1) {
    return {
      uploadType: "file",
      entries: [{ file: droppedFiles[0], relativePath: droppedFiles[0].name }],
    };
  }

  return { uploadType: "file", entries: [] };
}

function appendUploadFormData(formData: FormData, selected: SelectedFile) {
  if (selected.uploadType === "folder" && selected.rawFiles?.length) {
    formData.append("upload_type", "folder");
    formData.append(
      "relative_paths",
      JSON.stringify(selected.rawFiles.map((item) => item.relativePath)),
    );
    for (const item of selected.rawFiles) {
      formData.append("file", item.file);
    }
  } else if (selected.rawFile) {
    formData.append("upload_type", "file");
    formData.append("file", selected.rawFile);
  }
}

function useFileSelection(limit: number, sample: SelectedFile, allowFolder = true) {
  const { toast } = useApp();
  const [file, setFile] = useState<SelectedFile>(sample);
  const [progress, setProgress] = useState(100);
  const progressTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  useEffect(() => () => { if (progressTimer.current) clearInterval(progressTimer.current); }, []);
  useEffect(() => {
    const folderInput = folderInputRef.current;
    if (!folderInput) return;
    folderInput.setAttribute("webkitdirectory", "");
    folderInput.setAttribute("directory", "");
    folderInput.setAttribute("mozdirectory", "");
  }, []);

  function startProgress() {
    if (progressTimer.current) clearInterval(progressTimer.current);
    setProgress(0);
    let next = 0;
    progressTimer.current = setInterval(() => {
      next += 25;
      setProgress(next);
      if (next >= 100 && progressTimer.current) { clearInterval(progressTimer.current); progressTimer.current = null; }
    }, 140);
  }

  function selectFile(selected?: File) {
    if (!selected) return;
    if (selected.size > limit * 1024 * 1024) { toast(`File exceeds the ${limit} MB limit. Choose a smaller file.`); return; }
    setFile({
      name: selected.name,
      size: formatSize(selected.size),
      type: selected.name.split(".").pop()?.toUpperCase() || "FILE",
      rawFile: selected,
      uploadType: "file",
      totalBytes: selected.size,
      fileCount: 1,
    });
    startProgress();
  }

  function selectFolder(entries: FolderFileEntry[], fallbackFolderName = "folder") {
    if (!allowFolder) {
      toast("Sign in to upload an entire folder. Guests can upload a single file up to 50 MB.");
      return;
    }
    if (entries.length === 0) {
      toast("The selected folder contains no files.");
      return;
    }
    if (entries.length > MAX_FOLDER_FILES) {
      toast(`Folder exceeds the ${MAX_FOLDER_FILES.toLocaleString("en-US")} files limit.`);
      return;
    }
    const totalBytes = entries.reduce((sum, item) => sum + item.file.size, 0);
    if (totalBytes > MAX_FOLDER_UPLOAD_SIZE_MB * 1024 * 1024) {
      toast(`Folder exceeds the ${MAX_FOLDER_UPLOAD_SIZE_MB} MB limit. Choose a smaller folder.`);
      return;
    }
    const firstPath = entries[0]?.relativePath || "";
    const rootName = firstPath.includes("/") ? firstPath.split("/")[0] || fallbackFolderName : fallbackFolderName;
    const normalizedEntries = entries.map((item) => ({
      file: item.file,
      relativePath: item.relativePath.includes("/") ? item.relativePath : `${rootName}/${item.file.name}`,
    }));
    setFile({
      name: `${rootName} (${normalizedEntries.length} ${normalizedEntries.length === 1 ? "file" : "files"})`,
      size: formatSize(totalBytes),
      type: "FOLDER",
      uploadType: "folder",
      rawFiles: normalizedEntries,
      totalBytes,
      fileCount: normalizedEntries.length,
    });
    startProgress();
  }

  function selectFolderFromInput(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    const entries: FolderFileEntry[] = files.map((item) => {
      const webkitPath = (item as File & { webkitRelativePath?: string }).webkitRelativePath;
      return {
        file: item,
        relativePath: webkitPath && webkitPath.trim() ? webkitPath.replace(/^\/+/, "") : `folder/${item.name}`,
      };
    });
    selectFolder(entries);
  }

  async function handleDrop(dataTransfer: DataTransfer) {
    try {
      const dropped = await extractDroppedSelection(dataTransfer);
      if (dropped.entries.length === 0) {
        toast("The dropped folder contains no files.");
        return;
      }
      if (dropped.uploadType === "folder") {
        selectFolder(dropped.entries, dropped.rootName);
      } else {
        selectFile(dropped.entries[0]?.file);
      }
    } catch {
      toast("Unable to read the dropped folder. Use the Choose folder button instead.");
    }
  }

  const hasSelection = file.uploadType === "folder" ? Boolean(file.rawFiles?.length) : Boolean(file.rawFile);
  const input = <input ref={inputRef} type="file" className="sharing-hidden-input" aria-label="Choose a file from your device" onChange={event => { selectFile(event.target.files?.[0]); event.target.value = ""; }} />;
  const folderInput = <input ref={folderInputRef} type="file" multiple className="sharing-hidden-input" aria-label="Choose a folder from your device" onChange={event => { selectFolderFromInput(event.target.files); event.target.value = ""; }} />;
  return { file, setFile, progress, hasSelection, selectFile, selectFolder, handleDrop, inputRef, folderInputRef, input, folderInput };
}

export function UploadScreen() {
  const { addFile, toast, user } = useApp();
  const router = useRouter();
  const [source, setSource] = useState<"file" | "link">("file");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [dragging, setDragging] = useState(false);
  const uploadLimitMb = user ? MAX_ACCOUNT_UPLOAD_SIZE_MB : MAX_GUEST_UPLOAD_SIZE_MB;
  const selection = useFileSelection(uploadLimitMb, guestExample, Boolean(user));

  async function createLink() {
    setError("");
    if (source === "link") {
      setError("The backend currently accepts file uploads only. Creating a link from a URL is not supported.");
      return;
    }
    if (!selection.hasSelection) {
      setError(user ? "Choose a file or folder from your device before creating a link." : "Choose a file from your device before creating a link.");
      return;
    }
    if (!user && selection.file.uploadType === "folder") {
      setError("Sign in to upload a folder. Guest uploads support a single file up to 50 MB.");
      return;
    }
    if (selection.progress < 100) return;
    setPending(true);
    try {
      const formData = new FormData();
      if (user) {
        appendUploadFormData(formData, selection.file);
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
        toast(selection.file.uploadType === "folder" ? "Folder compressed and link created." : "File uploaded and link created.");
        router.push(`/share?file=${encodeURIComponent(created.id)}`);
      } else {
        formData.append("file", selection.file.rawFile!);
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
        toast("Guest file uploaded. The link is valid for 24 hours.");
        router.push(`/share?file=${encodeURIComponent(id)}&guest=1`);
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to upload the file or create a link.");
    } finally {
      setPending(false);
    }
  }

  return <main className="sharing-guest-page">
    <header className="sharing-guest-heading"><p className="sharing-eyebrow">NO ACCOUNT REQUIRED</p><h1>Share files in seconds</h1><p>Upload a file or paste a link. Get a shareable URL and QR code.</p></header>
    <div className="sharing-guest-grid">
      <Panel className="sharing-upload-panel">
        <div className="sharing-source-tabs" role="tablist" aria-label="Sharing source">
          <Button role="tab" aria-selected={source === "file"} variant={source === "file" ? "primary" : "secondary"} onClick={() => { setSource("file"); setError(""); }}><SharingAsset node="5-3" name="IconUpload" />Upload a file</Button>
          <Button role="tab" aria-selected={source === "link"} variant={source === "link" ? "primary" : "secondary"} onClick={() => { setSource("link"); setError(""); }}><SharingAsset node="5-3" name="IconLink" />Enter a URL</Button>
        </div>
        {source === "file" ? <>
          <div className={`sharing-dropzone${dragging ? " is-dragging" : ""}`} onDragOver={event => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={event => { event.preventDefault(); setDragging(false); void selection.handleDrop(event.dataTransfer); }}>
            <SharingAsset node="5-3" name="IconUpload1" /><h2>{user ? "Drag and drop a file or folder here" : "Drag and drop a file here"}</h2><p>{user ? `or choose from your device · up to ${uploadLimitMb} MB / file or ${MAX_FOLDER_UPLOAD_SIZE_MB} MB / folder` : `or choose from your device · up to ${uploadLimitMb} MB`}</p><div className="sharing-dropzone-actions"><Button variant="secondary" onClick={() => selection.inputRef.current?.click()}>Choose file</Button>{user && <Button variant="secondary" onClick={() => selection.folderInputRef.current?.click()}>Choose folder</Button>}</div>
          </div>
          {selection.input}{selection.folderInput}<FileCard file={selection.file} progress={selection.progress} status={selection.progress < 100 ? `Preparing preview · ${selection.progress}%` : selection.file.uploadType === "folder" ? `Folder selected · Will be zipped on upload · ${MAX_FOLDER_UPLOAD_SIZE_MB} MB maximum` : `${selection.file.demo ? "Choose a file from your device" : "Selected from your device"} · ${uploadLimitMb} MB maximum`} />
        </> : <div className="sharing-link-intro"><SharingAsset node="5-3" name="IconLink" /><h2>Share any link</h2><p>Paste a link to a document, folder, or website you want to share.</p></div>}
        {source === "link" && <p className="sharing-small-text">The backend currently supports file uploads only. Creating a link from a URL is not available.</p>}
        {error && <p role="alert" id="sharing-url-error" className="sharing-error">{error}</p>}
        <Button onClick={createLink} disabled={pending || selection.progress < 100} className="sharing-full-button"><SharingAsset node="5-3" name="IconLink1" />{pending ? "Uploading…" : "Create share link"}</Button>
        <p className="sharing-small-text">Sign in to set a password, customize expiration, and manage links.</p>
      </Panel>
      <Panel className="sharing-benefits-panel"><Badge>MORE CONTROL</Badge><h2>Bigger files. <br />Smarter sharing.</h2>
        <ul>{["Guests: upload up to 50 MB per file, links expire after 24 hours", "Accounts: upload files up to 100 MB each", "Accounts: passwords and download limits", "Manage links when signed in"].map(item => <li key={item}><SharingAsset node="5-3" name="IconCheck" /><span>{item}</span></li>)}</ul>
        <Button href="/register" className="sharing-full-button">Create an account</Button>
      </Panel>
    </div>
    <p className="sharing-demo-note">{user ? "Your file will be uploaded to the server when you create a link." : "Guests can upload files up to 50 MB; links expire automatically after 24 hours."}</p>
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
  const selection = useFileSelection(uploadLimitMb, registeredExample, true);
  const setSelectedFile = selection.setFile;
  const [settings, setSettings] = useState<ShareSettings>(defaultSettings);
  const [showPassword, setShowPassword] = useState(false);
  const [dragging, setDragging] = useState(false);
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
        if (active)         setTeamsError(requestError instanceof Error ? requestError.message : "Unable to load teams.");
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
      setError("The backend does not support editing existing links. Create a new link with your preferred settings.");
      return;
    }
    if (selection.progress < 100) return;
    if (!selection.hasSelection) { setError("Choose a file or folder from your device before creating a link."); return; }
    if (settings.mode === "team" && !selectedGroup) { setError("Select an existing team or create one from Team Management."); return; }
    if (settings.mode === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(settings.email)) { setError("Enter a valid recipient email address."); return; }
    if (settings.passwordEnabled && settings.password.length < 6) { setError("Password must be at least 6 characters."); return; }
    if (settings.passwordEnabled && settings.mode === "private") { setError("The backend does not support combining private access and password protection on the same link."); return; }
    if (settings.expiryMode === "time" && (!settings.expiry || new Date(expiryTimestamp(settings.expiry)).getTime() <= Date.now())) { setError("The expiration time must be in the future."); return; }
    if (settings.expiryMode === "access_count" && (!Number.isSafeInteger(settings.maxDownloads) || settings.maxDownloads < 1 || settings.maxDownloads > 1000000)) { setError("The download limit must be a whole number between 1 and 1,000,000."); return; }
    const slug = settings.slug.trim().split("/").filter(Boolean).pop() || "";
    if (slug && !/^[a-zA-Z0-9_-]+$/.test(slug)) { setError("The link path can contain only letters, numbers, hyphens, and underscores."); return; }
    if (slug.length > 64) { setError("The custom path can be up to 64 characters."); return; }
    setPending(true);
    try {
      const uploadData = new FormData();
      appendUploadFormData(uploadData, selection.file);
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
      toast("File uploaded and link created.");
      router.push(settings.mode === "team" ? "/teams" : `/share?file=${encodeURIComponent(created.id)}`);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to upload the file or create a link.");
    } finally {
      setPending(false);
    }
  }
  const recipientLabel = settings.mode === "team" ? selectedGroup?.name || "Team unavailable" : settings.mode === "email" ? settings.email || "No email entered" : settings.mode === "private" ? "Only you" : "Anyone with the link";

  const selectedFileBytes = selection.file.totalBytes ?? selection.file.rawFile?.size;
  const isFolderSelection = selection.file.uploadType === "folder";
  return <WorkspaceShell active="create" uploadFileSize={selectedFileBytes === undefined ? undefined : { bytes: selectedFileBytes, label: selection.file.size, limitMb: isFolderSelection ? MAX_FOLDER_UPLOAD_SIZE_MB : uploadLimitMb, unitLabel: isFolderSelection ? "folder" : "file" }}><div className="sharing-create-page">
    <header className="sharing-create-heading"><div><h1>{editingId ? "Edit share link" : "Create a share link"}</h1><p>Choose a file or folder, set access permissions, and share it your way.</p></div><Button onClick={resetForm}><SharingAsset node="5-11" name="IconPlus1" />Create new link</Button></header>
    <div className="sharing-create-grid">
      <Panel className="sharing-security-panel">
        <div
          className={`sharing-create-dropzone${dragging ? " is-dragging" : ""}`}
          onDragOver={event => { event.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={event => { event.preventDefault(); setDragging(false); void selection.handleDrop(event.dataTransfer); }}
        >
          <FileCard file={selection.file} node="5-11" progress={selection.progress} status={selection.progress < 100 ? `Preparing · ${selection.progress}%` : isFolderSelection ? `Folder selected · Will be zipped on upload · ${MAX_FOLDER_UPLOAD_SIZE_MB} MB maximum` : `${selection.file.demo ? "Choose a file or folder from your device" : "Selected from your device"} · ${uploadLimitMb} MB maximum`} />
        </div>
        <div className="sharing-upload-options"><button type="button" onClick={() => selection.inputRef.current?.click()}>↑ Choose file</button><button type="button" onClick={() => selection.folderInputRef.current?.click()}>↑ Choose folder</button><span>Up to {uploadLimitMb} MB / file · {MAX_FOLDER_UPLOAD_SIZE_MB} MB / folder</span>{selection.input}{selection.folderInput}</div>
        <h2>Who can access it?</h2><div className="sharing-access-modes" aria-label="Access permissions">
          {([{ mode: "public", label: "Public", icon: "IconGlobe" }, { mode: "private", label: "Private", icon: "IconLock" }, { mode: "email", label: "Email", icon: "IconMail" }, { mode: "team", label: "Team", icon: "IconTeam1" }] as const).map(item => <Button key={item.mode} variant={settings.mode === item.mode ? "primary" : "secondary"} aria-pressed={settings.mode === item.mode} onClick={() => change("mode", item.mode)}><SharingAsset node="5-11" name={item.icon} />{item.label}</Button>)}
        </div>
        {teamsError && <p className="sharing-error" role="alert">{teamsError}</p>}
        <div className="sharing-fields-row"><label className="sharing-field-label">Team with access<select value={selectedGroup?.id || ""} disabled={settings.mode !== "team"} onChange={event => { const chosen = accountTeams.find(team => team.id === event.target.value); if (chosen) setSettings(current => ({ ...current, team: chosen.name, teamId: chosen.id })); }}>{!selectedGroup && <option value="">{teamsLoading ? "Loading teams…" : "Select a team"}</option>}{accountTeams.map(team => <option key={team.id} value={team.id}>{team.name}</option>)}</select></label><Field label="Invitee email (for email access)" type="email" disabled={settings.mode !== "email"} value={settings.email} placeholder="Enter recipient email" onChange={event => change("email", event.target.value)} /></div>
        {settings.mode === "team" && accountTeams.length === 0 && !teamsError && <p className="sharing-small-text">{teamsLoading ? "Loading teams…" : <>You don&apos;t have a team yet. <Link href="/teams">Create or join one in Team Management.</Link></>}</p>}
        <div className="sharing-password-heading"><SharingAsset node="5-11" name="IconLock1" /><span>Password protection</span><button className={`sharing-status-toggle${settings.passwordEnabled ? " is-on" : ""}`} aria-pressed={settings.passwordEnabled} onClick={() => change("passwordEnabled", !settings.passwordEnabled)}>{settings.passwordEnabled ? "On" : "Off"}</button></div>
        <label className="sharing-field-label">Access password<div className="sharing-password-input"><input type={showPassword ? "text" : "password"} value={settings.password} disabled={!settings.passwordEnabled} onChange={event => change("password", event.target.value)} minLength={6} autoComplete="new-password" /><button aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword(value => !value)}><SharingAsset node="5-11" name="IconEye" /></button></div></label>
        <div className="sharing-divider" /><label className="sharing-field-label">Expiration rule<select value={settings.expiryMode} onChange={event => change("expiryMode", event.target.value as ShareSettings["expiryMode"])}><option value="none">No expiration</option><option value="time">By date and time</option><option value="access_count">By download count</option></select></label>
        {settings.expiryMode === "time" && <Field label="Expires at" type="datetime-local" value={settings.expiry} onChange={event => change("expiry", event.target.value)} />}
        {settings.expiryMode === "access_count" && <Field label="Maximum downloads" type="number" min={1} max={1000000} value={settings.maxDownloads} onChange={event => change("maxDownloads", Number(event.target.value) || 1)} />}
        <Field className="sharing-custom-path" label="Custom link path" value={settings.slug} onChange={event => change("slug", event.target.value)} placeholder="brand-kit" aria-describedby="sharing-custom-hint" />
        <p className="sharing-small-text" id="sharing-custom-hint">The link becomes unavailable when any configured limit is reached.</p>
        {error && <p className="sharing-error" role="alert">{error}</p>}
      </Panel>
      <Panel className="sharing-summary-panel"><h2>Sharing summary</h2><dl>{[["File", selection.file.name], ["Size", selection.file.size || "Not selected"], ["Recipients", recipientLabel], ["Protection", settings.passwordEnabled ? "Password protected" : "No password"], ["Expiration", settings.expiryMode === "time" ? dateLabel(settings.expiry, true) : "No expiration"], ["Limit", settings.expiryMode === "access_count" ? `${settings.maxDownloads} downloads` : "No limit"]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><div className="sharing-divider" /><Button className="sharing-full-button" onClick={submit} disabled={pending || selection.progress < 100}><SharingAsset node="5-11" name="IconLink" />{pending ? "Creating link…" : editingId ? "Save changes" : "Create share link"}</Button><Button href="/dashboard" variant="ghost" className="sharing-full-button">Cancel</Button><p>To change an existing link&apos;s permissions, create a new link.</p></Panel>
    </div><p className="sharing-demo-note">Links are created on the backend. The backend doesn&apos;t currently support editing an existing link&apos;s settings.</p>
  </div></WorkspaceShell>;
}

export function ShareScreen({ team: isTeamScreen = false }: { team?: boolean }) {
  const { files, toast } = useApp();
  const params = useSearchParams();
  const team = isTeamScreen || params.has("team");
  const teamId = params.get("team") || "design";
  const teams = useSavedTeams();
  const group = teams.find(item => item.id === teamId);
  const teamName = group?.name || "Team workspace";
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
      ? buildShareUrl(id, file.sharePath, window.location.origin)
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
        setQrError("Unable to generate the QR code. Try reloading the page.");
        setLink(shareLink);
      });
    return () => { alive = false; };
  }, [id, team, teamId, shareGroupUnavailable, file?.sharePath]);
  async function copyLink() {
    if (shareGroupUnavailable || !link) return;
    try { await navigator.clipboard.writeText(link); setCopied(true); toast("Share link copied."); }
    catch { toast("Couldn't copy automatically. Select and copy the link instead."); }
  }
  async function shareLink() {
    if (shareGroupUnavailable || !link) return;
    if (navigator.share) { try { await navigator.share({ title: team ? teamName : file?.name || "xFile", url: link }); } catch (error) { if (error instanceof Error && error.name !== "AbortError") await copyLink(); } }
    else await copyLink();
  }
  const selected = file || (guest ? guestExample : registeredExample);
  const accessLabel = guest || settings?.mode === "public" || (!settings && file?.access === "public") ? "Public sharing" : settings?.mode === "team" ? fileGroup?.name || settings.team : settings?.mode === "email" || file?.access === "email" ? "Email-restricted sharing" : settings?.mode === "private" || file?.access === "private" ? "Only you" : "Design Team";
  const passwordEnabled = settings?.passwordEnabled ?? (file ? file.access === "password" : !guest);
  const status = team ? "Team workspace" : `${accessLabel}${passwordEnabled ? " · Password protected" : ""}`;

  if (shareGroupUnavailable) return <main className="sharing-success-stage"><Panel className="sharing-success-panel"><SuccessIcon node={node} locked /><h1>Team unavailable</h1><p className="sharing-success-description">This team workspace was deleted or does not exist in this preview.</p><Button href="/teams" className="sharing-full-button">Back to Team Management</Button></Panel></main>;

  return <main className={`sharing-success-stage${guest ? " sharing-success-guest" : team ? " sharing-success-team" : ""}`}><Panel className="sharing-success-panel">
    <SuccessIcon node={node} /><h1>Your link is ready!</h1><p className="sharing-success-description">{team ? "Invite teammates with the link or QR code." : "Share your file with a link or QR code."}</p>
    <FileCard file={team ? { name: teamName, size: `${group?.members.length || 0} members`, type: "TEAM" } : selected} node={node} status={status} />
    <div className="sharing-qr-box">{qr?.link === link ? <img className="sharing-dynamic-qr" src={qr.dataUrl} alt="QR code for the share link" width={196} height={196} /> : qrError ? <p role="alert">{qrError}</p> : <p>Generating QR code…</p>}</div>
    <div className="sharing-link-box"><SharingAsset node={node} name="IconLink" /><a href={link || "#"} target="_blank" rel="noreferrer">{link || buildShareUrl(id, file?.sharePath, "")}</a><button onClick={copyLink} aria-label="Copy share link" disabled={!link}><SharingAsset node={node} name="IconCopy" /></button></div>
    <p className="sharing-expiry">{team ? "Team workspace" : guest ? "No account required · Up to 50 MB · Expires after 24 hours" : `${file?.expiresAt ? `Expires ${dateLabel(file.expiresAt)}` : "No expiration"}${file?.maxAccessCount ? ` · Up to ${file.maxAccessCount} downloads` : ""}`}</p>
    <div className="sharing-success-buttons"><Button onClick={copyLink} disabled={!link}><SharingAsset node={node} name="IconCopy1" />{copied ? "Copied" : "Copy link"}</Button><Button variant="secondary" onClick={shareLink} disabled={!link}><SharingAsset node={node} name="IconArrow" />Share</Button></div>
    <Button variant="ghost" className="sharing-full-button" href={team ? "/teams" : guest ? "/upload" : "/dashboard"}>{team ? "Back to Team Management" : guest ? "Create another link" : "Back to Dashboard"}</Button>
  </Panel></main>;
}

function isBackendSharePath(path: string) {
  const normalized = decodePathSegments(path);
  return /^\d+\/files\/[^/]+$/.test(normalized) || /^(?:guess|guest)\/files\/[^/]+$/i.test(normalized);
}

function BackendRecipientScreen({ path, id }: { path: string; id: string }) {
  const { user } = useApp();
  const [link, setLink] = useState<BackendLink | null>(null);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const validPath = isBackendSharePath(path);
  const encodedApiPath = `/${encodePathSegments(path)}`;
  useEffect(() => {
    let active = true;
    if (!validPath) return () => { active = false; };
    apiRequest<BackendLink>(encodedApiPath).then(result => {
      if (active) setLink(result);
    }).catch(requestError => {
      if (active) setError(requestError instanceof Error ? requestError.message : "Unable to load link details.");
    });
    return () => { active = false; };
  }, [encodedApiPath, validPath]);

  async function download() {
    setError("");
    setPending(true);
    try {
      const blob = await downloadSharedFile(encodedApiPath, password || undefined);
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = link?.file.original_name || "xfile-download";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Unable to download the file.");
    } finally {
      setPending(false);
    }
  }

  const shareFile = link ? toDemoFile(link) : null;
  const loginRequired = !!link && (link.access_mode === "private" || !!link.allowed_emails?.length || !!link.teams?.length) && !user;
  const visibleError = validPath ? error : "Invalid share link.";

  return <main className="sharing-success-stage"><Panel className="sharing-success-panel sharing-recipient-panel">
    <SuccessIcon node="5-12" locked={!!visibleError || loginRequired} />
    <h1>{visibleError ? "Unable to open link" : link ? "A file has been shared with you" : "Loading link…"}</h1>
    <p className="sharing-success-description">{visibleError || (link ? "The server verifies file details and access permissions." : "Loading sharing details…")}</p>
    {shareFile && <FileCard file={shareFile} node="5-12" status={link?.access_mode === "private" ? "Private" : link?.access_mode === "password" ? "Password protected" : "Shared with xFile"} />}
    {link && !loginRequired && link.access_mode === "password" && <Field label="Access password" type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete="current-password" />}
    {loginRequired && <Button href={`/login?next=${encodeURIComponent(buildShareUrl(id, path, ""))}`} className="sharing-full-button">Sign in to access</Button>}
    {link && !loginRequired && <Button onClick={download} disabled={pending} className="sharing-full-button">{pending ? "Downloading…" : "Download file"}</Button>}
    {visibleError && <p className="sharing-error" role="alert">{visibleError}</p>}
    {link && <p className="sharing-expiry">{link.expires_at ? `Expires ${dateLabel(link.expires_at)}` : "No expiration"}{link.max_access_count ? ` · Up to ${link.max_access_count} downloads` : ""}</p>}
    <Link className="sharing-text-link" href="/">Share your files with xFile</Link>
  </Panel></main>;
}

export function RecipientScreen({ id, initialPath }: { id: string; initialPath?: string }) {
  const params = useSearchParams();
  const path = params.get("path") || initialPath;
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
    if (passwordRequired && password !== (settings?.password || "demo12345678")) { setError("Incorrect password. Please try again."); return; }
    if (emailRequired && email.trim().toLowerCase() !== (settings?.email || "alex@example.com").trim().toLowerCase()) { setError("This email is not on the invitation list."); return; }
    setUnlocked(true);
  }
  function downloadDemo() {
    if (!file) return;
    if (settings && file.downloads >= settings.maxDownloads) { toast("This link has reached its download limit."); return; }
    updateFile(file.id, { downloads: file.downloads + 1 });
    toast("A download was simulated. This UI preview does not store the file contents.");
  }

  return <main className="sharing-success-stage"><Panel className="sharing-success-panel sharing-recipient-panel">
    <SuccessIcon node="5-12" locked={disabled || locked} /><h1>{team ? group ? `Join ${group.name}` : "Team unavailable" : disabled ? "Link unavailable" : locked ? "File protected" : "A file has been shared with you"}</h1>
    <p className="sharing-success-description">{team ? group ? "Share files and collaborate in your team workspace." : "This team workspace has been deleted." : expired ? "This link has expired." : limitReached ? "This link has reached its access limit." : accessGroupUnavailable ? "The team granted access is no longer available." : disabled ? "The owner has disabled this link." : teamDenied ? "Your account is not a member of the team with access." : "Open the file or save the link to access it later."}</p>
    {team ? group && <><FileCard file={{ name: group.name, size: `${group.members.length} members`, type: "TEAM" }} node="14-56" status="Team workspace" />{!user || canOpenGroup ? <Button href={canOpenGroup ? "/teams" : `/login?next=${encodeURIComponent(`/g/${id}?team=${teamId}`)}`} className="sharing-full-button">{canOpenGroup ? "Open team workspace" : "Sign in to join"}</Button> : <p className="sharing-small-text">Your account has not been invited to this team. Contact the team owner for access.</p>}</> : !file ? <><p className="sharing-small-text">Preview links are only available in the browser where they were created. Create a new link to try the interface.</p><Button href="/upload">Create a share link</Button></> : <>
      <FileCard file={file} node="5-12" status={file.type === "LINK" ? "Shared with xFile" : `${file.type} · Shared with xFile`} />
      {!disabled && (privateRequired ? <Button href={teamDenied ? "/teams" : `/login?next=${encodeURIComponent(`/g/${id}`)}`} className="sharing-full-button">{teamDenied ? "Back to Team Management" : "Sign in to access"}</Button> : locked ? <form className="sharing-unlock-form" onSubmit={event => { event.preventDefault(); unlock(); }}>
        {passwordRequired && <Field label="Access password" type="password" value={password} onChange={event => setPassword(event.target.value)} placeholder="Enter password" autoComplete="current-password" required />}
        {emailRequired && <Field label="Invited email" type="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" required />}
        {error && <p className="sharing-error" role="alert">{error}</p>}<Button type="submit" className="sharing-full-button">Open file</Button><p className="sharing-small-text">Access checks are simulated in this UI preview. {passwordRequired && !settings ? "Sample password: demo12345678." : ""} {emailRequired && !settings ? "Sample email: alex@example.com." : ""}</p>
      </form> : <><div className="sharing-recipient-details"><span>Expires</span><strong>{dateLabel(file.expiresAt)}</strong></div>{file.url && validUrl(file.url) ? <a className="sharing-external-link" href={file.url} target="_blank" rel="noreferrer">Open source link ↗</a> : <Button onClick={downloadDemo} className="sharing-full-button">Download file · {file.size}</Button>}<p className="sharing-demo-note">UI preview · File contents are not stored on the server.</p></>)}
    </>}
    <Link className="sharing-text-link" href="/">Share your files with xFile</Link>
  </Panel></main>;
}
