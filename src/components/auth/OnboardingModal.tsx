import React, { useState } from 'react';
import { useFarm } from '../../context/FarmContext';
import { Language } from '../../types/poultry';
import { Modal } from '../common/Modal';

interface OnboardingModalProps {
  open: boolean;
  onClose: () => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({ open, onClose }) => {
  const { completeOnboarding, lang } = useFarm();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [language, setLanguage] = useState<Language>(lang);
  const [farmName, setFarmName] = useState('');
  const [location, setLocation] = useState('');
  const [district, setDistrict] = useState('Pune, Maharashtra');
  const [batchCode, setBatchCode] = useState('GAV-2026-01');
  const [breed, setBreed] = useState('Deshi Gavran (Layer)');
  const [openingQuantity, setOpeningQuantity] = useState('300');
  const [error, setError] = useState('');

  const handleFinish = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Number(openingQuantity);
    if (!batchCode.trim() || !breed.trim() || !Number.isFinite(qty) || qty <= 0) {
      setError('Enter a valid batch code, breed, and positive opening bird count.');
      return;
    }
    const res = completeOnboarding({
      ownerName: ownerName.trim(),
      phone: phone.trim(),
      farmName: farmName.trim(),
      location: location.trim(),
      district: district.trim(),
      batchCode: batchCode.trim(),
      breed: breed.trim(),
      openingQuantity: qty,
      language,
    });
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setStep(1);
    setError('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="New Farm Tenant Onboarding"
      subtitle={`Step ${step} of 3 — Account, Farm Profile & First Flock Batch`}
      maxWidth="lg"
    >
      <div className="flex items-center gap-2 mb-6 text-xs font-medium text-slate-500">
        <span className={step === 1 ? 'text-emerald-700 font-semibold' : ''}>
          1. Owner Identity
        </span>
        <span aria-hidden="true">/</span>
        <span className={step === 2 ? 'text-emerald-700 font-semibold' : ''}>
          2. Farm Setup
        </span>
        <span aria-hidden="true">/</span>
        <span className={step === 3 ? 'text-emerald-700 font-semibold' : ''}>
          3. First Batch
        </span>
      </div>

      {error && (
        <div className="mb-4 px-3 py-2 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-lg">
          {error}
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Owner Full Name *
            </label>
            <input
              type="text"
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              placeholder="e.g. Mahesh Pawar"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Mobile Number *
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98230 00000"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Preferred Language
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setLanguage('en')}
                className={`flex-1 py-2 px-3 text-sm font-medium rounded-lg border ${
                  language === 'en'
                    ? 'border-emerald-700 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 text-slate-700'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setLanguage('mr')}
                className={`flex-1 py-2 px-3 text-sm font-medium rounded-lg border ${
                  language === 'mr'
                    ? 'border-emerald-700 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 text-slate-700'
                }`}
              >
                मराठी (Marathi)
              </button>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (!ownerName.trim() || !phone.trim()) {
                  setError('Please enter owner name and mobile number.');
                  return;
                }
                setError('');
                setStep(2);
              }}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
            >
              Continue
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Farm Name *</label>
            <input
              type="text"
              value={farmName}
              onChange={(e) => setFarmName(e.target.value)}
              placeholder="e.g. Shivneri Gavran Poultry Farm"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Village / Taluka Location *
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Junnar, Tal. Junnar"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">District</label>
              <input
                type="text"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Timezone / Currency
              </label>
              <input
                type="text"
                disabled
                value="Asia/Kolkata · INR (₹)"
                className="w-full px-3 py-2 text-sm bg-slate-50 text-slate-500 border border-slate-200 rounded-lg"
              />
            </div>
          </div>
          <div className="flex justify-between pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              Back
            </button>
            <button
              type="button"
              onClick={() => {
                if (!farmName.trim() || !location.trim()) {
                  setError('Please enter farm name and location.');
                  return;
                }
                setError('');
                setStep(3);
              }}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
            >
              Continue
            </button>
          </div>
        </div>
      )}

      {step === 3 && (
        <form onSubmit={handleFinish} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                First Batch Code *
              </label>
              <input
                type="text"
                value={batchCode}
                onChange={(e) => setBatchCode(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Opening Bird Count *
              </label>
              <input
                type="number"
                min={1}
                value={openingQuantity}
                onChange={(e) => setOpeningQuantity(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Breed / Country Chicken Type *
            </label>
            <input
              type="text"
              value={breed}
              onChange={(e) => setBreed(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div className="flex justify-between pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              Back
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
            >
              Launch Farm Workspace
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
};
