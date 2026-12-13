"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useApp } from "@/components/app-provider";
import { Button, Panel, WorkspaceShell } from "@/components/ui";
import { apiRequest, apiRequestFile } from "@/lib/api";
import { buildEncodedDownloadUrl, buildTeamShareUrl } from "@/lib/share-url";
import "@/styles/workspace.css";

type TeamRole = "owner" | "admin" | "member";
type TeamMember = {
  user_id: number;
  email: string;
  display_name: string;
  role: TeamRole;
  joined_at: string;
};
type TeamPendingInvitation = {
  id: number;
  user_id: number;
  email: string;
  display_name: string;
  role: TeamRole;
  created_at: string;
};
type Team = {
  id: number;
  name: string;
  owner_id: number;
  members: TeamMember[];
  pending_invitations?: TeamPendingInvitation[];
  created_at: string;
};
type TeamLink = {
  id: number;
  slug: string;
  access_mode: string;
  expiry_mode: string;
  expires_at: string | null;
  status: string;
  download_count: number;
  full_url: string;
  file: { id: number; original_name: string; size_bytes: string; mime_type: string };
  uploader: { id: number; username: string; display_name: string; email: string };
  shared_at: string;
};
type TeamQr = {
  team_id: number;
  link_id: number;
  slug: string;
  share_url: string;
  download_url: string;
  qr_code: string;
  expires_at: string | null;
};

function formatSize(bytes: number) {
  if (!Number.isFinite(bytes)) return "—";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(bytes / 1024 / 1024)} MB`;
}

function saveBlob(blob: Blob, filename: string) {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export function TeamsScreen() {
  const { accessToken, files, toast, user } = useApp();
  const [teams, setTeams] = useState<Team[]>([]);
  const [loadedUserId, setLoadedUserId] = useState<number | null>(null);
  const [teamId, setTeamId] = useState("");
  const [links, setLinks] = useState<TeamLink[]>([]);
  const [linksTeamId, setLinksTeamId] = useState<number | null>(null);
  const [teamNameEdit, setTeamNameEdit] = useState<{ teamId: number; value: string } | null>(null);
  const [newName, setNewName] = useState("");
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"member" | "admin">("member");
  const [shareLinkId, setShareLinkId] = useState("");
  const [shareExpiry, setShareExpiry] = useState("");
  const [qrContent, setQrContent] = useState("");
  const [qrPassword, setQrPassword] = useState("");
  const [qr, setQr] = useState<TeamQr | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [error, setError] = useState("");
  const [linksError, setLinksError] = useState<{ teamId: number; message: string } | null>(null);
  const [pending, setPending] = useState("");
  const inviteRef = useRef<HTMLInputElement>(null);
  const userTeams = loadedUserId === user?.id ? teams : [];
  const teamsLoading = !!user && loadedUserId !== user.id && !error;
  const team = userTeams.find(item => String(item.id) === teamId);
  const teamName = teamNameEdit && teamNameEdit.teamId === team?.id ? teamNameEdit.value : team?.name ?? "";
  const currentLinks = linksTeamId === team?.id ? links : [];
  const currentLinksError = linksError && linksError.teamId === team?.id ? linksError.message : "";
  const linksLoading = !!team && linksTeamId !== team.id && !currentLinksError;
  const activeQr = qr?.team_id === team?.id ? qr : null;
  const currentMember = team?.members.find(member => member.user_id === user?.id);
  const isOwner = team?.owner_id === user?.id;
  const isManager = isOwner || currentMember?.role === "admin";
  const availableFiles = files.filter(file =>
    /^\d+$/.test(file.id) && !currentLinks.some(link => link.id === Number(file.id)),
  );

  useEffect(() => {
    if (!user || !accessToken) return;
    let active = true;
    apiRequest<Team[]>("/teams").then(result => {
      if (!active) return;
      setTeams(result);
      setLoadedUserId(user.id);
      setTeamId(current => result.some(item => String(item.id) === current) ? current : String(result[0]?.id ?? ""));
      setError("");
    }).catch(requestError => {
      if (active) setError(errorMessage(requestError, "Unable to load teams."));
    });
    return () => { active = false; };
  }, [accessToken, user]);

  const selectedTeamId = team?.id;
  useEffect(() => {
    if (selectedTeamId === undefined || !accessToken) return;
    let active = true;
    apiRequest<TeamLink[]>(`/teams/${selectedTeamId}/links`).then(result => {
      if (!active) return;
      setLinks(result);
      setLinksTeamId(selectedTeamId);
      setLinksError(null);
    }).catch(requestError => {
      if (active) setLinksError({ teamId: selectedTeamId, message: errorMessage(requestError, "Unable to load team links.") });
    });
    return () => { active = false; };
  }, [accessToken, selectedTeamId]);

  function applyTeam(updated: Team) {
    setTeams(current => current.some(item => item.id === updated.id)
      ? current.map(item => item.id === updated.id ? updated : item)
      : [...current, updated]);
    if (user) setLoadedUserId(user.id);
    setTeamId(String(updated.id));
  }

  async function createTeam(event: FormEvent) {
    event.preventDefault();
    setPending("create");
    setError("");
    try {
      const created = await apiRequest<Team>("/teams", {
        method: "POST",
        body: JSON.stringify({ name: newName.trim() }),
      });
      applyTeam(created);
      setNewName("");
      setShowCreate(false);
      toast("Team created.");
    } catch (requestError) {
      setError(errorMessage(requestError, "Unable to create the team."));
    } finally {
      setPending("");
    }
  }

  async function inviteMember(event: FormEvent) {
    event.preventDefault();
    if (!team) return;
    setPending("invite");
    setError("");
    try {
      const updated = await apiRequest<Team>(`/teams/${team.id}/members`, {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), role: inviteRole }),
      });
      applyTeam(updated);
      setEmail("");
      toast("Invitation sent! They will join after accepting in Notifications.");
    } catch (requestError) {
      setError(errorMessage(requestError, "Unable to add the member."));
    } finally {
      setPending("");
    }
  }

  async function changeRole(member: TeamMember, role: "admin" | "member") {
    if (!team) return;
    setPending(`role-${member.user_id}`);
    setError("");
    try {
      const updated = await apiRequest<Team>(`/teams/${team.id}/members/${member.user_id}/role`, {
        method: "PATCH",
        body: JSON.stringify({ role }),
      });
      applyTeam(updated);
      toast("Member role updated.");
    } catch (requestError) {
      setError(errorMessage(requestError, "Unable to update the role."));
    } finally {
      setPending("");
    }
  }

  async function removeMember(member: TeamMember) {
    if (!team || !window.confirm(`Remove ${member.display_name} from the team?`)) return;
    setPending(`remove-${member.user_id}`);
    setError("");
    try {
      const updated = await apiRequest<Team>(`/teams/${team.id}/members/${member.user_id}`, { method: "DELETE" });
      if (member.user_id === user?.id) {
        const remaining = teams.filter(item => item.id !== team.id);
        setTeams(remaining);
        setTeamId(String(remaining[0]?.id ?? ""));
        toast("You left the team.");
      } else {
        applyTeam(updated);
        toast("Member removed.");
      }
    } catch (requestError) {
      setError(errorMessage(requestError, "Unable to remove the member."));
    } finally {
      setPending("");
    }
  }

  async function transferOwnership(userId: number) {
    if (!team || !window.confirm("Transfer ownership to this member?")) return;
    setPending("transfer");
    setError("");
    try {
      const updated = await apiRequest<Team>(`/teams/${team.id}/transfer-ownership`, {
        method: "POST",
        body: JSON.stringify({ new_owner_user_id: userId }),
      });
      applyTeam(updated);
      toast("Team ownership transferred.");
    } catch (requestError) {
      setError(errorMessage(requestError, "Unable to transfer ownership."));
    } finally {
      setPending("");
    }
  }

  async function renameTeam(event: FormEvent) {
    event.preventDefault();
    if (!team) return;
    setPending("rename");
    setError("");
    try {
      const updated = await apiRequest<Team>(`/teams/${team.id}`, {
        method: "PATCH",
        body: JSON.stringify({ name: teamName.trim() }),
      });
      applyTeam(updated);
      setTeamNameEdit(null);
      toast("Team renamed.");
    } catch (requestError) {
      setError(errorMessage(requestError, "Unable to rename the team."));
    } finally {
      setPending("");
    }
  }

  async function deleteTeam() {
    if (!team || !window.confirm(`Delete the "${team.name}" team?`)) return;
    setPending("delete");
    setError("");
    try {
      await apiRequest(`/teams/${team.id}`, { method: "DELETE" });
      const remaining = teams.filter(item => item.id !== team.id);
      setTeams(remaining);
      setTeamId(String(remaining[0]?.id ?? ""));
      toast("Team deleted.");
    } catch (requestError) {
      setError(errorMessage(requestError, "Unable to delete the team."));
    } finally {
      setPending("");
    }
  }

  async function shareLink(event: FormEvent) {
    event.preventDefault();
    if (!team) return;
    const expiresAt = shareExpiry ? new Date(shareExpiry) : null;
    if (expiresAt && (!Number.isFinite(expiresAt.getTime()) || expiresAt.getTime() <= Date.now())) {
      setError("The sharing expiration must be in the future.");
      return;
    }
    setPending("share");
    setError("");
    try {
      const shared = await apiRequest<TeamLink>(`/teams/${team.id}/links`, {
        method: "POST",
        body: JSON.stringify({
          link_id: Number(shareLinkId),
          ...(expiresAt ? { expires_at: expiresAt.toISOString() } : {}),
        }),
      });
      setLinks(current => linksTeamId === team.id ? [shared, ...current] : [shared]);
      setLinksTeamId(team.id);
      setShareLinkId("");
      setShareExpiry("");
      toast("Link shared with the team.");
    } catch (requestError) {
      setError(errorMessage(requestError, "Unable to share the link with the team."));
    } finally {
      setPending("");
    }
  }

  async function removeLink(link: TeamLink) {
    if (!team || !window.confirm(`Remove "${link.file.original_name}" from the team? The original file and link will not be deleted.`)) return;
    setPending(`unlink-${link.id}`);
    setError("");
    try {
      await apiRequest(`/teams/${team.id}/links/${link.id}`, { method: "DELETE" });
      setLinks(current => current.filter(item => item.id !== link.id));
      setQr(current => current?.link_id === link.id ? null : current);
      toast("Link removed from the team.");
    } catch (requestError) {
      setError(errorMessage(requestError, "Unable to remove the link from the team."));
    } finally {
      setPending("");
    }
  }

  async function showQr(link: TeamLink) {
    if (!team) return;
    setPending(`qr-${link.id}`);
    setError("");
    try {
      const result = await apiRequest<TeamQr>(`/teams/${team.id}/links/${link.id}/qr`);
      setQr(result);
    } catch (requestError) {
      setError(errorMessage(requestError, "Unable to generate the QR code."));
    } finally {
      setPending("");
    }
  }

  async function downloadQrImage() {
    if (!team || !qr) return;
    setPending("qr-image");
    setError("");
    try {
      const { blob } = await apiRequestFile(`/teams/${team.id}/links/${qr.link_id}/qr/image`);
      saveBlob(blob, `qr-team-${team.id}-link-${qr.link_id}.png`);
    } catch (requestError) {
      setError(errorMessage(requestError, "Unable to download the QR code image."));
    } finally {
      setPending("");
    }
  }

  async function copyQrLink(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      toast("QR link copied.");
    } catch {
      setError("Unable to copy the link.");
    }
  }

  async function downloadByQr(event: FormEvent) {
    event.preventDefault();
    setPending("download-qr");
    setError("");
    try {
      const result = await apiRequestFile("/teams/download-by-qr", {
        method: "POST",
        body: JSON.stringify({ qr_content: qrContent.trim(), ...(qrPassword ? { password: qrPassword } : {}) }),
      });
      saveBlob(result.blob, result.filename || "xfile-download");
      toast("File downloaded.");
    } catch (requestError) {
      setError(errorMessage(requestError, "Unable to download the file using the QR code."));
    } finally {
      setPending("");
    }
  }

  return <WorkspaceShell active="teams"><div className="ws-screen">
    <div className="ws-heading"><div><h1>Work together</h1><p>Manage team members, shared links, and QR codes.</p></div></div>
    {!user || !accessToken ? <Panel className="ws-empty"><h2>Sign in to manage teams</h2><p>Team features are available to signed-in members only.</p><Button href="/login">Sign in</Button></Panel> : <>
      {error && <Panel className="ws-analytics-error" role="alert"><p>{error}</p></Panel>}
      <div className="ws-team-select"><select aria-label="Select a team" value={teamId} onChange={event => setTeamId(event.target.value)}><option value="">{teamsLoading ? "Loading teams…" : "Select a team"}</option>{userTeams.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select>{team && <span className="ws-badge ws-cyan">{team.members.length} members</span>}<Button className="ws-new-team" onClick={() => setShowCreate(value => !value)}>Create team</Button></div>
      {showCreate && <Panel className="ws-team-form-panel"><form onSubmit={createTeam}><label>Team name<input required maxLength={255} value={newName} onChange={event => setNewName(event.target.value)} placeholder="e.g. Project team" /></label><Button type="submit" disabled={pending === "create"}>{pending === "create" ? "Creating…" : "Create team"}</Button></form></Panel>}
      {!team ? <Panel className="ws-empty"><h2>{teamsLoading ? "Loading teams…" : userTeams.length ? "Select a team" : "No teams yet"}</h2><p>{userTeams.length ? "Select a team above to view its members and links." : "Create your first team to start sharing with others."}</p>{!userTeams.length && <Button onClick={() => setShowCreate(true)}>Create team</Button>}</Panel> : <>
        <div className="ws-team-columns">
          <Panel className="ws-members-panel"><div className="ws-panel-heading"><h2>Members</h2>{isManager && <Button onClick={() => inviteRef.current?.focus()}>Invite member</Button>}</div>
            <div className="ws-members">{team.members.map(member => <div className="ws-member" key={member.user_id}><span className="ws-badge ws-cyan ws-initials">{member.display_name.split(" ").map(part => part[0]).slice(0, 2).join("").toUpperCase()}</span><div className="ws-member-info"><strong>{member.display_name || member.email}</strong><small>{member.email}</small></div>
              {member.role === "owner" ? <span className="ws-owner">Owner</span> : <>
                {isOwner ? <select aria-label={`${member.display_name}'s role`} value={member.role} disabled={pending === `role-${member.user_id}`} onChange={event => { void changeRole(member, event.target.value as "admin" | "member"); }}><option value="admin">Administrator</option><option value="member">Member</option></select> : <span className="ws-owner">{member.role === "admin" ? "Administrator" : "Member"}</span>}
                {isOwner && <Button variant="ghost" disabled={pending === "transfer"} onClick={() => { void transferOwnership(member.user_id); }}>Transfer ownership</Button>}
                {(isOwner || member.user_id === user.id || currentMember?.role === "admin" && member.role === "member") && <button className="ws-remove" disabled={pending === `remove-${member.user_id}`} onClick={() => { void removeMember(member); }}>{member.user_id === user.id ? "Leave team" : "Remove"}</button>}
              </>}
            </div>)}</div>
            {team.pending_invitations && team.pending_invitations.length > 0 && (
              <div className="ws-pending-invites">
                <small className="ws-subtle">Pending invitations ({team.pending_invitations.length})</small>
                {team.pending_invitations.map(invite => (
                  <div className="ws-pending-invite-row" key={invite.id}>
                    <div><strong>{invite.display_name || invite.email}</strong><small>{invite.email}</small></div>
                    <span className="ws-badge ws-amber">Pending · {invite.role === "admin" ? "Administrator" : "Member"}</span>
                  </div>
                ))}
              </div>
            )}
            {isManager && <form className="ws-invite" onSubmit={inviteMember}><label>Member email<input ref={inviteRef} required type="email" placeholder="name@example.com" value={email} onChange={event => setEmail(event.target.value)} /></label><label>Role<select value={inviteRole} onChange={event => setInviteRole(event.target.value as "member" | "admin")}><option value="member">Member</option>{isOwner && <option value="admin">Administrator</option>}</select></label><Button type="submit" disabled={pending === "invite"}>{pending === "invite" ? "Sending invite…" : "Send invitation"}</Button></form>}
            {!isManager && <small className="ws-subtle">You can leave the team at any time.</small>}
          </Panel>
          <Panel className="ws-team-storage"><h2>Team settings</h2>{isOwner ? <form className="ws-stack" onSubmit={renameTeam}><label>Team name<input required maxLength={255} value={teamName} onChange={event => setTeamNameEdit({ teamId: team.id, value: event.target.value })} /></label><Button type="submit" disabled={pending === "rename" || teamName.trim() === team.name}>{pending === "rename" ? "Saving…" : "Save team name"}</Button></form> : <><strong>{team.name}</strong><p>Only the owner can rename this team.</p></>}
            <p>{team.members.length} members · Created {new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(new Date(team.created_at))}</p>
            {isOwner && <Button variant="danger" onClick={() => { void deleteTeam(); }} disabled={pending === "delete"}>Delete team</Button>}
          </Panel>
        </div>
        <Panel className="ws-shared-files ws-team-links"><div className="ws-panel-heading"><h2>Links shared with the team</h2><span className="ws-badge ws-cyan">{currentLinks.length} links</span></div>
          {currentLinksError && <p className="ws-error-text" role="alert">{currentLinksError}</p>}
          {currentLinks.map(link => {
            const shareUrl = buildTeamShareUrl(link.id, link.slug, link.full_url);
            return <article className="ws-team-link" key={link.id}><div className="ws-team-file-info"><span className="ws-file-type">{link.file.mime_type.split("/").pop()?.toUpperCase() || "FILE"}</span><div><strong>{link.file.original_name}</strong><small>{formatSize(Number(link.file.size_bytes))} · {link.uploader.display_name} · {link.download_count} downloads</small><a href={shareUrl} target="_blank" rel="noreferrer">{shareUrl}</a></div></div><div className="ws-team-link-actions"><span className={`ws-badge ${link.expires_at ? "ws-amber" : "ws-green"}`}>{link.expires_at ? `Expires ${new Intl.DateTimeFormat("en-US", { dateStyle: "short", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(link.expires_at))}` : "No expiration"}</span><Button variant="secondary" disabled={pending === `qr-${link.id}`} onClick={() => { void showQr(link); }}>QR code</Button>{(isManager || link.uploader.id === user.id) && <Button variant="danger" disabled={pending === `unlink-${link.id}`} onClick={() => { void removeLink(link); }}>Remove from team</Button>}</div></article>;
          })}
          {!currentLinksError && currentLinks.length === 0 && <div className="ws-empty"><h3>{linksLoading ? "Loading links…" : "No links shared yet"}</h3>{!linksLoading && <p>Select an existing link below to share it with the team.</p>}</div>}
          <form className="ws-share-team-link" onSubmit={shareLink}><label>Your link<select value={shareLinkId} onChange={event => setShareLinkId(event.target.value)}><option value="">Select a link to share</option>{availableFiles.map(file => <option key={file.id} value={file.id}>{file.name}</option>)}</select></label><label>Other link ID (admins only)<input type="number" min={1} value={shareLinkId} onChange={event => setShareLinkId(event.target.value)} placeholder="Link ID" /></label><label>Expiration (optional)<input type="datetime-local" value={shareExpiry} onChange={event => setShareExpiry(event.target.value)} /></label><Button type="submit" disabled={!shareLinkId || linksLoading || pending === "share"}>{pending === "share" ? "Sharing…" : "Share with team"}</Button></form>
        </Panel>
        {activeQr && (() => {
          const qrShareUrl = buildTeamShareUrl(activeQr.link_id, activeQr.slug, activeQr.share_url);
          const qrDownloadUrl = buildEncodedDownloadUrl(activeQr.slug, activeQr.download_url);
          return <Panel className="ws-team-qr"><div><h2>File download QR code</h2><p>Team members can scan this code to open the file link.</p><a href={qrShareUrl} target="_blank" rel="noreferrer">{qrShareUrl}</a><a href={qrDownloadUrl} target="_blank" rel="noreferrer">Open direct download URL</a>{activeQr.expires_at && <small>Expires: {new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" }).format(new Date(activeQr.expires_at))}</small>}<div className="ws-team-link-actions"><Button variant="secondary" onClick={() => { void copyQrLink(qrShareUrl); }}>Copy link</Button><Button onClick={() => { void downloadQrImage(); }} disabled={pending === "qr-image"}>{pending === "qr-image" ? "Downloading…" : "Download PNG"}</Button><Button variant="ghost" onClick={() => setQr(null)}>Close</Button></div></div><img src={activeQr.qr_code} alt={`QR code to download ${currentLinks.find(link => link.id === activeQr.link_id)?.file.original_name || "file"}`} width={220} height={220} /></Panel>;
        })()}
      </>}
      <Panel className="ws-team-qr-download"><h2>Download a file using a QR code</h2><p>Paste the scanned content from a team link&apos;s QR code. Enter a password if the link is protected.</p><form className="ws-share-team-link" onSubmit={downloadByQr}><label>QR code content or URL<input required value={qrContent} onChange={event => setQrContent(event.target.value)} placeholder="https://… or 21/files/link-name" /></label><label>Password (if required)<input type="password" autoComplete="current-password" value={qrPassword} onChange={event => setQrPassword(event.target.value)} /></label><Button type="submit" disabled={pending === "download-qr"}>{pending === "download-qr" ? "Downloading…" : "Download file"}</Button></form></Panel>
    </>}
  </div></WorkspaceShell>;
}
