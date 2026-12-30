import React, { useCallback, useEffect, useState } from 'react';
import { UserCheck, UserPlus, UserX } from 'lucide-react';
import { ActionResult, useFarm } from '../../context/FarmContext';
import { useAuth } from '../../context/AuthContext';
import { ROLE_LABELS, ROLE_PERMISSIONS } from '../../i18n/translations';
import { UserRole } from '../../types/poultry';
import { ApiError } from '../../services/apiClient';
import {
  TenantMemberDto,
  organizationApi,
} from '../../services/organizationApi';
import { FeedbackBanner } from '../common/FeedbackBanner';
import { Modal } from '../common/Modal';

const ASSIGNABLE_ROLES: UserRole[] = [
  'tenant_owner',
  'farm_manager',
  'store_operator',
  'sales_operator',
  'accounts_operator',
  'employee',
];

const INVITE_ROLES: UserRole[] = [
  'farm_manager',
  'store_operator',
  'sales_operator',
  'accounts_operator',
  'employee',
];

function errorFeedback(error: unknown): ActionResult {
  if (error instanceof ApiError) return { ok: false, message: error.message };
  return { ok: false, message: 'Unexpected error while updating team access.' };
}

export const UsersRolesView: React.FC = () => {
  const {
    state,
    lang,
    t,
    activeFarm,
    activeUser,
    inviteUser,
    updateUserRoleOrStatus,
  } = useFarm();
  const {
    isAuthenticated,
    user: authUser,
    farms: authFarms,
    activeFarmId,
  } = useAuth();

  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [showInvite, setShowInvite] = useState(false);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('employee');
  const [assignedFarmIds, setAssignedFarmIds] = useState<string[]>([]);
  const [inviteResult, setInviteResult] = useState<{
    name: string;
    temporaryPassword?: string;
    linkedExistingAccount: boolean;
  } | null>(null);

  // ----- Live backend state -----
  const [members, setMembers] = useState<TenantMemberDto[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const reloadMembers = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const result = await organizationApi.listMembers();
      setMembers(result.members);
    } catch (error) {
      setLoadError(error instanceof ApiError ? error.message : 'Failed to load team members.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    void reloadMembers();
    // Reload only when the authenticated session flips.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isAuthenticated) return;
    setAssignedFarmIds(activeFarmId ? [activeFarmId] : []);
  }, [isAuthenticated, activeFarmId]);

  const handleLiveInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const result = await organizationApi.inviteMember({
        name,
        phone: phone.trim() || undefined,
        email: email.trim() || undefined,
        role,
        assignedFarmIds,
      });
      setFeedback({
        ok: true,
        message: result.linkedExistingAccount
          ? `Linked ${result.member.name} (${result.member.role}) to this organization.`
          : `Invited ${result.member.name} (${result.member.role}). Share the one-time password securely.`,
        id: result.member.userId,
      });
      setInviteResult({
        name: result.member.name,
        temporaryPassword: result.temporaryPassword,
        linkedExistingAccount: result.linkedExistingAccount,
      });
      setShowInvite(false);
      setName('');
      setPhone('');
      setEmail('');
      await reloadMembers();
    } catch (error) {
      setFeedback(errorFeedback(error));
    }
  };

  const handleLiveRoleChange = async (
    member: TenantMemberDto,
    nextRole: UserRole
  ) => {
    try {
      await organizationApi.updateMember(member.userId, {
        role: nextRole,
        reason: `Role updated by ${authUser?.name ?? 'owner'} via Users & Roles screen`,
      });
      setFeedback({ ok: true, message: `Role for ${member.name} updated to ${nextRole}.` });
      await reloadMembers();
    } catch (error) {
      setFeedback(errorFeedback(error));
      await reloadMembers();
    }
  };

  const handleLiveStatusToggle = async (member: TenantMemberDto) => {
    const nextStatus = member.status === 'active' ? 'deactivated' : 'active';
    try {
      await organizationApi.updateMember(member.userId, {
        status: nextStatus,
        reason: `Access ${nextStatus === 'active' ? 'restored' : 'revoked'} by ${
          authUser?.name ?? 'owner'
        }`,
      });
      setFeedback({
        ok: true,
        message: `${member.name} is now ${nextStatus}.`,
      });
      await reloadMembers();
    } catch (error) {
      setFeedback(errorFeedback(error));
      await reloadMembers();
    }
  };

  // ----- Demo handlers (pre-auth preview) -----
  const handleDemoInvite = (e: React.FormEvent) => {
    e.preventDefault();
    const res = inviteUser({
      name,
      phone,
      email,
      role,
      assignedFarmIds: [activeFarm.id],
    });
    setFeedback(res);
    if (res.ok) {
      setShowInvite(false);
      setName('');
      setPhone('');
      setEmail('');
    }
  };

  const tenantUsers = state.users.filter((u) => u.role !== 'super_admin');

  const renderMemberTable = (rows: React.ReactNode) => (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-600">
              <th className="py-3 px-4">User</th>
              <th className="py-3 px-4">Contact</th>
              <th className="py-3 px-4">Role</th>
              <th className="py-3 px-4">{t.common.status}</th>
              <th className="py-3 px-4 text-right">{t.common.actions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">{rows}</tbody>
        </table>
      </div>
    </div>
  );

  if (isAuthenticated) {
    return (
      <div className="space-y-6">
        <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">{t.nav.users_roles}</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Farm-scoped Role-Based Access Control (RBAC) · Audited membership changes
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowInvite(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg min-h-[40px]"
          >
            <UserPlus className="w-4 h-4" />
            <span>Invite Staff Member</span>
          </button>
        </div>

        {loading && <p className="text-sm text-slate-500">Loading team members…</p>}
        {loadError && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">
            {loadError}
          </div>
        )}
        {!loading && !loadError && members && members.length === 0 && (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
            No team members yet. Invite staff to assign farm-scoped roles.
          </div>
        )}
        {!loading && members && members.length > 0 && (
          <>
            {renderMemberTable(
              members.map((member) => (
                <tr key={member.userId} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-medium text-slate-900">
                    {member.name}
                    {member.userId === authUser?.id && (
                      <span className="ml-2 text-xs font-normal text-emerald-700">(Current)</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 font-mono">
                    {member.phone ?? '—'}
                    <div className="font-sans text-slate-400">{member.email ?? '—'}</div>
                  </td>
                  <td className="py-3 px-4">
                    <select
                      aria-label={`Role for ${member.name}`}
                      value={member.role}
                      disabled={member.userId === authUser?.id}
                      onChange={(e) =>
                        void handleLiveRoleChange(member, e.target.value as UserRole)
                      }
                      className="px-2.5 py-1 text-xs font-medium border border-slate-200 rounded-md bg-white disabled:bg-slate-50"
                    >
                      {ASSIGNABLE_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABELS[r][lang]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-3 px-4 text-xs font-medium capitalize">
                    <span
                      className={
                        member.status === 'active' ? 'text-emerald-700' : 'text-red-700'
                      }
                    >
                      {member.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    {member.userId !== authUser?.id && (
                      <button
                        type="button"
                        onClick={() => void handleLiveStatusToggle(member)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md ${
                          member.status === 'active'
                            ? 'text-red-700 hover:bg-red-50'
                            : 'text-emerald-700 hover:bg-emerald-50'
                        }`}
                      >
                        {member.status === 'active' ? (
                          <>
                            <UserX className="w-3.5 h-3.5" />
                            <span>Deactivate</span>
                          </>
                        ) : (
                          <>
                            <UserCheck className="w-3.5 h-3.5" />
                            <span>Activate</span>
                          </>
                        )}
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </>
        )}

        {/* Role Permission Reference Matrix (PRD Section 15) */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">
            Permission Scope by Role (Least Privilege)
          </h3>
          <div className="divide-y divide-slate-100 text-xs">
            {ASSIGNABLE_ROLES.map((r) => (
              <div
                key={r}
                className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <span className="font-semibold text-slate-800">{ROLE_LABELS[r][lang]}</span>
                <span className="text-slate-600">
                  {ROLE_PERMISSIONS[r].map((s) => t.nav[s]).join(' · ')}
                </span>
              </div>
            ))}
          </div>
        </div>

        <Modal
          open={showInvite}
          onClose={() => setShowInvite(false)}
          title="Invite Farm Team Member"
        >
          <form onSubmit={handleLiveInvite} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Mobile *</label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98..."
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Role *</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                >
                  {INVITE_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r][lang]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <span className="block text-xs font-medium text-slate-700 mb-1">
                Assigned Farm Units
              </span>
              <div className="space-y-1.5">
                {authFarms.length === 0 && (
                  <p className="text-xs text-slate-500">
                    No farm units yet — the member will gain access once farms exist.
                  </p>
                )}
                {authFarms.map((farm) => (
                  <label key={farm.id} className="flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={assignedFarmIds.includes(farm.id)}
                      onChange={(e) =>
                        setAssignedFarmIds((prev) =>
                          e.target.checked
                            ? [...prev, farm.id]
                            : prev.filter((id) => id !== farm.id)
                        )
                      }
                      className="rounded border-slate-300 text-emerald-700"
                    />
                    <span>{farm.name}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setShowInvite(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
              >
                {t.common.save}
              </button>
            </div>
          </form>
        </Modal>

        <Modal
          open={Boolean(inviteResult)}
          onClose={() => setInviteResult(null)}
          title="Invitation Ready"
        >
          {inviteResult && (
            <div className="space-y-3 text-sm">
              <p className="text-slate-700">
                {inviteResult.linkedExistingAccount
                  ? `${inviteResult.name} already had a DeshiFlock account and has been linked to this organization.`
                  : `${inviteResult.name} was provisioned with a one-time password. Ask them to sign in and change it immediately.`}
              </p>
              {inviteResult.temporaryPassword && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                  <div className="text-xs font-semibold text-amber-800 mb-1">
                    One-time password (shown once)
                  </div>
                  <div className="font-mono text-sm text-slate-900 select-all">
                    {inviteResult.temporaryPassword}
                  </div>
                </div>
              )}
              <p className="text-xs text-slate-500">
                Until an email/SMS provider is configured, share this credential directly with the
                staff member. All membership changes are recorded in the audit log.
              </p>
            </div>
          )}
        </Modal>
      </div>
    );
  }

  // ----- Demo (pre-auth) rendering preserved from the workspace preview -----
  return (
    <div className="space-y-6">
      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{t.nav.users_roles}</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Farm-scoped Role-Based Access Control (RBAC) · Audited membership changes
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowInvite(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg min-h-[40px]"
        >
          <UserPlus className="w-4 h-4" />
          <span>Invite Staff Member</span>
        </button>
      </div>

      {renderMemberTable(
        tenantUsers.map((u) => (
          <tr key={u.id} className="hover:bg-slate-50/70">
            <td className="py-3 px-4 font-medium text-slate-900">
              {u.name}
              {u.id === activeUser.id && (
                <span className="ml-2 text-xs font-normal text-emerald-700">(Current)</span>
              )}
            </td>
            <td className="py-3 px-4 text-xs text-slate-600 font-mono">
              {u.phone}
              <div className="font-sans text-slate-400">{u.email}</div>
            </td>
            <td className="py-3 px-4">
              <select
                aria-label={`Role for ${u.name}`}
                value={u.role}
                disabled={u.id === activeUser.id}
                onChange={(e) =>
                  setFeedback(
                    updateUserRoleOrStatus(u.id, { role: e.target.value as UserRole }, 'Owner updated role assignment')
                  )
                }
                className="px-2.5 py-1 text-xs font-medium border border-slate-200 rounded-md bg-white disabled:bg-slate-50"
              >
                {ASSIGNABLE_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r][lang]}
                  </option>
                ))}
              </select>
            </td>
            <td className="py-3 px-4 text-xs font-medium capitalize">
              <span className={u.status === 'active' ? 'text-emerald-700' : 'text-red-700'}>
                {u.status}
              </span>
            </td>
            <td className="py-3 px-4 text-right">
              {u.id !== activeUser.id && (
                <button
                  type="button"
                  onClick={() =>
                    setFeedback(
                      updateUserRoleOrStatus(
                        u.id,
                        { status: u.status === 'active' ? 'deactivated' : 'active' },
                        'Access toggled by Owner'
                      )
                    )
                  }
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md ${
                    u.status === 'active'
                      ? 'text-red-700 hover:bg-red-50'
                      : 'text-emerald-700 hover:bg-emerald-50'
                  }`}
                >
                  {u.status === 'active' ? (
                    <>
                      <UserX className="w-3.5 h-3.5" />
                      <span>Deactivate</span>
                    </>
                  ) : (
                    <>
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Activate</span>
                    </>
                  )}
                </button>
              )}
            </td>
          </tr>
        ))
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">
          Permission Scope by Role (Least Privilege)
        </h3>
        <div className="divide-y divide-slate-100 text-xs">
          {ASSIGNABLE_ROLES.map((r) => (
            <div
              key={r}
              className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <span className="font-semibold text-slate-800">{ROLE_LABELS[r][lang]}</span>
              <span className="text-slate-600">
                {ROLE_PERMISSIONS[r].map((s) => t.nav[s]).join(' · ')}
              </span>
            </div>
          ))}
        </div>
      </div>

      <Modal open={showInvite} onClose={() => setShowInvite(false)} title="Invite Farm Team Member">
        <form onSubmit={handleDemoInvite} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Full Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Mobile *</label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98..."
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Role *</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              >
                {INVITE_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r][lang]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowInvite(false)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
            >
              {t.common.save}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
