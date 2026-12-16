'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react';
import { ADMIN_STATUSES } from '@/lib/auth/constants';
import {
  adminLoginSchema,
  adminRegisterSchema,
  forgotPasswordSchema,
} from '@/lib/validators/auth.schema';
import { forgotPasswordAction } from './actions';
import { useAdmin } from '../AdminContext';
import { cn } from '@/components/utils';

function MicrosoftIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 21 21" aria-hidden="true">
      <rect x="1" y="1" width="9" height="9" fill="#f25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7fba00" />
      <rect x="1" y="11" width="9" height="9" fill="#00a4ef" />
      <rect x="11" y="11" width="9" height="9" fill="#ffb900" />
    </svg>
  );
}

function getInitialErrorMessage(errorParam) {
  if (!errorParam) return null;
  if (errorParam === 'iitp_only') {
    return 'Sign-in rejected: Only @iitp.ac.in institutional accounts are allowed in the NSS Admin Portal.';
  }
  if (errorParam === 'oauth_failed') {
    return 'Microsoft sign-in could not be completed. Please try again.';
  }
  if (errorParam === 'missing_code') {
    return 'Authentication callback was missing an authorization code. Please try again.';
  }
  return `Sign-in error: ${errorParam}`;
}

function AdminLoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const errorParam = searchParams.get('error');
  const nextParam = searchParams.get('next') || '/admin';

  const { signInWithEmail, registerWithEmail, signInWithMicrosoft } = useAdmin();

  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [fullName, setFullName] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState(() =>
    getInitialErrorMessage(errorParam)
  );
  const [successMessage, setSuccessMessage] = useState(null);
  const [loading, setLoading] = useState(false);
  const [msLoading, setMsLoading] = useState(false);

  const redirectAfterAuth = (user) => {
    if (user?.adminStatus === ADMIN_STATUSES.APPROVED) {
      router.push(nextParam.startsWith('/admin') ? nextParam : '/admin');
    } else {
      router.push('/admin/pending');
    }
  };

  const handleMicrosoftLogin = async () => {
    setFormError(null);
    setSuccessMessage(null);
    setMsLoading(true);
    setLoading(true);
    try {
      await signInWithMicrosoft(nextParam);
    } catch (err) {
      if (err?.message === 'iitp_only') {
        setFormError('Only @iitp.ac.in Microsoft accounts are allowed.');
      } else {
        setFormError(err?.message || 'Microsoft sign-in failed.');
      }
      setMsLoading(false);
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFieldErrors({});
    setFormError(null);
    setSuccessMessage(null);

    if (mode === 'login') {
      const parsed = adminLoginSchema.safeParse({ email, password });
      if (!parsed.success) {
        const errs = {};
        for (const issue of parsed.error.issues) {
          const key = issue.path?.[0] || 'form';
          if (!errs[key]) errs[key] = issue.message;
        }
        setFieldErrors(errs);
        return;
      }

      setLoading(true);
      try {
        const user = await signInWithEmail(parsed.data);
        redirectAfterAuth(user);
      } catch (err) {
        setFormError(err?.message || 'Unable to sign in.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === 'forgot') {
      const parsed = forgotPasswordSchema.safeParse({ email });
      if (!parsed.success) {
        const errs = {};
        for (const issue of parsed.error.issues) {
          const key = issue.path?.[0] || 'form';
          if (!errs[key]) errs[key] = issue.message;
        }
        setFieldErrors(errs);
        return;
      }

      setLoading(true);
      try {
        const res = await forgotPasswordAction(parsed.data);
        if (!res?.ok) {
          setFormError(res?.error || 'Unable to send reset link.');
        } else {
          setSuccessMessage(res.message);
          setMode('login');
        }
      } catch (err) {
        setFormError(err?.message || 'Unable to send reset link.');
      } finally {
        setLoading(false);
      }
      return;
    }

    const parsed = adminRegisterSchema.safeParse({
      fullName,
      email,
      rollNumber,
      password,
      confirmPassword,
    });
    if (!parsed.success) {
      const errs = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path?.[0] || 'form';
        if (!errs[key]) errs[key] = issue.message;
      }
      setFieldErrors(errs);
      return;
    }

    setLoading(true);
    try {
      const user = await registerWithEmail(parsed.data);
      if (user?.requiresEmailVerification) {
        setSuccessMessage(
          user.message ||
          'Registration successful. Please verify your @iitp.ac.in email and wait for Super Admin approval.'
        );
        setMode('login');
        setPassword('');
        setConfirmPassword('');
      } else {
        redirectAfterAuth(user);
      }
    } catch (err) {
      setFormError(err?.message || 'Unable to register.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Brand Panel */}
      <div className="lg:w-[44%] bg-gradient-to-br from-[#021838] via-[#00256d] to-[#021838] text-white p-8 sm:p-12 flex flex-col justify-between relative overflow-hidden">
        <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-amber-500/15 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-sky-400/15 blur-3xl pointer-events-none" />

        <div className="relative z-10">
          <Link href="/" className="inline-flex items-center gap-3 group">
            <div className="w-11 h-11 rounded-xl bg-white/10 border border-white/20 p-1.5 flex items-center justify-center">
              <Image
                src="/nss iitp logo.png"
                width={34}
                height={34}
                alt="NSS IIT Patna"
                className="object-contain"
              />
            </div>
            <div>
              <p className="text-base font-extrabold tracking-tight text-white">
                NSS IIT Patna
              </p>
              <p className="text-xs text-amber-400 font-semibold tracking-wider uppercase">
                Not Me But You
              </p>
            </div>
          </Link>

          <div className="mt-12 max-w-md space-y-4">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-semibold text-amber-300">
              <ShieldCheck className="w-3.5 h-3.5" />
              @iitp.ac.in Accounts Only
            </span>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight">
              NSS IIT Patna Admin Portal
            </h1>
            <p className="text-sm sm:text-base text-white/75 leading-relaxed">
              Sign in to manage NSS events, activities, and media for your wing.
            </p>
          </div>
        </div>

        <div className="relative z-10 mt-10 pt-6 border-t border-white/15 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-white/75">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>Use your IIT Patna Microsoft or @iitp.ac.in email account</span>
          </div>
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>New accounts require admin approval before first use</span>
          </div>
        </div>
      </div>

      {/* Right Auth Card */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-7 sm:p-8 space-y-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-2xl font-bold text-slate-900">
                  {mode === 'login'
                    ? 'Admin Sign In'
                    : mode === 'forgot'
                      ? 'Reset Password'
                      : 'Request Admin Access'}
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Use your IIT Patna Microsoft account or @iitp.ac.in email.
                </p>
              </div>
            </div>

            {formError && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
                <span>{formError}</span>
              </div>
            )}

            {successMessage && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
                <span>{successMessage}</span>
              </div>
            )}

            {/* Microsoft OAuth CTA */}
            <button
              type="button"
              disabled={loading}
              onClick={handleMicrosoftLogin}
              className="w-full flex items-center justify-center gap-2.5 py-2.5 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold shadow-2xs transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {msLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-slate-600" />
                  <span>Redirecting to Microsoft...</span>
                </>
              ) : (
                <>
                  <MicrosoftIcon />
                  <span>Continue with Microsoft (@iitp.ac.in)</span>
                </>
              )}
            </button>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-slate-200" />
              <span className="shrink mx-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Or with email
              </span>
              <div className="flex-grow border-t border-slate-200" />
            </div>

            {/* Mode Switcher */}
            <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setFieldErrors({});
                  setFormError(null);
                }}
                className={cn(
                  'py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer',
                  mode === 'login'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                )}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setFieldErrors({});
                  setFormError(null);
                }}
                className={cn(
                  'py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer',
                  mode === 'register'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                )}
              >
                Register
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="admin-fullname" className="block text-xs font-semibold text-slate-700 mb-1">
                      Full Name
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        id="admin-fullname"
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Aarav Sharma"
                        className={cn(
                          'w-full pl-9 pr-3 py-2 rounded-xl border bg-slate-50/60 focus:bg-white text-sm focus:outline-none focus:border-amber-500',
                          fieldErrors.fullName ? 'border-rose-400' : 'border-slate-200'
                        )}
                      />
                    </div>
                    {fieldErrors.fullName && (
                      <p className="text-[11px] text-rose-600 mt-1">{fieldErrors.fullName}</p>
                    )}
                  </div>

                  <div>
                    <label htmlFor="admin-roll" className="block text-xs font-semibold text-slate-700 mb-1">
                      Roll No. (optional)
                    </label>
                    <input
                      id="admin-roll"
                      type="text"
                      value={rollNumber}
                      onChange={(e) => setRollNumber(e.target.value)}
                      placeholder="2401CS01"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white text-sm focus:outline-none focus:border-amber-500"
                    />
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="admin-email" className="block text-xs font-semibold text-slate-700 mb-1">
                  IITP Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    id="admin-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name_roll@iitp.ac.in"
                    className={cn(
                      'w-full pl-9 pr-3 py-2 rounded-xl border bg-slate-50/60 focus:bg-white text-sm focus:outline-none focus:border-amber-500',
                      fieldErrors.email ? 'border-rose-400' : 'border-slate-200'
                    )}
                  />
                </div>
                {fieldErrors.email && (
                  <p className="text-[11px] text-rose-600 mt-1">{fieldErrors.email}</p>
                )}
              </div>

              {mode !== 'forgot' && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="admin-password" className="block text-xs font-semibold text-slate-700">
                      Password
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('forgot');
                          setFieldErrors({});
                          setFormError(null);
                          setSuccessMessage(null);
                        }}
                        className="text-[11px] font-semibold text-[#00256d] hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      id="admin-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className={cn(
                        'w-full pl-9 pr-10 py-2 rounded-xl border bg-slate-50/60 focus:bg-white text-sm focus:outline-none focus:border-amber-500',
                        fieldErrors.password ? 'border-rose-400' : 'border-slate-200'
                      )}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {fieldErrors.password && (
                    <p className="text-[11px] text-rose-600 mt-1">{fieldErrors.password}</p>
                  )}
                </div>
              )}

              {mode === 'register' && (
                <div>
                  <label htmlFor="admin-confirm-password" className="block text-xs font-semibold text-slate-700 mb-1">
                    Confirm Password
                  </label>
                  <input
                    id="admin-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    className={cn(
                      'w-full px-3.5 py-2 rounded-xl border bg-slate-50/60 focus:bg-white text-sm focus:outline-none focus:border-amber-500',
                      fieldErrors.confirmPassword ? 'border-rose-400' : 'border-slate-200'
                    )}
                  />
                  {fieldErrors.confirmPassword && (
                    <p className="text-[11px] text-rose-600 mt-1">
                      {fieldErrors.confirmPassword}
                    </p>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm shadow-xs transition-colors cursor-pointer disabled:opacity-60"
              >
                <span>
                  {mode === 'login'
                    ? 'Sign In to Admin Portal'
                    : mode === 'forgot'
                      ? 'Send Password Reset Link'
                      : 'Submit Registration'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>

              {mode === 'forgot' && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setFieldErrors({});
                    setFormError(null);
                  }}
                  className="w-full text-center text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  ← Back to Sign In
                </button>
              )}
            </form>
          </div>

          <p className="text-center text-xs text-slate-500">
            Looking for public blood requests?{' '}
            <Link href="/request-blood" className="text-[#00256d] font-semibold hover:underline">
              Go to Blood Buddy
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default function AdminLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center">
          <div className="w-8 h-8 border-3 border-amber-500 border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <AdminLoginContent />
    </Suspense>
  );
}



