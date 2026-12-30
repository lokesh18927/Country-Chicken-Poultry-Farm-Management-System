import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  ChevronRight,
  Eye,
  EyeOff,
  Globe,
  Info,
  Layers,
  Loader2,
  Lock,
  Mail,
  Phone,
  Receipt,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useFarm } from '../../context/FarmContext';
import { ApiError } from '../../services/apiClient';

interface LoginPageProps {
  onOpenOnboarding: () => void;
  onSuccess: () => void;
  onBackToWorkspace: () => void;
}

const COPY = {
  en: {
    eyebrow: 'Country Chicken Farm Platform',
    heroTitle: 'Modern operations for every Gavran poultry farm.',
    heroSubtitle:
      'Track flock batches, daily egg collection, feed & hydroponic fodder, sales billing, and profitability in one bilingual workspace.',
    features: [
      {
        title: 'Flock Ledgers',
        desc: 'Append-only counts & mortality',
        icon: Layers,
      },
      {
        title: 'Egg & Sales',
        desc: 'Reconciled stock & invoices',
        icon: Receipt,
      },
      {
        title: 'Multi-Farm RBAC',
        desc: 'Strict tenant & role security',
        icon: ShieldCheck,
      },
    ],
    regionBadge: 'Maharashtra · India',
    localeMeta: 'English & मराठी Bilingual',
    secureBadge: 'DeshiFlock Access',
    title: 'Welcome Back',
    subtitle: 'Sign in to your DeshiFlock workspace',
    identifierLabel: 'Email or Mobile Number',
    identifierPlaceholder: 'e.g. rajendra@sahyadrigavran.in or +91 98230 44120',
    passwordLabel: 'Password',
    passwordPlaceholder: 'Enter your password',
    capsLockWarning: 'Caps Lock is on',
    rememberMe: 'Remember me',
    forgotPassword: 'Forgot password?',
    forgotTitle: 'Password Reset Help',
    forgotBody:
      'Automated email/SMS password reset is not enabled on this deployment yet. Please contact your Farm Owner or Platform Administrator to reset access, or update your password from Account Settings once signed in.',
    forgotClose: 'Got it',
    submit: 'Sign In',
    submitting: 'Signing in…',
    divider: 'New to DeshiFlock?',
    newFarmTitle: 'Create New Farm Account',
    newFarmDesc: 'Register your poultry farm unit as owner',
    backToWorkspace: 'Explore Demo Workspace',
    validationBoth: 'Please enter both your email/mobile number and password.',
    validationIdentifier: 'Enter your registered email address or mobile number.',
    validationPassword: 'Enter your account password.',
    genericError: 'Unable to sign in right now. Please check your connection and try again.',
    securityFooter: 'Protected with scrypt hashing, rotating sessions & tenant isolation.',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    mobileTagline: 'Gavran Poultry Management',
  },
  mr: {
    eyebrow: 'देशी कुक्कुटपालन व्यवस्थापन प्रणाली',
    heroTitle: 'प्रत्येक गावरान पोल्ट्री फार्मसाठी आधुनिक व्यवस्थापन.',
    heroSubtitle:
      'बॅच नोंदणी, दैनंदिन अंडी संकलन, खाद्य व हायड्रोपोनिक चारा, विक्री बिलिंग आणि नफा-तोटा एकाच द्विभाषिक वर्कस्पेसमध्ये.',
    features: [
      {
        title: 'पक्ष्यांची नोंदवही',
        desc: 'अचूक संख्या आणि मरतूक नोंद',
        icon: Layers,
      },
      {
        title: 'अंडी व विक्री',
        desc: 'स्टॉक ताळमेळ आणि बिलिंग',
        icon: Receipt,
      },
      {
        title: 'सुरक्षित भूमिका',
        desc: 'मल्टी-फार्म व रोल नियंत्रण',
        icon: ShieldCheck,
      },
    ],
    regionBadge: 'महाराष्ट्र · भारत',
    localeMeta: 'English व मराठी द्विभाषिक',
    secureBadge: 'DeshiFlock प्रवेश',
    title: 'पुन्हा स्वागत आहे',
    subtitle: 'तुमच्या DeshiFlock वर्कस्पेसमध्ये लॉगिन करा',
    identifierLabel: 'ईमेल किंवा मोबाईल क्रमांक',
    identifierPlaceholder: 'उदा. rajendra@sahyadrigavran.in किंवा +91 98230 44120',
    passwordLabel: 'पासवर्ड',
    passwordPlaceholder: 'तुमचा पासवर्ड टाका',
    capsLockWarning: 'कॅप्स लॉक सुरू आहे',
    rememberMe: 'लॉगिन लक्षात ठेवा',
    forgotPassword: 'पासवर्ड विसरलात?',
    forgotTitle: 'पासवर्ड रीसेट मदत',
    forgotBody:
      'सध्या स्वयंचलित ईमेल/SMS पासवर्ड रीसेट उपलब्ध नाही. कृपया पासवर्ड रीसेटसाठी तुमच्या फार्म मालक किंवा अ‍ॅडमिनिस्ट्रेटरशी संपर्क साधा, किंवा लॉगिन केल्यानंतर सेटिंग्जमधून पासवर्ड बदला.',
    forgotClose: 'समजले',
    submit: 'लॉगिन करा',
    submitting: 'लॉगिन होत आहे…',
    divider: 'DeshiFlock वर नवीन आहात?',
    newFarmTitle: 'नवीन फार्म खाते तयार करा',
    newFarmDesc: 'मालक म्हणून तुमचा पोल्ट्री फार्म नोंदवा',
    backToWorkspace: 'डेमो वर्कस्पेस पहा',
    validationBoth: 'कृपया ईमेल/मोबाईल क्रमांक आणि पासवर्ड दोन्ही टाका.',
    validationIdentifier: 'तुमचा नोंदणीकृत ईमेल किंवा मोबाईल क्रमांक टाका.',
    validationPassword: 'तुमचा पासवर्ड टाका.',
    genericError: 'सध्या लॉगिन करता येत नाही. कृपया इंटरनेट तपासून पुन्हा प्रयत्न करा.',
    securityFooter: 'scrypt पासवर्ड सुरक्षा, रोटेटिंग सत्र आणि स्वतंत्र फार्म डेटा संरक्षण.',
    showPassword: 'पासवर्ड दाखवा',
    hidePassword: 'पासवर्ड लपवा',
    mobileTagline: 'गावरान पोल्ट्री व्यवस्थापन',
  },
} as const;

const BrandEmblem: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M25.5 7.5C20.2 7.2 14.5 9.8 11.1 14.8C8.8 18.2 7.6 22.1 7.2 25.2C10.4 24.8 14.4 23.6 17.8 21.1C22.4 17.7 25.2 12.6 25.5 7.5Z"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M7.5 25L19.5 13"
      stroke="currentColor"
      strokeWidth="2.1"
      strokeLinecap="round"
    />
    <circle cx="19.8" cy="12.2" r="1.4" fill="currentColor" />
    <path
      d="M11 21.5H15.5M14.5 17.8H18.5"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
    />
  </svg>
);

export const LoginPage: React.FC<LoginPageProps> = ({
  onOpenOnboarding,
  onSuccess,
  onBackToWorkspace,
}) => {
  const { lang, setLang } = useFarm();
  const { login } = useAuth();
  const copy = COPY[lang];

  const [loginMode, setLoginMode] = useState<'select' | 'admin' | 'farm'>('select');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotHelp, setShowForgotHelp] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [heroLoaded, setHeroLoaded] = useState(false);
  const [heroFailed, setHeroFailed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const trimmedId = identifier.trim();
  const looksLikePhone = loginMode === 'farm' && /^[\d+\s()-]+$/.test(trimmedId) && trimmedId.length > 0;

  const switchMode = (next: 'select' | 'admin' | 'farm') => {
    setLoginMode(next);
    setIdentifier('');
    setPassword('');
    setShowPassword(false);
    setCapsLockOn(false);
    setError('');
    setFieldErrors({});
  };

  const handlePasswordKeyEvent = (e: React.KeyboardEvent<HTMLInputElement>) => {
    setCapsLockOn(e.getModifierState?.('CapsLock') ?? false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loginMode === 'select') return;
    const isAdminMode = loginMode === 'admin';
    const nextFieldErrors: Record<string, string> = {};
    if (!trimmedId) {
      nextFieldErrors.identifier = isAdminMode
        ? lang === 'mr'
          ? 'तुमचा अ‍ॅडमिन ईमेल पत्ता टाका.'
          : 'Enter your administrator email address.'
        : copy.validationIdentifier;
    } else if (isAdminMode && !trimmedId.includes('@')) {
      nextFieldErrors.identifier =
        lang === 'mr' ? 'वैध ईमेल पत्ता टाका.' : 'Please enter a valid email address.';
    }
    if (!password) {
      nextFieldErrors.password = copy.validationPassword;
    }
    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      setError(
        nextFieldErrors.identifier && nextFieldErrors.password
          ? copy.validationBoth
          : (nextFieldErrors.identifier ?? nextFieldErrors.password ?? copy.validationBoth)
      );
      return;
    }

    setError('');
    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const payload = await login({
        identifier: trimmedId,
        password,
        rememberMe: isAdminMode ? false : rememberMe,
        loginScope: loginMode,
      });
      setLang(payload.user.locale);
      onSuccess();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        setFieldErrors(err.fieldErrors);
      } else {
        setError(copy.genericError);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[#041d14] text-white flex flex-col">
      {/* Full-Screen HD Country Chicken Farm Background */}
      <div className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden">
        {!heroFailed && (
          <img
            src="/assets/login-hero.jpg"
            alt=""
            aria-hidden="true"
            onLoad={() => setHeroLoaded(true)}
            onError={() => setHeroFailed(true)}
            className={`w-full h-full object-cover object-center transition-all duration-1000 ${
              heroLoaded ? 'opacity-100 scale-100' : 'opacity-0 scale-105'
            }`}
          />
        )}

        {/* Rich dark forest-green gradient overlay for crisp text contrast while keeping the farm vivid */}
        <div
          className="absolute inset-0"
          style={{
            background: heroFailed
              ? 'radial-gradient(circle at 20% 25%, rgba(16, 185, 129, 0.25), transparent 55%), linear-gradient(145deg, #041d14 0%, #093525 50%, #03150e 100%)'
              : 'linear-gradient(105deg, rgba(3, 21, 14, 0.86) 0%, rgba(5, 31, 21, 0.62) 45%, rgba(4, 24, 16, 0.56) 72%, rgba(3, 18, 12, 0.78) 100%)',
          }}
        />
        {/* Subtle top/bottom vignette for utility bar & footer */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(2, 16, 11, 0.52) 0%, rgba(2, 16, 11, 0.04) 24%, rgba(2, 16, 11, 0.06) 72%, rgba(2, 16, 11, 0.68) 100%)',
          }}
        />
      </div>

      {/* Top Glass Header Bar */}
      <header className="relative z-10 w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 pt-5 sm:pt-6 pb-2 flex items-center justify-between gap-4">
        {/* Brand Identity */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-[#072b1e]/70 backdrop-blur-md border border-emerald-200/25 flex items-center justify-center text-emerald-300 shadow-lg shadow-black/25 shrink-0">
            <BrandEmblem className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <div className="min-w-0">
            <span className="text-lg sm:text-xl font-bold tracking-tight text-white block leading-none">
              DeshiFlock
            </span>
            <span className="text-[11px] sm:text-xs text-emerald-100/80 mt-1 block font-medium truncate">
              {copy.mobileTagline}
            </span>
          </div>
        </div>

        {/* Right Controls: Demo Workspace + Language Switch */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onBackToWorkspace}
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-medium text-emerald-50 bg-[#052419]/55 hover:bg-[#052419]/80 backdrop-blur-md border border-white/20 hover:border-emerald-300/40 transition-all shadow-sm"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-emerald-300" />
            <span>{copy.backToWorkspace}</span>
          </button>

          <div
            className="inline-flex items-center p-0.5 rounded-full bg-[#052419]/60 backdrop-blur-md border border-white/20 shadow-sm"
            role="group"
            aria-label="Language selection"
          >
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-full transition-all ${
                lang === 'en'
                  ? 'bg-emerald-500 text-[#031c13] shadow-xs'
                  : 'text-emerald-50/85 hover:text-white'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLang('mr')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-full transition-all ${
                lang === 'mr'
                  ? 'bg-emerald-500 text-[#031c13] shadow-xs'
                  : 'text-emerald-50/85 hover:text-white'
              }`}
            >
              मराठी
            </button>
          </div>
        </div>
      </header>

      {/* Main Centered Content Area */}
      <main className="relative z-10 flex-1 w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 py-6 sm:py-10 flex items-center">
        <div className="w-full grid lg:grid-cols-12 gap-8 lg:gap-10 xl:gap-14 items-center">
          {/* Left Editorial Identity (Desktop & Large Laptop) */}
          <section className="hidden lg:flex lg:col-span-6 xl:col-span-7 flex-col justify-center space-y-8 pr-2 xl:pr-8 df-fade-up">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/20 backdrop-blur-md border border-emerald-300/30 text-emerald-100 text-xs font-semibold tracking-wide">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" aria-hidden="true" />
                  {copy.eyebrow}
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#041f15]/55 backdrop-blur-md border border-white/15 text-xs font-medium text-emerald-50/90">
                  <Globe className="w-3.5 h-3.5 text-emerald-300" />
                  {copy.regionBadge}
                </span>
              </div>

              <h2 className="text-4xl xl:text-[3.1rem] font-bold tracking-tight leading-[1.1] text-white drop-shadow-sm text-balance max-w-2xl">
                {copy.heroTitle}
              </h2>

              <p className="text-[15px] xl:text-base text-emerald-50/90 leading-relaxed max-w-xl drop-shadow-xs">
                {copy.heroSubtitle}
              </p>
            </div>

            {/* Subtle Translucent Feature Strip */}
            <div className="grid grid-cols-3 gap-3.5 max-w-2xl">
              {copy.features.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="rounded-2xl bg-[#052318]/55 backdrop-blur-md border border-white/15 p-4 hover:bg-[#062e20]/65 hover:border-emerald-300/30 transition-all duration-300"
                  >
                    <div className="w-8 h-8 rounded-lg bg-emerald-400/20 border border-emerald-300/30 flex items-center justify-center text-emerald-300 mb-3">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="text-sm font-semibold text-white leading-snug">
                      {feat.title}
                    </div>
                    <div className="text-xs text-emerald-100/75 mt-1 leading-snug">
                      {feat.desc}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Right Glassmorphism Login Card (Layout inspired by Reference Image 1) */}
          <section className="lg:col-span-6 xl:col-span-5 flex flex-col items-center lg:items-end justify-center w-full">
            <div className="w-full max-w-[460px] df-fade-up-delay-1">
              <div className="relative rounded-[28px] bg-white/[0.84] backdrop-blur-2xl border border-white/60 shadow-[0_32px_75px_-18px_rgba(2,18,12,0.65),inset_0_1px_0_rgba(255,255,255,0.85)] p-6 sm:p-9 lg:p-10 text-slate-900">
                {/* Subtle DeshiFlock badge & Heading */}
                <div className="mb-7">
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-900/10 border border-emerald-900/15 text-emerald-950 text-[11px] font-semibold tracking-wide">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-800" />
                      <span>
                        {loginMode === 'admin'
                          ? lang === 'mr'
                            ? 'अ‍ॅडमिन प्रवेश (Read-Only)'
                            : 'Admin Access (Read-Only)'
                          : loginMode === 'farm'
                            ? lang === 'mr'
                              ? 'फार्म खाते प्रवेश'
                              : 'Farm Workspace Access'
                            : copy.secureBadge}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono text-emerald-900/60 hidden sm:inline">
                      INR (₹)
                    </span>
                  </div>

                  <h1 className="text-2xl sm:text-[1.95rem] font-bold tracking-tight text-[#07261b] leading-tight">
                    {loginMode === 'admin'
                      ? lang === 'mr'
                        ? 'अ‍ॅडमिन लॉगिन'
                        : 'Admin Login'
                      : loginMode === 'farm'
                        ? lang === 'mr'
                          ? 'फार्म लॉगिन'
                          : 'Farm Login'
                        : copy.title}
                  </h1>
                  <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                    {loginMode === 'admin'
                      ? lang === 'mr'
                        ? 'सर्व नोंदणीकृत फार्म्स पाहण्यासाठी तुमचा अ‍ॅडमिन ईमेल व पासवर्ड टाका.'
                        : 'Sign in with your administrator email to view all farms (read-only).'
                      : loginMode === 'farm'
                        ? copy.subtitle
                        : lang === 'mr'
                          ? 'तुमचा लॉगिन प्रकार निवडा.'
                          : 'Choose your login type to continue.'}
                  </p>
                </div>

                {/* Error Banner */}
                {error && (
                  <div
                    role="alert"
                    className="mb-5 px-3.5 py-3 text-xs font-medium text-red-900 bg-red-50/90 backdrop-blur-sm border border-red-200 rounded-xl flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{error}</span>
                  </div>
                )}

                {loginMode === 'select' ? (
                  <div className="space-y-3.5">
                    {/* Button 1: ADMIN LOGIN */}
                    <button
                      type="button"
                      onClick={() => switchMode('admin')}
                      className="group w-full py-4 px-5 rounded-2xl text-left flex items-center justify-between gap-3 bg-gradient-to-r from-[#063626] via-[#0b4d35] to-[#0f6043] hover:from-[#04281c] hover:via-[#083f2b] hover:to-[#0c5238] text-white shadow-[0_12px_28px_-10px_rgba(4,40,28,0.6)] hover:shadow-[0_16px_32px_-10px_rgba(4,40,28,0.75)] transition-all duration-200 cursor-pointer"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-11 h-11 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                          <ShieldCheck className="w-5 h-5 text-emerald-200" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm sm:text-[15px] font-bold tracking-wide">
                            {lang === 'mr' ? 'ADMIN LOGIN (अ‍ॅडमिन)' : 'ADMIN LOGIN'}
                          </div>
                          <div className="text-[11px] text-emerald-100/85 mt-0.5 truncate">
                            {lang === 'mr'
                              ? 'फक्त पाहण्यासाठी — सर्व फार्म्स व पक्षी संख्या'
                              : 'Read-only monitoring · All registered farms'}
                          </div>
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-emerald-200 transition-transform group-hover:translate-x-1 shrink-0" />
                    </button>

                    {/* Button 2: FARM LOGIN */}
                    <button
                      type="button"
                      onClick={() => switchMode('farm')}
                      className="group w-full py-4 px-5 rounded-2xl text-left flex items-center justify-between gap-3 bg-white/85 hover:bg-white border-2 border-emerald-800/25 hover:border-emerald-700 text-[#07261b] shadow-sm transition-all duration-200 cursor-pointer"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className="w-11 h-11 rounded-xl bg-emerald-800/10 border border-emerald-800/20 flex items-center justify-center shrink-0">
                          <Building2 className="w-5 h-5 text-emerald-800" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm sm:text-[15px] font-bold tracking-wide">
                            {lang === 'mr' ? 'FARM LOGIN (फार्म)' : 'FARM LOGIN'}
                          </div>
                          <div className="text-[11px] text-slate-600 mt-0.5 truncate">
                            {lang === 'mr'
                              ? 'तुमचा फार्म पूर्ण व्यवस्थापित करा'
                              : 'Complete management for your farm'}
                          </div>
                        </div>
                      </div>
                      <ArrowRight className="w-4 h-4 text-emerald-800 transition-transform group-hover:translate-x-1 shrink-0" />
                    </button>

                    {/* Divider */}
                    <div className="relative py-2">
                      <div className="absolute inset-0 flex items-center" aria-hidden="true">
                        <div className="w-full border-t border-emerald-950/15" />
                      </div>
                      <div className="relative flex justify-center">
                        <span className="px-3 rounded-full bg-white/80 text-[11px] font-semibold text-slate-500">
                          {copy.divider}
                        </span>
                      </div>
                    </div>

                    {/* Create New Farm Account Option */}
                    <button
                      type="button"
                      onClick={onOpenOnboarding}
                      className="group w-full flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-emerald-950/[0.05] hover:bg-emerald-900/[0.1] border border-emerald-950/15 hover:border-emerald-800/35 transition-all text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-white/90 border border-emerald-900/15 flex items-center justify-center text-emerald-800 shrink-0 shadow-xs">
                          <Building2 className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs sm:text-[13px] font-semibold text-[#07261b] truncate">
                            {copy.newFarmTitle}
                          </div>
                          <div className="text-[11px] text-slate-600 truncate mt-0.5">
                            {copy.newFarmDesc}
                          </div>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-emerald-800/70 group-hover:text-emerald-900 group-hover:translate-x-0.5 transition-all shrink-0" />
                    </button>
                  </div>
                ) : (
                  <>
                    <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-5" noValidate>
                      {/* Email / Mobile Input */}
                      <div>
                        <label
                          htmlFor="login-identifier"
                          className="block text-xs font-semibold text-[#0a2f21] mb-1.5"
                        >
                          {loginMode === 'admin'
                            ? lang === 'mr'
                              ? 'अ‍ॅडमिन ईमेल पत्ता'
                              : 'Email Address'
                            : copy.identifierLabel}
                        </label>
                        <div className="relative group">
                          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-emerald-800 transition-colors pointer-events-none">
                            {looksLikePhone ? (
                              <Phone className="w-4 h-4" />
                            ) : (
                              <Mail className="w-4 h-4" />
                            )}
                          </span>
                          <input
                            id="login-identifier"
                            name="identifier"
                            type={loginMode === 'admin' ? 'email' : 'text'}
                            autoComplete={loginMode === 'admin' ? 'email' : 'username'}
                            autoFocus
                            value={identifier}
                            disabled={isSubmitting}
                            onChange={(e) => {
                              setIdentifier(e.target.value);
                              if (fieldErrors.identifier) {
                                setFieldErrors((prev) => ({ ...prev, identifier: '' }));
                              }
                            }}
                            placeholder={
                              loginMode === 'admin'
                                ? 'admin@deshiflock.in'
                                : copy.identifierPlaceholder
                            }
                            aria-invalid={Boolean(fieldErrors.identifier)}
                            aria-describedby={fieldErrors.identifier ? 'login-identifier-error' : undefined}
                            className={`w-full pl-10 pr-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 bg-white/75 focus:bg-white border rounded-xl transition-all shadow-[inset_0_1px_2px_rgba(4,28,19,0.04)] focus:outline-none focus:ring-4 focus:ring-emerald-700/15 focus:border-emerald-700 disabled:bg-slate-100/80 disabled:text-slate-500 ${
                              fieldErrors.identifier
                                ? 'border-red-400 bg-red-50/60 focus:border-red-500 focus:ring-red-500/15'
                                : 'border-emerald-950/15 hover:border-emerald-900/30'
                            }`}
                          />
                        </div>
                        {fieldErrors.identifier && fieldErrors.identifier !== error && (
                          <p id="login-identifier-error" className="mt-1.5 text-xs font-medium text-red-700">
                            {fieldErrors.identifier}
                          </p>
                        )}
                      </div>

                      {/* Password Input */}
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label
                            htmlFor="login-password"
                            className="block text-xs font-semibold text-[#0a2f21]"
                          >
                            {copy.passwordLabel}
                          </label>
                          {capsLockOn && (
                            <span className="text-[11px] font-medium text-amber-800 bg-amber-100/90 border border-amber-300/70 px-2 py-0.5 rounded-md">
                              {copy.capsLockWarning}
                            </span>
                          )}
                        </div>
                        <div className="relative group">
                          <Lock className="w-4 h-4 text-slate-500 group-focus-within:text-emerald-800 transition-colors absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            id="login-password"
                            name="password"
                            type={showPassword ? 'text' : 'password'}
                            autoComplete="current-password"
                            value={password}
                            disabled={isSubmitting}
                            onKeyUp={handlePasswordKeyEvent}
                            onKeyDown={handlePasswordKeyEvent}
                            onChange={(e) => {
                              setPassword(e.target.value);
                              if (fieldErrors.password) {
                                setFieldErrors((prev) => ({ ...prev, password: '' }));
                              }
                            }}
                            placeholder={copy.passwordPlaceholder}
                            aria-invalid={Boolean(fieldErrors.password)}
                            aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
                            className={`w-full pl-10 pr-11 py-3 text-sm text-slate-900 placeholder:text-slate-400 bg-white/75 focus:bg-white border rounded-xl transition-all shadow-[inset_0_1px_2px_rgba(4,28,19,0.04)] focus:outline-none focus:ring-4 focus:ring-emerald-700/15 focus:border-emerald-700 disabled:bg-slate-100/80 disabled:text-slate-500 ${
                              fieldErrors.password
                                ? 'border-red-400 bg-red-50/60 focus:border-red-500 focus:ring-red-500/15'
                                : 'border-emerald-950/15 hover:border-emerald-900/30'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            aria-label={showPassword ? copy.hidePassword : copy.showPassword}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-emerald-900 hover:bg-emerald-900/8 rounded-lg transition-colors"
                          >
                            {showPassword ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                        {fieldErrors.password && fieldErrors.password !== error && (
                          <p id="login-password-error" className="mt-1.5 text-xs font-medium text-red-700">
                            {fieldErrors.password}
                          </p>
                        )}
                      </div>

                      {/* Remember Me + Forgot Password (Farm Login only) */}
                      {loginMode === 'farm' && (
                        <div className="flex items-center justify-between gap-3 pt-0.5">
                          <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={rememberMe}
                              disabled={isSubmitting}
                              onChange={(e) => setRememberMe(e.target.checked)}
                              className="w-4 h-4 rounded border-slate-400 text-emerald-800 accent-emerald-800 focus:ring-emerald-700"
                            />
                            <span>{copy.rememberMe}</span>
                          </label>

                          <button
                            type="button"
                            onClick={() => setShowForgotHelp(true)}
                            className="text-xs font-semibold text-emerald-800 hover:text-emerald-950 hover:underline underline-offset-2 transition-colors"
                          >
                            {copy.forgotPassword}
                          </button>
                        </div>
                      )}

                      {/* Primary Submit Button */}
                      <button
                        type="submit"
                        disabled={isSubmitting}
                        className="group w-full mt-1 py-3.5 px-5 text-sm sm:text-[15px] font-semibold text-white rounded-xl min-h-[50px] inline-flex items-center justify-center gap-2 bg-gradient-to-r from-[#063626] via-[#0b4d35] to-[#0f6043] hover:from-[#04281c] hover:via-[#083f2b] hover:to-[#0c5238] active:scale-[0.99] disabled:opacity-70 disabled:cursor-not-allowed shadow-[0_12px_28px_-10px_rgba(4,40,28,0.65)] hover:shadow-[0_16px_32px_-10px_rgba(4,40,28,0.75)] transition-all duration-200 cursor-pointer"
                      >
                        {isSubmitting ? (
                          <>
                            <Loader2 className="w-4 h-4 animate-spin" />
                            <span>{copy.submitting}</span>
                          </>
                        ) : (
                          <>
                            <span>
                              {loginMode === 'admin'
                                ? lang === 'mr'
                                  ? 'अ‍ॅडमिन लॉगिन'
                                  : 'Admin Login'
                                : lang === 'mr'
                                  ? 'फार्म लॉगिन'
                                  : 'Farm Login'}
                            </span>
                            <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
                          </>
                        )}
                      </button>

                      {/* Back Button */}
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => switchMode('select')}
                        className="w-full py-2.5 px-4 text-xs sm:text-sm font-semibold text-emerald-950 bg-white/70 hover:bg-white border border-emerald-950/15 hover:border-emerald-900/30 rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <ArrowLeft className="w-4 h-4" />
                        <span>{lang === 'mr' ? 'मागे जा' : 'Back'}</span>
                      </button>
                    </form>

                    {loginMode === 'farm' && (
                      <>
                        <div className="relative my-5">
                          <div className="absolute inset-0 flex items-center" aria-hidden="true">
                            <div className="w-full border-t border-emerald-950/15" />
                          </div>
                          <div className="relative flex justify-center">
                            <span className="px-3 rounded-full bg-white/80 text-[11px] font-semibold text-slate-500">
                              {copy.divider}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={onOpenOnboarding}
                          className="group w-full flex items-center justify-between gap-3 p-3 rounded-2xl bg-emerald-950/[0.05] hover:bg-emerald-900/[0.1] border border-emerald-950/15 hover:border-emerald-800/35 transition-all text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-8 h-8 rounded-xl bg-white/90 border border-emerald-900/15 flex items-center justify-center text-emerald-800 shrink-0 shadow-xs">
                              <Building2 className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[#07261b] truncate">
                                {copy.newFarmTitle}
                              </div>
                              <div className="text-[11px] text-slate-600 truncate mt-0.5">
                                {copy.newFarmDesc}
                              </div>
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-emerald-800/70 group-hover:text-emerald-900 group-hover:translate-x-0.5 transition-all shrink-0" />
                        </button>
                      </>
                    )}
                  </>
                )}

                {/* Mobile Demo Workspace Link */}
                <button
                  type="button"
                  onClick={onBackToWorkspace}
                  className="sm:hidden mt-4 w-full py-2.5 text-xs font-semibold text-emerald-900 hover:text-emerald-950 bg-white/55 hover:bg-white/80 border border-emerald-950/10 rounded-xl inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{copy.backToWorkspace}</span>
                </button>
              </div>

              {/* Security Caption Below Card */}
              <div className="mt-4 flex items-center justify-center gap-2 text-[11px] text-emerald-50/85 text-center px-3 df-fade-up-delay-2 drop-shadow-xs">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                <span>{copy.securityFooter}</span>
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* Bottom Footer */}
      <footer className="relative z-10 w-full max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 pb-5 pt-2 flex items-center justify-center sm:justify-between text-[11px] text-emerald-100/75">
        <span>© {new Date().getFullYear()} DeshiFlock</span>
        <div className="hidden sm:flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5 text-emerald-300/80" />
            <span>{copy.localeMeta}</span>
          </span>
          <span className="font-mono">Asia/Kolkata · INR (₹)</span>
        </div>
      </footer>

      {/* Honest Forgot Password Help Dialog */}
      {showForgotHelp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="forgot-dialog-title"
          onClick={() => setShowForgotHelp(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white text-slate-900 shadow-2xl border border-slate-200 p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-800 shrink-0">
                  <Info className="w-4 h-4" />
                </div>
                <h2 id="forgot-dialog-title" className="text-base font-bold text-[#07261b]">
                  {copy.forgotTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowForgotHelp(false)}
                aria-label="Close"
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">{copy.forgotBody}</p>
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setShowForgotHelp(false)}
                className="px-4 py-2 text-xs font-semibold text-white bg-emerald-800 hover:bg-emerald-900 rounded-xl transition-colors"
              >
                {copy.forgotClose}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
