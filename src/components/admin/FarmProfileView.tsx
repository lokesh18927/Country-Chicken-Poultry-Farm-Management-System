import React, { useCallback, useEffect, useState } from 'react';
import { Building2, Plus } from 'lucide-react';
import { ActionResult, useFarm } from '../../context/FarmContext';
import { useAuth } from '../../context/AuthContext';
import { ApiError } from '../../services/apiClient';
import {
  FarmProfileDto,
  TenantProfileDto,
  organizationApi,
} from '../../services/organizationApi';
import { FeedbackBanner } from '../common/FeedbackBanner';
import { Modal } from '../common/Modal';

type Feedback = ActionResult | null;

function errorFeedback(error: unknown): ActionResult {
  if (error instanceof ApiError) {
    return { ok: false, message: error.message };
  }
  return { ok: false, message: 'Unexpected error while saving farm configuration.' };
}

export const FarmProfileView: React.FC = () => {
  const {
    t,
    activeFarm,
    tenantFarms,
    switchFarm,
    updateFarmProfile,
    createFarm,
    resetDemoData,
  } = useFarm();
  const { isAuthenticated, reloadContext, setActiveFarmId } = useAuth();

  // ----- Live backend state (authenticated sessions) -----
  const [liveFarms, setLiveFarms] = useState<FarmProfileDto[] | null>(null);
  const [liveTenant, setLiveTenant] = useState<TenantProfileDto | null>(null);
  const [liveLoading, setLiveLoading] = useState(true);
  const [liveError, setLiveError] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<Feedback>(null);

  const [selectedFarmId, setSelectedFarmId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [district, setDistrict] = useState('');
  const [allowNegativeStock, setAllowNegativeStock] = useState(false);
  const [defaultEggUnit, setDefaultEggUnit] = useState<'piece' | 'tray_30'>('piece');
  const [lowStockAlertEnabled, setLowStockAlertEnabled] = useState(true);

  const [tenantName, setTenantName] = useState('');
  const [tenantDistrict, setTenantDistrict] = useState('');

  const [showAddFarm, setShowAddFarm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newLocation, setNewLocation] = useState('');
  const [newDistrict, setNewDistrict] = useState('Maharashtra');

  const applyFarmForm = useCallback((farm: FarmProfileDto) => {
    setSelectedFarmId(farm.id);
    setName(farm.name);
    setLocation(farm.location);
    setDistrict(farm.district);
    setAllowNegativeStock(farm.allowNegativeStock);
    setDefaultEggUnit(farm.defaultEggUnit);
    setLowStockAlertEnabled(farm.lowStockAlertEnabled);
  }, []);

  const reloadLive = useCallback(async () => {
    setLiveLoading(true);
    setLiveError(null);
    try {
      const [farmsResult, tenantResult] = await Promise.all([
        organizationApi.listFarms(),
        organizationApi.getTenantProfile(),
      ]);
      setLiveFarms(farmsResult.farms);
      setLiveTenant(tenantResult.tenant);
      setTenantName(tenantResult.tenant.name);
      setTenantDistrict(tenantResult.tenant.district);
      const preferred =
        farmsResult.farms.find((farm) => farm.id === selectedFarmId) ?? farmsResult.farms[0];
      if (preferred) applyFarmForm(preferred);
    } catch (error) {
      setLiveError(error instanceof ApiError ? error.message : 'Failed to load farm configuration.');
    } finally {
      setLiveLoading(false);
    }
  }, [applyFarmForm, selectedFarmId]);

  useEffect(() => {
    if (!isAuthenticated) return;
    void reloadLive();
    // reloadLive intentionally re-runs only when authentication flips.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  // ----- Demo workspace state (pre-auth preview mode) -----
  const [demoName, setDemoName] = useState(activeFarm.name);
  const [demoLocation, setDemoLocation] = useState(activeFarm.location);
  const [demoDistrict, setDemoDistrict] = useState(activeFarm.district);
  const [demoAllowNegative, setDemoAllowNegative] = useState(activeFarm.allowNegativeStock);
  const [demoEggUnit, setDemoEggUnit] = useState<'piece' | 'tray_30'>(activeFarm.defaultEggUnit);

  const handleDemoSave = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(
      updateFarmProfile(activeFarm.id, {
        name: demoName,
        location: demoLocation,
        district: demoDistrict,
        allowNegativeStock: demoAllowNegative,
        defaultEggUnit: demoEggUnit,
      })
    );
  };

  // ----- Live handlers -----
  const handleLiveSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFarmId) return;
    try {
      await organizationApi.updateFarm(selectedFarmId, {
        name,
        location,
        district,
        allowNegativeStock,
        defaultEggUnit,
        lowStockAlertEnabled,
      });
      setFeedback({ ok: true, message: 'Farm profile updated.' });
      await reloadLive();
      await reloadContext();
    } catch (error) {
      setFeedback(errorFeedback(error));
    }
  };

  const handleTenantSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const patch: { name?: string; district?: string } = {};
      if (liveTenant && tenantName.trim() !== liveTenant.name) patch.name = tenantName.trim();
      if (liveTenant && tenantDistrict.trim() !== liveTenant.district)
        patch.district = tenantDistrict.trim();
      if (Object.keys(patch).length === 0) {
        setFeedback({ ok: false, message: 'No organization changes to save.' });
        return;
      }
      await organizationApi.updateTenantProfile(patch);
      setFeedback({ ok: true, message: 'Organization profile updated.' });
      await reloadLive();
      await reloadContext();
    } catch (error) {
      setFeedback(errorFeedback(error));
    }
  };

  const handleLiveCreateFarm = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { farm } = await organizationApi.createFarm({
        name: newName,
        location: newLocation,
        district: newDistrict,
      });
      setFeedback({ ok: true, message: `Farm "${farm.name}" created.`, id: farm.id });
      setShowAddFarm(false);
      setNewName('');
      setNewLocation('');
      await reloadLive();
      await reloadContext();
    } catch (error) {
      setFeedback(errorFeedback(error));
    }
  };

  const handleDemoCreateFarm = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createFarm({ name: newName, location: newLocation, district: newDistrict });
    setFeedback(res);
    if (res.ok) {
      setShowAddFarm(false);
      setNewName('');
      setNewLocation('');
    }
  };

  if (isAuthenticated) {
    return (
      <div className="space-y-6">
        <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">{t.nav.farm_profile}</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Multi-farm configuration, regional timezone, and stock ledger rules
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddFarm(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg min-h-[40px]"
          >
            <Plus className="w-4 h-4" />
            <span>Add Farm Unit</span>
          </button>
        </div>

        {liveLoading && (
          <p className="text-sm text-slate-500">Loading farm configuration…</p>
        )}
        {liveError && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">
            {liveError}
          </div>
        )}

        {!liveLoading && !liveError && liveFarms && liveFarms.length === 0 && (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
            No farm units exist yet. Add your first farm unit to begin recording operations.
          </div>
        )}

        {liveTenant && (
          <form
            onSubmit={handleTenantSave}
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 max-w-2xl"
          >
            <h3 className="text-sm font-semibold text-slate-900">Farm Organization Profile</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Organization Name *
                </label>
                <input
                  type="text"
                  required
                  value={tenantName}
                  onChange={(e) => setTenantName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  District *
                </label>
                <input
                  type="text"
                  required
                  value={tenantDistrict}
                  onChange={(e) => setTenantDistrict(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs text-slate-600">
              <div>
                <span className="block text-slate-400">Owner</span>
                {liveTenant.owner.name}
              </div>
              <div>
                <span className="block text-slate-400">Farm Units</span>
                {liveTenant.farmCount}
              </div>
              <div>
                <span className="block text-slate-400">Team Members</span>
                {liveTenant.memberCount}
              </div>
              <div>
                <span className="block text-slate-400">License</span>
                {liveTenant.licenseType.replace(/_/g, ' ')}
              </div>
            </div>
            <div className="pt-3 border-t border-slate-200 flex justify-end">
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
              >
                {t.common.save}
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(liveFarms ?? []).map((farm) => {
            const isCurrent = farm.id === selectedFarmId;
            return (
              <button
                key={farm.id}
                type="button"
                onClick={() => {
                  applyFarmForm(farm);
                  setActiveFarmId(farm.id);
                }}
                className={`text-left p-5 rounded-xl border transition-colors ${
                  isCurrent
                    ? 'bg-emerald-50/50 border-emerald-700'
                    : 'bg-white border-slate-200 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-slate-900 text-sm">
                    <Building2 className="w-4 h-4 text-emerald-700" />
                    <span>{farm.name}</span>
                  </div>
                  {isCurrent && (
                    <span className="text-xs font-medium text-emerald-700">Selected</span>
                  )}
                </div>
                <div className="text-xs text-slate-500 mt-1">
                  {farm.location} · {farm.district} · {farm.timezone}
                </div>
              </button>
            );
          })}
        </div>

        {selectedFarmId && (
          <form
            onSubmit={handleLiveSave}
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 max-w-2xl"
          >
            <h3 className="text-sm font-semibold text-slate-900">Active Farm Configuration</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Farm Name *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">District *</label>
                <input
                  type="text"
                  required
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Location *</label>
              <input
                type="text"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Timezone & Currency (Locked)
                </label>
                <input
                  type="text"
                  disabled
                  value="Asia/Kolkata · INR"
                  className="w-full px-3 py-2 text-sm bg-slate-50 text-slate-500 border border-slate-200 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Default Egg Packing Unit
                </label>
                <select
                  value={defaultEggUnit}
                  onChange={(e) => setDefaultEggUnit(e.target.value as 'piece' | 'tray_30')}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                >
                  <option value="piece">Individual Eggs (Piece)</option>
                  <option value="tray_30">Tray (30 Eggs)</option>
                </select>
              </div>
            </div>
            <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={lowStockAlertEnabled}
                onChange={(e) => setLowStockAlertEnabled(e.target.checked)}
                className="rounded border-slate-300 text-emerald-700"
              />
              <span>Enable low-stock alerting for feed, fodder and medicine items</span>
            </label>
            <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={allowNegativeStock}
                onChange={(e) => setAllowNegativeStock(e.target.checked)}
                className="rounded border-slate-300 text-emerald-700"
              />
              <span>
                Allow authorized negative stock on feed/egg issue (blocked by default for data
                integrity)
              </span>
            </label>
            <div className="pt-3 border-t border-slate-200 flex justify-end">
              <button
                type="submit"
                className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
              >
                {t.common.save}
              </button>
            </div>
          </form>
        )}

        <Modal open={showAddFarm} onClose={() => setShowAddFarm(false)} title="Add Farm Unit">
          <form onSubmit={handleLiveCreateFarm} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Farm Name *</label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Sahyadri Layer Shed #2"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Village / Address *
              </label>
              <input
                type="text"
                required
                value={newLocation}
                onChange={(e) => setNewLocation(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">District *</label>
              <input
                type="text"
                required
                value={newDistrict}
                onChange={(e) => setNewDistrict(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setShowAddFarm(false)}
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
  }

  // ----- Demo (pre-auth) rendering preserved from the workspace preview -----
  return (
    <div className="space-y-6">
      <FeedbackBanner feedback={feedback} onDismiss={() => setFeedback(null)} />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">{t.nav.farm_profile}</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Multi-farm configuration, regional timezone, and stock ledger rules
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={resetDemoData}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg min-h-[40px]"
          >
            {t.common.resetDemo}
          </button>
          <button
            type="button"
            onClick={() => setShowAddFarm(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg min-h-[40px]"
          >
            <Plus className="w-4 h-4" />
            <span>Add Farm Unit</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {tenantFarms.map((f) => {
          const isCurrent = f.id === activeFarm.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                switchFarm(f.id);
                setDemoName(f.name);
                setDemoLocation(f.location);
                setDemoDistrict(f.district);
                setDemoAllowNegative(f.allowNegativeStock);
                setDemoEggUnit(f.defaultEggUnit);
              }}
              className={`text-left p-5 rounded-xl border transition-colors ${
                isCurrent
                  ? 'bg-emerald-50/50 border-emerald-700'
                  : 'bg-white border-slate-200 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-slate-900 text-sm">
                  <Building2 className="w-4 h-4 text-emerald-700" />
                  <span>{f.name}</span>
                </div>
                {isCurrent && (
                  <span className="text-xs font-medium text-emerald-700">Selected</span>
                )}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                {f.location} · {f.district} · {f.timezone}
              </div>
            </button>
          );
        })}
      </div>

      <form
        onSubmit={handleDemoSave}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 max-w-2xl"
      >
        <h3 className="text-sm font-semibold text-slate-900">Active Farm Configuration</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Farm Name *</label>
            <input
              type="text"
              required
              value={demoName}
              onChange={(e) => setDemoName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">District *</label>
            <input
              type="text"
              required
              value={demoDistrict}
              onChange={(e) => setDemoDistrict(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Location *</label>
          <input
            type="text"
            required
            value={demoLocation}
            onChange={(e) => setDemoLocation(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Timezone & Currency (Locked)
            </label>
            <input
              type="text"
              disabled
              value={`${activeFarm.timezone} · ${activeFarm.currency}`}
              className="w-full px-3 py-2 text-sm bg-slate-50 text-slate-500 border border-slate-200 rounded-lg font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Default Egg Packing Unit
            </label>
            <select
              value={demoEggUnit}
              onChange={(e) => setDemoEggUnit(e.target.value as 'piece' | 'tray_30')}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            >
              <option value="piece">Individual Eggs (Piece)</option>
              <option value="tray_30">Tray (30 Eggs)</option>
            </select>
          </div>
        </div>
        <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 pt-1">
          <input
            type="checkbox"
            checked={demoAllowNegative}
            onChange={(e) => setDemoAllowNegative(e.target.checked)}
            className="rounded border-slate-300 text-emerald-700"
          />
          <span>
            Allow authorized negative stock on feed/egg issue (blocked by default for data
            integrity)
          </span>
        </label>
        <div className="pt-3 border-t border-slate-200 flex justify-end">
          <button
            type="submit"
            className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
          >
            {t.common.save}
          </button>
        </div>
      </form>

      <Modal open={showAddFarm} onClose={() => setShowAddFarm(false)} title="Add Farm Unit">
        <form onSubmit={handleDemoCreateFarm} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Farm Name *</label>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Sahyadri Layer Shed #2"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Village / Address *
            </label>
            <input
              type="text"
              required
              value={newLocation}
              onChange={(e) => setNewLocation(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">District *</label>
            <input
              type="text"
              required
              value={newDistrict}
              onChange={(e) => setNewDistrict(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setShowAddFarm(false)}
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
