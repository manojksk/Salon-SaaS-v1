import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { Calendar, CreditCard, Users, Package, ArrowRight, Sparkles } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { FLAGSHIP_HERO_IMAGE } from '../lib/seedData';

export const SignInScreen: React.FC = () => {
  const [signingIn, setSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setErrorMsg(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete Google sign-in.';
      setErrorMsg(msg);
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F7FB] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="w-full border-b border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur px-6 lg:px-10 h-16 flex items-center justify-between gap-8">
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-600 via-fuchsia-600 to-rose-500 flex items-center justify-center text-white shadow-sm shadow-violet-600/25">
            <Sparkles className="w-4 h-4" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
            Atelier OS
          </span>
        </div>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-400">
          <a href="#modules" className="hover:text-violet-700 dark:hover:text-violet-400 transition-colors whitespace-nowrap shrink-0">
            Scheduling
          </a>
          <a href="#modules" className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0">
            Point of Sale
          </a>
          <a href="#modules" className="hover:text-sky-700 dark:hover:text-sky-400 transition-colors whitespace-nowrap shrink-0">
            Client CRM
          </a>
          <a href="#modules" className="hover:text-amber-700 dark:hover:text-amber-400 transition-colors whitespace-nowrap shrink-0">
            Stock & Payroll
          </a>
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={signingIn}
            className="px-4 py-2 text-sm font-semibold text-white bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 rounded-lg shadow-sm shadow-violet-600/25 transition-all disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {signingIn ? 'Signing in...' : 'Sign in'}
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 lg:px-10 py-10 lg:py-14 flex flex-col justify-center">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-semibold text-violet-700 dark:text-violet-400 tracking-wide uppercase">
              Multi-Tenant Salon & Bridal Studio SaaS
            </p>
            <h1 className="mt-3 font-display text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 dark:text-white leading-[1.1] [text-wrap:balance]">
              Run every chair, branch, and{' '}
              <span className="bg-gradient-to-r from-violet-600 via-fuchsia-600 to-rose-500 bg-clip-text text-transparent">
                checkout
              </span>{' '}
              without guesswork.
            </h1>
            <p className="mt-5 text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
              Atelier OS unifies instant chair scheduling, INR GST billing, bridal makeup pipelines, back-bar usage, and staff OT & incentives—built so intuitive your front desk starts in seconds.
            </p>

            {errorMsg && (
              <div className="mt-5 p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-sm text-rose-800 dark:text-rose-200">
                {errorMsg}
              </div>
            )}

            <div className="mt-7 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={signingIn}
                className="inline-flex items-center gap-2.5 px-6 py-3.5 text-sm font-semibold text-white bg-gradient-to-r from-violet-600 via-indigo-600 to-purple-600 hover:from-violet-700 hover:via-indigo-700 hover:to-purple-700 rounded-xl shadow-md shadow-violet-600/25 transition-all disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <span>{signingIn ? 'Connecting workspace...' : 'Continue with Google'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Ready-to-use multi-branch workspace · INR ₹ billing · Zero setup
              </span>
            </div>

            <div id="modules" className="mt-10 pt-8 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="flex items-start gap-3.5 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                <div className="w-9 h-9 rounded-lg bg-violet-100 dark:bg-violet-950/70 text-violet-700 dark:text-violet-300 flex items-center justify-center shrink-0">
                  <Calendar className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Color-Coded Calendar</h2>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Click any open slot to book; 1-click check-in and POS handoff.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                <div className="w-9 h-9 rounded-lg bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0">
                  <CreditCard className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Guided INR POS</h2>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Split-stylist lines, offer codes, UPI/Card/Cash, and GST receipts.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                <div className="w-9 h-9 rounded-lg bg-sky-100 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 flex items-center justify-center shrink-0">
                  <Users className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Guest CRM & Bridal</h2>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    WhatsApp follow-ups, birthday alerts, and bridal advance tracking.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3.5 p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                <div className="w-9 h-9 rounded-lg bg-amber-100 dark:bg-amber-950/70 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                  <Package className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Back-bar & P&L</h2>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    Live ML/Gms deduction, purchase orders, OT rules, and owner P&L.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 flex">
            <div className="relative w-full min-h-[340px] lg:min-h-[540px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-900 shadow-lg shadow-violet-950/5">
              {!imgFailed ? (
                <img
                  src={FLAGSHIP_HERO_IMAGE}
                  alt="Atelier Flagship Salon & Bridal Studio Reception"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-violet-100 via-fuchsia-100 to-amber-100 dark:from-slate-800 dark:to-slate-900 p-8 text-center">
                  <span className="font-display text-lg font-semibold text-slate-700 dark:text-slate-200">
                    Atelier Flagship Salon & Bridal Studio
                  </span>
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-violet-950/25 to-transparent" />
              <div className="absolute bottom-0 inset-x-0 p-6 lg:p-8 text-white">
                <p className="text-xs font-semibold text-violet-200">
                  Multi-Tenant SaaS · INR Billing · Bridal & Floor Operations
                </p>
                <p className="mt-1.5 font-display text-xl font-bold leading-snug">
                  Designed for instant daily adoption—every desk action in one clear click.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
