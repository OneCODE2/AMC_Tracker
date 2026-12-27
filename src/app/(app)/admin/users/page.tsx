"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Lozenge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { Modal } from "@/components/ui/dialog";
import { IconButton } from "@/components/ui/icon-button";
import { PageHeader } from "@/components/ui/page-header";
import { SectionMessage } from "@/components/ui/section-message";
import { TextField } from "@/components/ui/text-field";
import { useToast } from "@/components/ui/toast";
import { formatRoleCode } from "@/lib/display-labels";

interface RoleAssignmentRow {
  id: string;
  role: { id: string; code: string; name: string };
  site: { id: string; code: string } | null;
  warehouse: { id: string; code: string; displayName: string } | null;
}

interface UserRow {
  id: string;
  email: string;
  fullName: string;
  isActive: boolean;
  isExternalVendor: boolean;
  isDemo: boolean;
  lastLoginAt: string | null;
  roleAssignments: RoleAssignmentRow[];
}

interface RoleOption {
  id: string;
  code: string;
  name: string;
  description: string | null;
}

interface WarehouseOption {
  id: string;
  code: string;
  displayName: string;
  site: { id: string; code: string; name: string };
}

interface DraftAssignment {
  roleId: string;
  warehouseId: string; // "" means Company-Wide
}

const SELECT_CLASS =
  "h-9 w-full rounded-ds-border-radius-100 border border-ds-border-input bg-ds-background-input px-ds-space-100 text-[14px] text-ds-text focus:border-ds-border-focused focus:outline-none";

function UserModal({
  open,
  onClose,
  editingUser,
  roles,
  warehouses,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  editingUser: UserRow | null;
  roles: RoleOption[];
  warehouses: WarehouseOption[];
  onSaved: () => void;
}) {
  const { showToast } = useToast();
  const [fullName, setFullName] = useState(editingUser?.fullName ?? "");
  const [email, setEmail] = useState(editingUser?.email ?? "");
  const [password, setPassword] = useState("");
  const [isActive, setIsActive] = useState(editingUser?.isActive ?? true);
  const [isExternalVendor, setIsExternalVendor] = useState(editingUser?.isExternalVendor ?? false);
  const [assignments, setAssignments] = useState<DraftAssignment[]>(() => {
    if (editingUser && editingUser.roleAssignments.length > 0) {
      return editingUser.roleAssignments.map((ra) => ({
        roleId: ra.role.id,
        warehouseId: ra.warehouse?.id ?? "",
      }));
    }
    return [{ roleId: roles[0]?.id ?? "", warehouseId: "" }];
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);

    const validAssignments = assignments.filter((a) => a.roleId);
    if (validAssignments.length === 0) {
      setFormError("Please assign at least one role.");
      return;
    }

    setSaving(true);
    try {
      const url = editingUser ? `/api/v1/admin/users/${editingUser.id}` : "/api/v1/admin/users";
      const method = editingUser ? "PATCH" : "POST";

      const payload = {
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        ...(password.trim() ? { password: password.trim() } : {}),
        isActive,
        isExternalVendor,
        roleAssignments: validAssignments.map((a) => ({
          roleId: a.roleId,
          warehouseId: a.warehouseId || null,
        })),
      };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const body = (await res.json()) as { error?: { message?: string } };
      if (!res.ok) {
        setFormError(body.error?.message ?? "Could not save user.");
        setSaving(false);
        return;
      }

      showToast({
        kind: "success",
        title: editingUser ? "User updated" : "User added",
        description: `${fullName.trim()} (${email.trim().toLowerCase()}) is saved.`,
      });
      onSaved();
      onClose();
    } catch {
      setFormError("Network error while saving user. Please try again.");
      setSaving(false);
    }
  }

  function updateAssignment(index: number, patch: Partial<DraftAssignment>) {
    setAssignments((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function addAssignment() {
    setAssignments((prev) => [...prev, { roleId: roles[0]?.id ?? "", warehouseId: "" }]);
  }

  function removeAssignment(index: number) {
    setAssignments((prev) => prev.filter((_, i) => i !== index));
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editingUser ? "Edit User & Role" : "Add User"}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-ds-space-200">
        {formError && <SectionMessage appearance="error">{formError}</SectionMessage>}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-ds-space-200">
          <TextField
            label="Full name"
            name="fullName"
            placeholder="e.g. Rajesh Deshmukh"
            isRequired
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            testId="user-full-name"
          />
          <TextField
            label="Email address"
            name="email"
            type="email"
            placeholder="name@gmail.com"
            description="Must match their Google email to enable Google sign-in."
            isRequired
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            testId="user-email"
          />
        </div>

        <TextField
          label={editingUser ? "New password (optional)" : "Password (optional for Google sign-in)"}
          name="password"
          type="password"
          placeholder={editingUser ? "Leave blank to keep current password" : "Min 8 characters, or leave blank for Google-only"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          testId="user-password"
        />

        <div className="flex flex-wrap items-center gap-ds-space-300 pt-ds-space-050">
          <label className="flex items-center gap-ds-space-100 text-[14px] text-ds-text cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 rounded border-ds-border"
            />
            Active account
          </label>
          <label className="flex items-center gap-ds-space-100 text-[14px] text-ds-text cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isExternalVendor}
              onChange={(e) => setIsExternalVendor(e.target.checked)}
              className="h-4 w-4 rounded border-ds-border"
            />
            External vendor / customer
          </label>
        </div>

        <div className="space-y-ds-space-100 pt-ds-space-100 border-t border-ds-border">
          <div className="flex items-center justify-between">
            <p className="text-[12px] font-semibold text-ds-text-subtle">
              Role &amp; Warehouse Scope <span className="text-ds-text-danger">*</span>
            </p>
            <Button
              type="button"
              appearance="subtle"
              spacing="compact"
              iconBefore={<Plus className="h-3.5 w-3.5" />}
              onClick={addAssignment}
            >
              Add role
            </Button>
          </div>

          {assignments.map((assignment, idx) => (
            <div key={idx} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-ds-space-100 items-center">
              <select
                value={assignment.roleId}
                onChange={(e) => updateAssignment(idx, { roleId: e.target.value })}
                aria-label="Role"
                className={SELECT_CLASS}
                required
              >
                <option value="" disabled>
                  Select role...
                </option>
                {roles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>

              <select
                value={assignment.warehouseId}
                onChange={(e) => updateAssignment(idx, { warehouseId: e.target.value })}
                aria-label="Scope"
                className={SELECT_CLASS}
              >
                <option value="">Company-Wide (All Warehouses)</option>
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} — {w.displayName}
                  </option>
                ))}
              </select>

              {assignments.length > 1 ? (
                <IconButton
                  icon={<Trash2 className="h-4 w-4 text-ds-icon-danger" />}
                  label="Remove role assignment"
                  onClick={() => removeAssignment(idx)}
                />
              ) : (
                <div className="hidden sm:block w-8" />
              )}
            </div>
          ))}
        </div>

        <div className="flex justify-end gap-ds-space-100 pt-ds-space-200 border-t border-ds-border">
          <Button type="button" appearance="subtle" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" appearance="primary" isLoading={saving} testId="user-save">
            {editingUser ? "Save changes" : "Add user"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export default function AdminUsersPage() {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserRow | null>(null);

  const meQuery = useQuery({
    queryKey: ["auth-me"],
    queryFn: async () => {
      const res = await fetch("/api/v1/auth/me");
      if (!res.ok) return null;
      const json = (await res.json()) as { data: { permissions: string[] } };
      return json.data;
    },
  });

  const canManage = meQuery.data?.permissions.includes("users.manage") ?? false;

  const query = useQuery({
    queryKey: ["admin-users"],
    queryFn: async () => {
      const res = await fetch("/api/v1/admin/users");
      if (!res.ok) throw new Error("You do not have permission to view users.");
      const json = (await res.json()) as { data: UserRow[] };
      return json.data;
    },
  });

  const rolesQuery = useQuery({
    queryKey: ["admin-roles"],
    queryFn: async () => {
      const res = await fetch("/api/v1/admin/roles");
      if (!res.ok) return [];
      const json = (await res.json()) as { data: RoleOption[] };
      return json.data;
    },
  });

  const warehousesQuery = useQuery({
    queryKey: ["warehouses-options"],
    queryFn: async () => {
      const res = await fetch("/api/v1/warehouses");
      if (!res.ok) return [];
      const json = (await res.json()) as { data: WarehouseOption[] };
      return json.data;
    },
  });

  function openCreate() {
    setEditingUser(null);
    setModalOpen(true);
  }

  function openEdit(user: UserRow) {
    setEditingUser(user);
    setModalOpen(true);
  }

  const columns = useMemo<ColumnDef<UserRow, unknown>[]>(
    () => [
      {
        accessorKey: "fullName",
        header: "User / Customer",
        cell: ({ row }) => (
          <div className="flex items-center gap-ds-space-100">
            <Avatar name={row.original.fullName} size="sm" />
            <div>
              <p className="font-medium text-ds-text">
                {row.original.fullName}
                {row.original.isExternalVendor && (
                  <span className="ml-ds-space-075 text-[11px] font-normal text-ds-text-subtlest">
                    (External)
                  </span>
                )}
              </p>
              <p className="text-[12px] text-ds-text-subtle">{row.original.email}</p>
            </div>
          </div>
        ),
      },
      {
        id: "roles",
        header: "Role & Scope",
        cell: ({ row }) => (
          <div className="flex flex-col items-start gap-ds-space-050">
            {row.original.roleAssignments.map((ra) => (
              <Lozenge key={ra.id} appearance="inprogress">
                {`${formatRoleCode(ra.role.code)}${ra.warehouse ? ` · ${ra.warehouse.code}` : ra.site ? ` · ${ra.site.code}` : " · Company-Wide"}`}
              </Lozenge>
            ))}
          </div>
        ),
      },
      {
        accessorKey: "isActive",
        header: "Status",
        cell: ({ row }) => (
          <div className="flex items-center gap-ds-space-050">
            <Lozenge appearance={row.original.isActive ? "success" : "removed"}>
              {row.original.isActive ? "ACTIVE" : "INACTIVE"}
            </Lozenge>
            {row.original.isDemo && <Lozenge appearance="moved">Demo</Lozenge>}
          </div>
        ),
      },
      {
        accessorKey: "lastLoginAt",
        header: "Last Sign-In",
        cell: ({ row }) => (
          <span className="text-[12px] text-ds-text-subtle">
            {row.original.lastLoginAt
              ? new Date(row.original.lastLoginAt).toLocaleString()
              : "Never"}
          </span>
        ),
      },
      ...(canManage
        ? [
            {
              id: "actions",
              header: "",
              cell: ({ row }: { row: { original: UserRow } }) => (
                <div className="flex justify-end">
                  <Button
                    appearance="subtle"
                    spacing="compact"
                    iconBefore={<Pencil className="h-3.5 w-3.5" />}
                    onClick={() => openEdit(row.original)}
                    testId={`edit-user-${row.original.email}`}
                  >
                    Edit
                  </Button>
                </div>
              ),
            } satisfies ColumnDef<UserRow, unknown>,
          ]
        : []),
    ],
    [canManage],
  );

  return (
    <div>
      <PageHeader
        title="Users & Roles"
        description="Manage accounts, customer/vendor access, and role permissions scoped by company or warehouse."
        breadcrumbs={[{ label: "Dashboard", href: "/" }, { label: "Users & Roles" }]}
        actions={
          canManage ? (
            <Button
              appearance="primary"
              iconBefore={<Plus className="h-4 w-4" />}
              onClick={openCreate}
              disabled={(rolesQuery.data?.length ?? 0) === 0}
              testId="add-user-button"
            >
              Add user
            </Button>
          ) : undefined
        }
      />

      {query.isError && (
        <SectionMessage appearance="error" className="mb-ds-space-200">
          {query.error instanceof Error ? query.error.message : "Could not load users."}
        </SectionMessage>
      )}

      <DataTable
        columns={columns}
        data={query.data ?? []}
        emptyTitle={query.isLoading ? "Loading users..." : "No users found"}
      />

      {modalOpen && (
        <UserModal
          key={editingUser?.id ?? "new"}
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          editingUser={editingUser}
          roles={rolesQuery.data ?? []}
          warehouses={warehousesQuery.data ?? []}
          onSaved={() => {
            void queryClient.invalidateQueries({ queryKey: ["admin-users"] });
          }}
        />
      )}
    </div>
  );
}
