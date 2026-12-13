"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useId, useState } from "react";
import { useApp } from "./app-provider";
import { MAX_ACCOUNT_UPLOAD_SIZE_MB, MAX_GUEST_UPLOAD_SIZE_MB } from "@/lib/upload-limits";

export type IconName = "file" | "arrow" | "check" | "link" | "copy" | "upload" | "lock" | "team" | "eye" | "plus" | "close" | "home" | "chart" | "settings" | "bell" | "search" | "sun" | "moon" | "logout" | "chevron" | "more" | "download" | "trash";
const homeIcons: Record<string, string> = { file: "imgIconFile1", arrow: "imgIconArrow", check: "imgIconCheck", link: "imgIconLink", copy: "imgIconCopy", upload: "imgIconUpload", lock: "imgIconLock", team: "imgIconTeam" };
const workspaceIcons: Record<string, string> = { home: "imgIconGrid", plus: "imgIconPlus", chart: "imgIconChart", settings: "imgIconSettings", bell: "imgIconBell", search: "imgIconSearch" };
export function Icon({ name, size = 20, className = "" }: { name: IconName; size?: number; className?: string }) {
  if (name === "sun" || name === "moon") return <span className={`utility-symbol ${className}`} aria-hidden="true">{name === "sun" ? "☀" : "☾"}</span>;
  let src = `/assets/home/${homeIcons[name] || "imgIconFile1"}.svg`;
  if (workspaceIcons[name]) src = `/assets/workspace/5-10/${workspaceIcons[name]}.svg`;
  if (name === "eye") src = "/assets/auth/5-4/imgIconEye.svg";
  if (name === "close") return <span className={`utility-symbol ${className}`} aria-hidden="true">×</span>;
  if (name === "chevron") return <span className={`utility-symbol ${className}`} aria-hidden="true">⌄</span>;
  if (name === "more") return <span className={`utility-symbol ${className}`} aria-hidden="true">···</span>;
  const tone = name === "check" ? "green" : ["upload", "team"].includes(name) ? "cyan" : homeIcons[name] ? "primary" : "neutral";
  return <span className={`icon ${className}`} style={{ minWidth: size }} aria-hidden="true"><img className={`theme-icon theme-icon-${tone}`} src={src} alt="" /></span>;
}
type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { href?: string; variant?: "primary" | "secondary" | "ghost" | "danger"; children: React.ReactNode };
export function Button({ href, variant = "primary", className = "", children, ...props }: ButtonProps) {
  const classes = `button button-${variant} ${className}`;
  if (href) return <Link href={href} className={classes} aria-label={props["aria-label"]}>{children}</Link>;
  return <button className={classes} type="button" {...props}>{children}</button>;
}
export function Panel({ children, className = "", ...props }: React.HTMLAttributes<HTMLDivElement>) { return <div className={`panel ${className}`} {...props}>{children}</div>; }
export function Badge({ children, className = "", tone = "cyan" }: React.HTMLAttributes<HTMLSpanElement> & { tone?: "cyan" | "green" | "primary" | "red" }) { return <span className={`badge badge-${tone} ${className}`}>{children}</span>; }
export function Field({ label, error, hint, className = "", id, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string; hint?: string }) {
  const generated = useId(); const fieldId = id || generated;
  return <div className={`field ${className}`}><label htmlFor={fieldId}>{label}</label><input id={fieldId} className={`input ${error ? "input-error" : ""}`} aria-invalid={!!error} aria-describedby={error || hint ? `${fieldId}-hint` : undefined} {...props} />{(error || hint) && <p id={`${fieldId}-hint`} className={error ? "field-error" : "field-hint"}>{error || hint}</p>}</div>;
}
export function PageHeading({ eyebrow, title, description, children }: { eyebrow?: string; title: string; description?: string; children?: React.ReactNode }) {
  return <div className="page-heading">{eyebrow && <p className="eyebrow">{eyebrow}</p>}<div className="page-heading-row"><div><h1>{title}</h1>{description && <p className="muted">{description}</p>}</div>{children}</div></div>;
}
const workspaceRoutes = ["/dashboard", "/create", "/analytics", "/teams", "/team-share", "/settings", "/notifications", "/ui-states"];
export function Background() {
  const pathname = usePathname(); const home = pathname === "/";
  const isWorkspace = workspaceRoutes.some((route) => pathname.startsWith(route));
  return <div className={`ambient ${home ? "ambient-home" : ""} ${isWorkspace ? "ambient-workspace" : ""}`} aria-hidden="true">
    <img className="ambient-violet" src="/assets/home/imgGlassAmbientViolet.svg" alt="" />
    <img className="ambient-cyan" src="/assets/home/imgGlassAmbientCyan.svg" alt="" />
    <img className="ambient-indigo" src="/assets/home/imgGlassAmbientIndigo.svg" alt="" />
  </div>;
}
export function Brand() {
  return <Link href="/" className="brand" aria-label="xFile – Home"><span className="brand-mark"><img className="theme-icon theme-icon-ink" alt="" src="/assets/home/imgIconFile.svg" /></span><span>xFile</span></Link>;
}
export function ThemeToggle() {
  const { theme, setTheme } = useApp();
  return <button className="icon-button theme-toggle" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"} title={theme === "dark" ? "Light theme" : "Dark theme"}><Icon name={theme === "dark" ? "sun" : "moon"} /></button>;
}
export function Navigation() {
  const pathname = usePathname(); const { user } = useApp();
  if (workspaceRoutes.some((route) => pathname.startsWith(route))) return null;
  return <header className="public-nav"><Brand /><div className="nav-spacer" /><nav aria-label="Main navigation"><Button href={user ? "/settings" : "/login"} variant="ghost">{user ? user.name : "Sign in"}</Button><Button href={user ? "/dashboard" : "/register"}>{user ? "Dashboard" : "Register"}</Button></nav><ThemeToggle /></header>;
}
const navItems: { key: string; label: string; icon: IconName }[] = [
  { key: "dashboard", label: "Dashboard", icon: "home" }, { key: "create", label: "Create link", icon: "plus" }, { key: "analytics", label: "Analytics", icon: "chart" }, { key: "teams", label: "Teams", icon: "team" }, { key: "notifications", label: "Notifications", icon: "bell" }, { key: "settings", label: "Settings", icon: "settings" },
];
export function WorkspaceShell({ children, active, uploadFileSize }: { children: React.ReactNode; active: string; uploadFileSize?: { bytes: number; label: string; limitMb?: number; unitLabel?: string } }) {
  const { user, signOut, toast, unreadNotificationCount } = useApp(); const router = useRouter(); const [open, setOpen] = useState(false);
  const screen = ({ dashboard: "5-10", analytics: "5-13", teams: "5-14", settings: "5-15", notifications: "5-16" } as Record<string, string>)[active] || "5-10";
  const uploadLimitMb = uploadFileSize?.limitMb ?? (user ? MAX_ACCOUNT_UPLOAD_SIZE_MB : MAX_GUEST_UPLOAD_SIZE_MB);
  const uploadUnitLabel = uploadFileSize?.unitLabel ?? "file";
  const uploadLimitBytes = uploadLimitMb * 1024 * 1024;
  const uploadPercentage = uploadFileSize ? Math.min(uploadFileSize.bytes / uploadLimitBytes * 100, 100) : 0;
  function sidebarAsset(item: (typeof navItems)[number]) {
    const iconName = item.icon === "home" ? "Grid" : item.icon[0].toUpperCase() + item.icon.slice(1);
    if (active === "create") return `/assets/sharing/5-11-imgIcon${iconName}.svg`;
    return `/assets/workspace/${screen}/imgIcon${iconName}.svg`;
  }
  return <div className="workspace-shell">
    <button className="mobile-menu icon-button" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(!open)}>☰</button>
    {open && <button className="sidebar-scrim" aria-label="Close menu" onClick={() => setOpen(false)} />}
    <aside className={`sidebar ${open ? "sidebar-open" : ""}`}><Brand /><nav aria-label="Workspace">{navItems.map((item) => <Link key={item.key} href={`/${item.key}`} onClick={() => setOpen(false)} className={`sidebar-link ${active === item.key ? "sidebar-link-active" : ""}`} aria-current={active === item.key ? "page" : undefined}><img className={`sidebar-icon theme-icon${active === item.key ? " theme-icon-primary" : ""}`} src={sidebarAsset(item)} alt="" /><span>{item.label}</span></Link>)}</nav>
      <div className="sidebar-bottom"><Panel className="storage-panel"><p>UPLOAD LIMIT</p><h3>{uploadLimitMb} MB <span>/ {uploadUnitLabel}</span></h3><div className="storage-track" role="progressbar" aria-label="Selected file size relative to upload limit" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(uploadPercentage)}><span style={{ width: `${uploadPercentage}%` }} /></div><p className="storage-caption">{uploadFileSize ? `${uploadFileSize.label} of ${uploadLimitMb} MB selected` : `Maximum ${uploadLimitMb} MB per ${uploadUnitLabel}`}</p></Panel><div className="sidebar-user"><span className="avatar">XF</span><div><strong>{user?.name || "Account"}</strong><small>Personal account</small></div><button className="icon-button" aria-label="Sign out" title="Sign out" onClick={() => { signOut(); toast("Signed out."); router.push("/"); }}>↪</button></div></div>
    </aside>
    <div className="workspace-main"><header className="workspace-topbar"><p>Personal workspace</p><div className="workspace-topbar-actions"><ThemeToggle /><Link href="/notifications" className="icon-button" aria-label={unreadNotificationCount > 0 ? `Notifications (${unreadNotificationCount} unread)` : "Notifications"}><Icon name="bell" />{unreadNotificationCount > 0 && <span className="notification-dot" />}</Link><Link href="/settings" className="workspace-account">{user?.name || "Alex Morgan"}</Link></div></header><main className="workspace-content">{children}</main></div>
  </div>;
}
