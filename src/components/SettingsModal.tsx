import React, { useState, useEffect } from 'react';
import {
  Settings, User as UserIcon, LogIn, LogOut, Shield, Database,
  Volume2, Check, RefreshCw
} from 'lucide-react';
import { auth, loginWithGoogle, logoutUser, testFirestoreConnection } from '../firebase';
import { onAuthStateChanged, User } from 'firebase/auth';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(auth.currentUser);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [firestoreStatus, setFirestoreStatus] = useState<'checking' | 'connected' | 'offline'>('checking');

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setCurrentUser(u);
    });
    testFirestoreConnection().then((connected) => {
      setFirestoreStatus(connected ? 'connected' : 'offline');
    });
    return () => unsub();
  }, []);

  if (!isOpen) return null;

  const handleGoogleLogin = async () => {
    setIsLoggingIn(true);
    setLoginError(null);
    try {
      await loginWithGoogle();
    } catch (err: any) {
      setLoginError(err.message || 'Authentication could not be completed.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logoutUser();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-800 p-6 space-y-5 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-pink-400" />
            <h3 className="text-base font-bold text-white">FOX AI Settings & Account</h3>
          </div>
          <button
            onClick={onClose}
            className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 cursor-pointer"
          >
            Done
          </button>
        </div>

        {loginError && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-start justify-between gap-2">
            <span>{loginError}</span>
            <button
              onClick={() => setLoginError(null)}
              className="text-amber-400 hover:text-amber-200 text-xs font-bold px-1"
            >
              ✕
            </button>
          </div>
        )}

        {/* Firebase Authentication Section */}
        <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <UserIcon className="w-4 h-4 text-pink-400" />
              <span>Firebase Google Authentication</span>
            </span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
              {currentUser ? 'Signed In' : 'Guest / Offline'}
            </span>
          </div>

          {currentUser ? (
            <div className="flex items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2.5">
                {currentUser.photoURL ? (
                  <img src={currentUser.photoURL} alt="Avatar" className="w-8 h-8 rounded-full border border-pink-400" />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-pink-500 text-white flex items-center justify-center text-xs font-bold">
                    {currentUser.displayName?.[0] || 'U'}
                  </div>
                )}
                <div>
                  <p className="text-xs font-bold text-white">{currentUser.displayName || 'Google User'}</p>
                  <p className="text-[11px] text-slate-400 font-mono truncate">{currentUser.email}</p>
                </div>
              </div>
              <button
                onClick={handleLogout}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-red-500/20 text-xs text-slate-300 hover:text-red-300 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2 pt-1">
              <p className="text-xs text-slate-400">
                Sign in with Google to synchronize your resumes, job applications, and tasks across devices via Firebase Firestore.
              </p>
              <button
                onClick={handleGoogleLogin}
                disabled={isLoggingIn}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-900 text-xs font-bold transition-all shadow-md cursor-pointer"
              >
                {isLoggingIn ? <RefreshCw className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
                <span>Sign in with Google</span>
              </button>
            </div>
          )}
        </div>

        {/* Firestore Persistence Status */}
        <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-300 flex items-center gap-1.5">
              <Database className="w-4 h-4 text-teal-400" />
              <span>Database Persistence</span>
            </span>
            <span className="font-mono text-[10px] text-teal-300">
              {firestoreStatus === 'connected' ? 'Firestore Online' : 'Local-First Active'}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            FOX AI uses local-first caching with Firestore cloud synchronization. All master resumes and application tracker items are preserved in localStorage when offline.
          </p>
        </div>

        {/* Privacy & Zero-Trust Notice */}
        <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
          <div className="flex items-center gap-1.5 text-slate-300 font-semibold">
            <Shield className="w-4 h-4 text-purple-400" />
            <span>Privacy & Truthfulness Assurance</span>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            Your personal contact details and resume achievements remain strictly your own. FOX AI never manufactures fabricated employment history, unearned credentials, or unauthorized application submissions.
          </p>
        </div>
      </div>
    </div>
  );
};
