import React, { useState } from 'react';
import { UserCheck, UserPlus, UserX } from 'lucide-react';
import { ActionResult, useFarm } from '../../context/FarmContext';
import { ROLE_LABELS, ROLE_PERMISSIONS } from '../../i18n/translations';
import { UserRole } from '../../types/poultry';
import { FeedbackBanner } from '../common/FeedbackBanner';
import { Modal } from '../common/Modal';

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

  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [showInvite, setShowInvite] = useState(false);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('employee');

  const tenantUsers = state.users.filter((u) => u.role !== 'super_admin');

  const handleInvite = (e: React.FormEvent) => {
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

      {/* Team Table */}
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
            <tbody className="divide-y divide-slate-100">
              {tenantUsers.map((u) => (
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
                          updateUserRoleOrStatus(
                            u.id,
                            { role: e.target.value as UserRole },
                            'Owner updated role assignment'
                          )
                        )
                      }
                      className="px-2.5 py-1 text-xs font-medium border border-slate-200 rounded-md bg-white disabled:bg-slate-50"
                    >
                      {(
                        [
                          'tenant_owner',
                          'farm_manager',
                          'store_operator',
                          'sales_operator',
                          'accounts_operator',
                          'employee',
                        ] as UserRole[]
                      ).map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABELS[r][lang]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-3 px-4 text-xs font-medium capitalize">
                    <span
                      className={u.status === 'active' ? 'text-emerald-700' : 'text-red-700'}
                    >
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
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Role Permission Reference Matrix (PRD Section 15) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5">
        <h3 className="text-sm font-semibold text-slate-900 mb-3">
          Permission Scope by Role (Least Privilege)
        </h3>
        <div className="divide-y divide-slate-100 text-xs">
          {(
            [
              'tenant_owner',
              'farm_manager',
              'store_operator',
              'sales_operator',
              'accounts_operator',
              'employee',
            ] as UserRole[]
          ).map((r) => (
            <div key={r} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="font-semibold text-slate-800">{ROLE_LABELS[r][lang]}</span>
              <span className="text-slate-600">
                {ROLE_PERMISSIONS[r].map((s) => t.nav[s]).join(' · ')}
              </span>
            </div>
          ))}
        </div>
      </div>

      <Modal open={showInvite} onClose={() => setShowInvite(false)} title="Invite Farm Team Member">
        <form onSubmit={handleInvite} className="space-y-4">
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
                <option value="farm_manager">Farm Manager</option>
                <option value="store_operator">Store / Feed Operator</option>
                <option value="sales_operator">Sales / Accounts</option>
                <option value="accounts_operator">Accounts Operator</option>
                <option value="employee">Farm Employee</option>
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
