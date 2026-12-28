"use client";

import { Archive, ArrowRight, Building2, Pencil, Plus, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Lozenge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionMessage } from "@/components/ui/section-message";
import { Spinner } from "@/components/ui/spinner";
import { TextField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast";
import { ZeroState } from "@/components/ui/zero-state";

interface WorkspaceRow {
  id: string;
  code: string;
  name: string;
  isDemo: boolean;
  isArchived: boolean;
  defaultCurrency: string;
  maintenanceMode: boolean;
  isActiveWorkspace: boolean;
  createdAt: string;
  counts: {
    sites: number;
    warehouses: number;
    users: number;
    workOrders: number;
    assets: number;
  };
}

export default function AdminWorkspacesPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [workspaces, setWorkspaces] = useState<WorkspaceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [switchingId, setSwitchingId] = useState<string | null>(null);

  // Create modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [newCode, setNewCode] = useState("");
  const [newName, setNewName] = useState("");
  const [newCurrency, setNewCurrency] = useState("INR");
  const [addAdmin, setAddAdmin] = useState(false);
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");

  // Edit modal state
  const [editing, setEditing] = useState<WorkspaceRow | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editCode, setEditCode] = useState("");
  const [editName, setEditName] = useState("");
  const [editCurrency, setEditCurrency] = useState("INR");

  const loadWorkspaces = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/workspaces");
      const json = (await res.json()) as { data?: WorkspaceRow[]; error?: { message?: string } };
      if (!res.ok) {
        setError(json.error?.message ?? "Unable to load workspaces.");
        setLoading(false);
        return;
      }
      setWorkspaces(json.data ?? []);
    } catch {
      setError("Network error while loading workspaces.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWorkspaces();
  }, [loadWorkspaces]);

  async function handleSwitch(workspace: WorkspaceRow) {
    setSwitchingId(workspace.id);
    try {
      const res = await fetch("/api/v1/workspaces/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspaceId: workspace.id }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        showToast({ kind: "error", title: "Switch failed", description: json.error?.message });
        return;
      }
      showToast({
        kind: "success",
        title: `Switched to ${workspace.name}`,
        description: "Dashboard and data now reflect this workspace.",
      });
      router.push("/");
      router.refresh();
    } catch {
      showToast({ kind: "error", title: "Network error while switching workspace" });
    } finally {
      setSwitchingId(null);
    }
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const payload: Record<string, unknown> = {
        code: newCode.trim().toUpperCase(),
        name: newName.trim(),
        defaultCurrency: newCurrency.trim().toUpperCase() || "INR",
      };
      if (addAdmin && adminEmail.trim() && adminName.trim()) {
        payload.adminUser = {
          fullName: adminName.trim(),
          email: adminEmail.trim(),
          ...(adminPassword ? { password: adminPassword } : {}),
        };
      }
      const res = await fetch("/api/v1/admin/workspaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        setCreateError(json.error?.message ?? "Failed to create workspace.");
        return;
      }
      showToast({ kind: "success", title: "Workspace created", description: `${newName.trim()} is ready.` });
      setCreateOpen(false);
      setNewCode("");
      setNewName("");
      setNewCurrency("INR");
      setAddAdmin(false);
      setAdminName("");
      setAdminEmail("");
      setAdminPassword("");
      await loadWorkspaces();
      router.refresh();
    } catch {
      setCreateError("Network error while creating workspace.");
    } finally {
      setCreating(false);
    }
  }

  function openEdit(workspace: WorkspaceRow) {
    setEditing(workspace);
    setEditCode(workspace.code);
    setEditName(workspace.name);
    setEditCurrency(workspace.defaultCurrency);
    setEditError(null);
  }

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setEditError(null);
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/v1/admin/workspaces/${editing.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: editCode.trim().toUpperCase(),
          name: editName.trim(),
          defaultCurrency: editCurrency.trim().toUpperCase(),
        }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        setEditError(json.error?.message ?? "Failed to update workspace.");
        return;
      }
      showToast({ kind: "success", title: "Workspace updated" });
      setEditing(null);
      await loadWorkspaces();
      router.refresh();
    } catch {
      setEditError("Network error while updating workspace.");
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleToggleArchive(workspace: WorkspaceRow) {
    try {
      const res = await fetch(`/api/v1/admin/workspaces/${workspace.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ archived: !workspace.isArchived }),
      });
      const json = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        showToast({ kind: "error", title: "Action failed", description: json.error?.message });
        return;
      }
      showToast({
        kind: "success",
        title: workspace.isArchived ? "Workspace restored" : "Workspace archived",
      });
      await loadWorkspaces();
      router.refresh();
    } catch {
      showToast({ kind: "error", title: "Network error" });
    }
  }

  return (
    <div className="space-y-ds-space-300">
      <PageHeader
        title="Workspaces"
        description="Super Admin view to create, maintain, and switch between all workspaces."
        breadcrumbs={[{ label: "Administration" }, { label: "Workspaces" }]}
        actions={
          <Button
            appearance="primary"
            iconBefore={<Plus className="h-4 w-4" />}
            onClick={() => {
              setCreateError(null);
              setCreateOpen(true);
            }}
          >
            New Workspace
          </Button>
        }
      />

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Spinner size="lg" />
        </div>
      ) : error ? (
        <ErrorState title="Could not load workspaces" message={error} onRetry={loadWorkspaces} />
      ) : workspaces.length === 0 ? (
        <div className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface">
          <ZeroState
            title="No workspaces yet"
            description="Create your first workspace to get started."
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-ds-space-200">
          {workspaces.map((ws) => (
            <div
              key={ws.id}
              className={`rounded-ds-border-radius-200 border p-ds-space-200 bg-ds-surface shadow-[var(--token--ds-shadow-raised)] flex flex-col gap-ds-space-150 ${
                ws.isActiveWorkspace ? "border-ds-border-brand" : "border-ds-border"
              } ${ws.isArchived ? "opacity-70" : ""}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-ds-border-radius-100 bg-ds-background-neutral text-ds-icon-subtle shrink-0">
                      <Building2 className="h-4 w-4" />
                    </span>
                    <span className="font-mono text-[12px] font-bold text-ds-text-subtle">{ws.code}</span>
                    {ws.isActiveWorkspace && <Lozenge appearance="inprogress">Active</Lozenge>}
                    {ws.isDemo && <Lozenge appearance="moved">Demo</Lozenge>}
                    {ws.isArchived && <Lozenge appearance="removed">Archived</Lozenge>}
                  </div>
                  <h2 className="mt-ds-space-100 text-[15px] font-semibold text-ds-text truncate">{ws.name}</h2>
                  <p className="text-[12px] text-ds-text-subtlest">Currency: {ws.defaultCurrency}</p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-ds-space-100 border-t border-ds-border text-center">
                <div>
                  <p className="text-[16px] font-semibold text-ds-text tabular-nums">{ws.counts.sites}</p>
                  <p className="text-[11px] text-ds-text-subtlest">Sites</p>
                </div>
                <div>
                  <p className="text-[16px] font-semibold text-ds-text tabular-nums">{ws.counts.warehouses}</p>
                  <p className="text-[11px] text-ds-text-subtlest">Warehouses</p>
                </div>
                <div>
                  <p className="text-[16px] font-semibold text-ds-text tabular-nums">{ws.counts.users}</p>
                  <p className="text-[11px] text-ds-text-subtlest">Users</p>
                </div>
              </div>

              <div className="flex items-center gap-ds-space-100 pt-ds-space-100 border-t border-ds-border mt-auto">
                {!ws.isArchived && (
                  <Button
                    appearance={ws.isActiveWorkspace ? "subtle" : "primary"}
                    iconAfter={!ws.isActiveWorkspace ? <ArrowRight className="h-3.5 w-3.5" /> : undefined}
                    isLoading={switchingId === ws.id}
                    onClick={() => handleSwitch(ws)}
                  >
                    {ws.isActiveWorkspace ? "Open" : "Enter"}
                  </Button>
                )}
                <Button
                  appearance="subtle"
                  iconBefore={<Pencil className="h-3.5 w-3.5" />}
                  onClick={() => openEdit(ws)}
                >
                  Edit
                </Button>
                <Button
                  appearance="subtle"
                  iconBefore={ws.isArchived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                  onClick={() => handleToggleArchive(ws)}
                  className="ml-auto"
                >
                  {ws.isArchived ? "Restore" : "Archive"}
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Workspace Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Workspace" size="md">
        <form onSubmit={handleCreate} className="space-y-ds-space-200">
          {createError && <SectionMessage appearance="error">{createError}</SectionMessage>}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-ds-space-150">
            <TextField
              label="Code"
              placeholder="WORKSPACE"
              value={newCode}
              onChange={(e) => setNewCode(e.target.value)}
              isRequired
            />
            <div className="sm:col-span-2">
              <TextField
                label="Workspace Name"
                placeholder="Workspace or organization name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                isRequired
              />
            </div>
          </div>
          <TextField
            label="Default Currency"
            placeholder="INR"
            value={newCurrency}
            onChange={(e) => setNewCurrency(e.target.value.toUpperCase().slice(0, 3))}
          />

          <label className="flex items-center gap-2 text-[13px] text-ds-text cursor-pointer">
            <input
              type="checkbox"
              checked={addAdmin}
              onChange={(e) => setAddAdmin(e.target.checked)}
              className="rounded border-ds-border"
            />
            Create an initial Workspace Admin user
          </label>

          {addAdmin && (
            <div className="space-y-ds-space-150 rounded-ds-border-radius-200 border border-ds-border bg-ds-surface-sunken p-ds-space-200">
              <TextField
                label="Admin Full Name"
                placeholder="Admin full name"
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
                isRequired={addAdmin}
              />
              <TextField
                label="Admin Email"
                type="email"
                placeholder="admin@company.com"
                value={adminEmail}
                onChange={(e) => setAdminEmail(e.target.value)}
                isRequired={addAdmin}
              />
              <TextField
                label="Initial Password (optional for Google sign-in)"
                type="password"
                placeholder="Min 8 characters"
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
              />
            </div>
          )}

          <div className="flex items-center justify-end gap-ds-space-100 pt-ds-space-100">
            <Button appearance="subtle" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" appearance="primary" isLoading={creating}>
              Create Workspace
            </Button>
          </div>
        </form>
      </Modal>

      {/* Edit Workspace Modal */}
      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Edit Workspace" size="sm">
        <form onSubmit={handleSaveEdit} className="space-y-ds-space-200">
          {editError && <SectionMessage appearance="error">{editError}</SectionMessage>}
          <TextField label="Code" value={editCode} onChange={(e) => setEditCode(e.target.value)} isRequired />
          <TextField label="Workspace Name" value={editName} onChange={(e) => setEditName(e.target.value)} isRequired />
          <TextField
            label="Default Currency"
            value={editCurrency}
            onChange={(e) => setEditCurrency(e.target.value.toUpperCase().slice(0, 3))}
          />
          <div className="flex items-center justify-end gap-ds-space-100 pt-ds-space-100">
            <Button appearance="subtle" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button type="submit" appearance="primary" isLoading={savingEdit}>
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
