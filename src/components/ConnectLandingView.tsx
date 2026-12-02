import React from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, Mail, ShieldCheck, Sparkles, Zap } from 'lucide-react';
import { GoogleSignInButton } from './GoogleSignInButton.tsx';

interface ConnectLandingViewProps {
  onConnect: () => void;
  isSigningIn: boolean;
  errorMessage: string | null;
  sessionExpired?: boolean;
}

export const ConnectLandingView: React.FC<ConnectLandingViewProps> = ({
  onConnect,
  isSigningIn,
  errorMessage,
  sessionExpired = false,
}) => {
  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
            <div className="w-8 h-8 rounded-lg bg-[#0B1F3A] flex items-center justify-center text-white">
              <Mail className="w-4 h-4" />
            </div>
            <span className="text-lg font-bold tracking-tight text-[#0B1F3A]">
              MailMate AI
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#capabilities" className="hover:text-[#0B1F3A] transition-colors whitespace-nowrap shrink-0">
              Capabilities
            </a>
            <a href="#security" className="hover:text-[#0B1F3A] transition-colors whitespace-nowrap shrink-0">
              Permissions
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={onConnect}
              disabled={isSigningIn}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0B1F3A] rounded-lg hover:bg-[#132E54] transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {isSigningIn ? 'Connecting...' : 'Connect Gmail'}
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace Entry */}
      <main className="flex-1 flex items-center">
        <div className="max-w-6xl mx-auto w-full px-6 py-12 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Left Hero Content */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-7 space-y-6"
          >
            <div className="text-xs font-semibold tracking-wide text-blue-700">
              Intelligent Gmail Workspace
            </div>

            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight text-[#0B1F3A] leading-[1.12] [text-wrap:balance]">
              Turn a crowded Gmail inbox into clear decisions in seconds.
            </h1>

            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
              Sign in with any Google account to read your real Gmail messages, summarize
              long threads into 3 to 5 clear points, flag deadlines and meeting requests,
              and draft editable replies with Gemini AI.
            </p>

            {sessionExpired && !errorMessage && (
              <div
                role="status"
                className="p-3.5 rounded-lg border border-amber-200 bg-amber-50 text-sm text-amber-900 max-w-lg"
              >
                Your Gmail access session timed out or needs permission again. Reconnect
                with Google to load your inbox.
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="p-3.5 rounded-lg border border-red-200 bg-red-50 text-sm text-red-800 max-w-lg"
              >
                {errorMessage}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <GoogleSignInButton
                onClick={onConnect}
                disabled={isSigningIn}
                label={isSigningIn ? 'Signing in with Google...' : 'Sign in with Google'}
              />
              <span className="text-xs text-slate-500">
                Supports switching between any Google accounts
              </span>
            </div>

            <div
              id="security"
              className="pt-4 border-t border-slate-200 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-600"
            >
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-blue-600" />
                Read &amp; send access only with your approval
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-blue-600" />
                Emails never send without your confirmation
              </span>
            </div>
          </motion.div>

          {/* Right Structural Preview */}
          <motion.div
            id="capabilities"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-5"
          >
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 shadow-sm overflow-hidden">
              <div className="px-6 py-4 bg-[#0B1F3A] text-white flex items-center justify-between">
                <span className="text-sm font-semibold">What MailMate AI unlocks</span>
                <span className="text-xs text-blue-200 font-mono">Gmail + Gemini</span>
              </div>

              <div className="divide-y divide-slate-200 bg-white">
                <div className="p-5 flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      3–5 Point Thread Summaries
                    </h2>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      Distill lengthy messages and extract concrete action items on demand.
                    </p>
                  </div>
                </div>

                <div className="p-5 flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                    <Zap className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Important Email Triage
                    </h2>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      Automatically detect deadlines, meeting requests, urgent notices, and tasks.
                    </p>
                  </div>
                </div>

                <div className="p-5 flex items-start gap-3.5">
                  <div className="w-9 h-9 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                    <Mail className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Smart Reply &amp; Review Composer
                    </h2>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      Generate tailored replies in seconds, edit every word, and confirm before sending.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </main>
    </div>
  );
};
