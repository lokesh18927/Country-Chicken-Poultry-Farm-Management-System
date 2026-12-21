import React, { useState } from 'react';
import { Building2, Plus, RotateCcw } from 'lucide-react';
import { ActionResult, useFarm } from '../../context/FarmContext';
import { FeedbackBanner } from '../common/FeedbackBanner';
import { Modal } from '../common/Modal';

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

  const [feedback, setFeedback] = useState<ActionResult | null>(null);
  const [name, setName] = useState(activeFarm.name);
  const [location, setLocation] = useState(activeFarm.location);
  const [district, setDistrict] = useState(activeFarm.district);
  const [allowNegativeStock, setAllowNegativeStock] = useState(activeFarm.allowNegativeStock);
  const [defaultEggUnit, setDefaultEggUnit] = useState(activeFarm.defaultEggUnit);

  const [showAddFarm, setShowAddFarm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newLocation, setNewLocation] = useState('');
  const [newDistrict, setNewDistrict] = useState('Maharashtra');

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const res = updateFarmProfile(activeFarm.id, {
      name,
      location,
      district,
      allowNegativeStock,
      defaultEggUnit,
    });
    setFeedback(res);
  };

  const handleCreateFarm = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createFarm({ name: newName, location: newLocation, district: newDistrict });
    setFeedback(res);
    if (res.ok) {
      setShowAddFarm(false);
      setNewName('');
      setNewLocation('');
    }
  };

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
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t.common.resetDemo}</span>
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

      {/* Multi-Farm Selector List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {tenantFarms.map((f) => {
          const isCurrent = f.id === activeFarm.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => {
                switchFarm(f.id);
                setName(f.name);
                setLocation(f.location);
                setDistrict(f.district);
                setAllowNegativeStock(f.allowNegativeStock);
                setDefaultEggUnit(f.defaultEggUnit);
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

      {/* Active Farm Settings Form */}
      <form
        onSubmit={handleSave}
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
              value={`${activeFarm.timezone} · ${activeFarm.currency}`}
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
        <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 pt-1">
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

      <Modal open={showAddFarm} onClose={() => setShowAddFarm(false)} title="Add Farm Unit">
        <form onSubmit={handleCreateFarm} className="space-y-4">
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
