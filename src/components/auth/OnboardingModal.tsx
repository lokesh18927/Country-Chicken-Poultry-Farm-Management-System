import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useFarm } from '../../context/FarmContext';
import { ApiError } from '../../services/apiClient';
import { Language } from '../../types/poultry';
import { Modal } from '../common/Modal';

interface OnboardingModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated?: () => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  open,
  onClose,
  onAuthenticated,
}) => {
  const { lang, setLang } = useFarm();
  const { isAuthenticated, register, completeOnboarding } = useAuth();

  const [step, setStep] = useState<1 | 2>(isAuthenticated ? 2 : 1);
  const [ownerName, setOwnerName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [language, setLanguage] = useState<Language>(lang);
  const [farmName, setFarmName] = useState('');
  const [location, setLocation] = useState('');
  const [district, setDistrict] = useState('Pune, Maharashtra');
  const [defaultEggUnit, setDefaultEggUnit] = useState<'piece' | 'tray_30'>('piece');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (open) {
      setStep(isAuthenticated ? 2 : 1);
      setLanguage(lang);
      setError('');
      setFieldErrors({});
    }
  }, [open, isAuthenticated, lang]);

  const validateStep1 = (): boolean => {
    const errors: Record<string, string> = {};
    if (!ownerName.trim() || ownerName.trim().length < 2) {
      errors.name = 'Please enter owner full name (at least 2 characters).';
    }
    if (!email.trim() && !phone.trim()) {
      errors.identifier = 'Provide at least an email address or mobile number.';
    }
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      errors.password = 'Password must be at least 8 characters and include letters and numbers.';
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setError('Please correct the highlighted account details.');
      return false;
    }
    setError('');
    return true;
  };

  const handleFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string> = {};
    if (!farmName.trim() || farmName.trim().length < 2) {
      errors.farmName = 'Please enter a valid farm name.';
    }
    if (!location.trim() || location.trim().length < 2) {
      errors.location = 'Please enter village / taluka location.';
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setError('Please complete the required farm setup fields.');
      return;
    }

    setError('');
    setFieldErrors({});
    setIsSubmitting(true);

    try {
      if (isAuthenticated) {
        const res = await completeOnboarding({
          farmName: farmName.trim(),
          tenantName: farmName.trim(),
          location: location.trim(),
          district: district.trim() || 'Pune, Maharashtra',
          defaultEggUnit,
          locale: language,
        });
        setLang(res.user.locale);
      } else {
        const res = await register({
          name: ownerName.trim(),
          email: email.trim() || undefined,
          phone: phone.trim() || undefined,
          password,
          locale: language,
          rememberMe: true,
          farmName: farmName.trim(),
          tenantName: farmName.trim(),
          location: location.trim(),
          district: district.trim() || 'Pune, Maharashtra',
          defaultEggUnit,
        });
        setLang(res.user.locale);
      }

      setOwnerName('');
      setEmail('');
      setPhone('');
      setPassword('');
      setFarmName('');
      setLocation('');
      setStep(1);
      onAuthenticated?.();
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFieldErrors(err.fieldErrors);
        if (
          err.fieldErrors.name ||
          err.fieldErrors.email ||
          err.fieldErrors.phone ||
          err.fieldErrors.identifier ||
          err.fieldErrors.password
        ) {
          setStep(1);
        }
      } else {
        setError('Unable to complete onboarding right now. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isAuthenticated ? 'Complete Farm Setup' : 'New Farm Tenant Onboarding'}
      subtitle={
        isAuthenticated
          ? 'Register your farm organization and initial operating unit.'
          : `Step ${step} of 2 — Owner Account & Farm Profile`
      }
      maxWidth="lg"
    >
      {!isAuthenticated && (
        <div className="flex items-center gap-2 mb-6 text-xs font-medium text-slate-500">
          <span className={step === 1 ? 'text-emerald-700 font-semibold' : ''}>
            1. Owner Account
          </span>
          <span aria-hidden="true">/</span>
          <span className={step === 2 ? 'text-emerald-700 font-semibold' : ''}>
            2. Farm Profile
          </span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-4 px-3 py-2 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-lg"
        >
          {error}
        </div>
      )}

      {step === 1 && !isAuthenticated && (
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
            {fieldErrors.name && <p className="mt-1 text-xs text-red-700">{fieldErrors.name}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Email Address
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="owner@myfarm.in"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              {fieldErrors.email && (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.email}</p>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Mobile Number
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98230 00000"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
              {fieldErrors.phone && (
                <p className="mt-1 text-xs text-red-700">{fieldErrors.phone}</p>
              )}
            </div>
          </div>
          {fieldErrors.identifier && (
            <p className="-mt-2 text-xs text-red-700">{fieldErrors.identifier}</p>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Password *
            </label>
            <input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 chars with letters & numbers"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            {fieldErrors.password && (
              <p className="mt-1 text-xs text-red-700">{fieldErrors.password}</p>
            )}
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
                if (validateStep1()) setStep(2);
              }}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg"
            >
              Continue
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <form onSubmit={handleFinish} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Farm Name *</label>
            <input
              type="text"
              value={farmName}
              disabled={isSubmitting}
              onChange={(e) => setFarmName(e.target.value)}
              placeholder="e.g. Shivneri Gavran Poultry Farm"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            {fieldErrors.farmName && (
              <p className="mt-1 text-xs text-red-700">{fieldErrors.farmName}</p>
            )}
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Village / Taluka Location *
            </label>
            <input
              type="text"
              value={location}
              disabled={isSubmitting}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. Junnar, Tal. Junnar"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            {fieldErrors.location && (
              <p className="mt-1 text-xs text-red-700">{fieldErrors.location}</p>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">District</label>
              <input
                type="text"
                value={district}
                disabled={isSubmitting}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Default Egg Unit
              </label>
              <select
                value={defaultEggUnit}
                disabled={isSubmitting}
                onChange={(e) => setDefaultEggUnit(e.target.value as 'piece' | 'tray_30')}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 bg-white"
              >
                <option value="piece">Individual Egg (Piece)</option>
                <option value="tray_30">Tray (30 Eggs)</option>
              </select>
            </div>
          </div>
          <div className="px-3 py-2 text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg">
            Timezone / Currency: <span className="font-medium">Asia/Kolkata · INR (₹)</span>
          </div>
          <div className="flex justify-between pt-3 border-t border-slate-200">
            {!isAuthenticated ? (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setStep(1)}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
              >
                Back
              </button>
            ) : (
              <button
                type="button"
                disabled={isSubmitting}
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-70 rounded-lg inline-flex items-center gap-2"
            >
              {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {isSubmitting ? 'Creating Farm…' : 'Create Account & Launch'}
              </span>
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
};
