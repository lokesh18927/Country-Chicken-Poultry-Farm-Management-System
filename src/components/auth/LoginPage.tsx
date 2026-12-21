import React, { useState } from 'react';
import { ArrowLeft, Bird, Eye, EyeOff, Lock, Mail } from 'lucide-react';
import { useFarm } from '../../context/FarmContext';

interface LoginPageProps {
  onOpenOnboarding: () => void;
  onBackToWorkspace: () => void;
}

const COPY = {
  en: {
    title: 'Sign in to DeshiFlock',
    subtitle: 'Access your country chicken poultry farm operations workspace.',
    identifierLabel: 'Email or Mobile Number',
    identifierPlaceholder: 'e.g. rajendra@sahyadrigavran.in or +91 98230 44120',
    passwordLabel: 'Password',
    passwordPlaceholder: 'Enter your password',
    rememberMe: 'Keep me signed in on this device',
    submit: 'Sign In',
    newFarmPrompt: 'Setting up a new farm?',
    registerFarm: 'Start Farm Onboarding',
    backToWorkspace: 'Return to Demo Workspace',
    validationError: 'Please enter both your email/mobile number and password.',
    authPendingNotice:
      'Login form validated. Backend authentication is scheduled as the next module and is not connected yet.',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
  },
  mr: {
    title: 'DeshiFlock मध्ये लॉगिन करा',
    subtitle: 'तुमच्या देशी कुक्कुटपालन फार्म व्यवस्थापनात प्रवेश करा.',
    identifierLabel: 'ईमेल किंवा मोबाईल क्रमांक',
    identifierPlaceholder: 'उदा. rajendra@sahyadrigavran.in किंवा +91 98230 44120',
    passwordLabel: 'पासवर्ड',
    passwordPlaceholder: 'तुमचा पासवर्ड टाका',
    rememberMe: 'या डिव्हाइसवर साइन इन ठेवा',
    submit: 'लॉगिन करा',
    newFarmPrompt: 'नवीन फार्म सुरू करत आहात का?',
    registerFarm: 'नवीन फार्म नोंदणी करा',
    backToWorkspace: 'डेमो वर्कस्पेसवर परत जा',
    validationError: 'कृपया ईमेल/मोबाईल क्रमांक आणि पासवर्ड दोन्ही टाका.',
    authPendingNotice:
      'लॉगिन माहिती तपासली गेली आहे. बॅकएंड ऑथेंटिकेशन मॉड्यूल पुढील टप्प्यात जोडले जाईल.',
    showPassword: 'पासवर्ड दाखवा',
    hidePassword: 'पासवर्ड लपवा',
  },
} as const;

export const LoginPage: React.FC<LoginPageProps> = ({
  onOpenOnboarding,
  onBackToWorkspace,
}) => {
  const { lang, setLang, t } = useFarm();
  const copy = COPY[lang];

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password.trim()) {
      setNotice('');
      setError(copy.validationError);
      return;
    }
    setError('');
    setNotice(copy.authPendingNotice);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between p-4 sm:p-6">
      <header className="w-full max-w-5xl mx-auto flex items-center justify-between">
        <button
          type="button"
          onClick={onBackToWorkspace}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 px-2 py-1.5 rounded-lg hover:bg-slate-100 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{copy.backToWorkspace}</span>
        </button>

        <div
          className="flex items-center p-0.5 bg-white border border-slate-200 rounded-lg"
          role="group"
          aria-label="Language selection"
        >
          <button
            type="button"
            onClick={() => setLang('en')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
              lang === 'en'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            EN
          </button>
          <button
            type="button"
            onClick={() => setLang('mr')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
              lang === 'mr'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            मराठी
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center py-8">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-xs p-6 sm:p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
              <Bird className="w-5 h-5" />
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-slate-900 block leading-tight">
                DeshiFlock
              </span>
              <span className="text-xs text-slate-500">{t.appTagline}</span>
            </div>
          </div>

          <div className="mb-6">
            <h1 className="text-xl font-semibold text-slate-900">{copy.title}</h1>
            <p className="text-sm text-slate-600 mt-1">{copy.subtitle}</p>
          </div>

          {error && (
            <div
              role="alert"
              className="mb-4 px-3 py-2.5 text-xs font-medium text-red-800 bg-red-50 border border-red-200 rounded-lg"
            >
              {error}
            </div>
          )}

          {notice && (
            <div
              role="status"
              className="mb-4 px-3 py-2.5 text-xs font-medium text-amber-900 bg-amber-50 border border-amber-200 rounded-lg"
            >
              {notice}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="login-identifier"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                {copy.identifierLabel}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-identifier"
                  name="identifier"
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={copy.identifierPlaceholder}
                  className="w-full pl-9 pr-3 py-2.5 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-medium text-slate-700 mb-1"
              >
                {copy.passwordLabel}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={copy.passwordPlaceholder}
                  className="w-full pl-9 pr-10 py-2.5 text-sm text-slate-900 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? copy.hidePassword : copy.showPassword}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              <span>{copy.rememberMe}</span>
            </label>

            <button
              type="submit"
              className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors min-h-[42px]"
            >
              {copy.submit}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-200 text-center space-y-2">
            <p className="text-xs text-slate-500">{copy.newFarmPrompt}</p>
            <button
              type="button"
              onClick={onOpenOnboarding}
              className="text-sm font-medium text-emerald-700 hover:text-emerald-800 hover:underline"
            >
              {copy.registerFarm}
            </button>
          </div>
        </div>
      </main>

      <footer className="text-center text-xs text-slate-400 py-2">
        DeshiFlock · Asia/Kolkata · INR (₹)
      </footer>
    </div>
  );
};
