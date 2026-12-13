"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { buildShareUrl } from "@/lib/share-url";
import { useApp } from "./app-provider";
import { Badge, Button, Panel } from "./ui";

const subscribeOrigin = () => () => {};

export function HomeScreen() {
  const { toast, files } = useApp();
  const origin = useSyncExternalStore(
    subscribeOrigin,
    () => window.location.origin,
    () => "",
  );
  const latestFile = files[0];
  const sharePath = latestFile
    ? buildShareUrl(latestFile.id, latestFile.sharePath, "")
    : "/g/example.pdf";
  const fullShareUrl = origin ? `${origin}${sharePath}` : sharePath;
  const asset = (name: string) => <img className={`theme-icon theme-icon-${name === "imgIconCheck" ? "green" : ["imgIconUpload", "imgIconTeam"].includes(name) ? "cyan" : "primary"}`} src={`/assets/home/${name}.svg`} alt="" />;
  async function copy() {
    try { await navigator.clipboard.writeText(fullShareUrl); toast("Share link copied."); }
    catch { toast(`Copy this link: ${fullShareUrl}`); }
  }
  return <main className="home-screen">
    <section className="hero">
      <div className="hero-message"><Badge className="hero-badge">SHARE BEYOND DISTANCE</Badge><h1>Your files.<br />Connected everywhere.</h1><p className="hero-description">Send a file. Share a link.<br />Fast, private, and always in your control.</p><div className="hero-actions"><Button href="/upload">{asset("imgIconArrow")}Try it now</Button><Button href="/register" variant="secondary">Create an account</Button></div><p className="hero-note">No account required · Guest uploads up to 50 MB</p></div>
      <Panel className="sharing-preview"><h2>One link, every connection</h2><div className="preview-file"><span className="file-type">{asset("imgIconFile1")}</span><div><strong>{latestFile?.name || "example.pdf"}</strong><small>{latestFile ? `${latestFile.type} · ${latestFile.size} · Uploaded` : "PDF · Upload a file to see its size"}</small></div></div><div className="preview-status"><span className="status-check">{asset("imgIconCheck")}</span><div><h3>Ready to share</h3><p>You choose who can access it.</p></div></div><button className="preview-link" onClick={copy} aria-label="Copy share link">{asset("imgIconLink")}<span>{fullShareUrl}</span>{asset("imgIconCopy")}</button><div className="preview-badges"><Badge>Password protected</Badge><Badge tone="green">Expires in 7 days</Badge></div></Panel>
    </section>
    <section className="benefits" aria-label="xFile benefits">{[
      { icon: "imgIconUpload", title: "Get started in seconds", description: "Guests can upload files up to 50 MB. Account holders can upload up to 100 MB per file." },
      { icon: "imgIconLock", title: "Privacy on your terms", description: "Restrict recipients, set a password, and choose an expiration." },
      { icon: "imgIconTeam", title: "Share with your team", description: "Share files, manage member access, and track activity." },
    ].map((item) => <Panel key={item.title} className="benefit-card">{asset(item.icon)}<h3>{item.title}</h3><p>{item.description}</p></Panel>)}</section>
    <footer className="home-footer"><p>© 2026 xFile</p><Link href="/terms">Terms of Service</Link></footer>
  </main>;
}
