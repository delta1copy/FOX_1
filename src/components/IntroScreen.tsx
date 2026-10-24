import React, { useState, useEffect } from 'react';
import { Sparkles, FastForward, Heart } from 'lucide-react';

interface IntroScreenProps {
  onComplete: () => void;
}

export const IntroScreen: React.FC<IntroScreenProps> = ({ onComplete }) => {
  const [secondsRemaining, setSecondsRemaining] = useState(5);
  const [isFadingOut, setIsFadingOut] = useState(false);

  useEffect(() => {
    // If autostart query param is set, skip intro immediately
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      onComplete();
      return;
    }

    const interval = setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          handleTransition();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  const handleTransition = () => {
    setIsFadingOut(true);
    setTimeout(() => {
      onComplete();
    }, 400);
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-gradient-to-br from-pink-900 via-slate-950 to-purple-950 text-white transition-opacity duration-400 ${
        isFadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      role="region"
      aria-label="Welcome Introduction"
    >
      {/* Background ambient glow */}
      <div className="absolute w-96 h-96 bg-pink-500/20 rounded-full blur-3xl animate-pulse pointer-events-none" />

      {/* Cute Mochi-Puff Pink Avatar */}
      <div className="relative mb-6 flex items-center justify-center">
        <div className="w-36 h-36 rounded-full bg-gradient-to-tr from-pink-500 via-rose-400 to-pink-300 p-1 shadow-2xl shadow-pink-500/40 animate-bounce">
          <div className="w-full h-full rounded-full bg-pink-500/90 flex flex-col items-center justify-center relative overflow-hidden">
            {/* Fluffy ears */}
            <div className="absolute -top-1 left-5 w-7 h-9 bg-pink-400 rounded-full -rotate-12 border-2 border-pink-300" />
            <div className="absolute -top-1 right-5 w-7 h-9 bg-pink-400 rounded-full rotate-12 border-2 border-pink-300" />
            
            {/* Expressive cute eyes */}
            <div className="flex gap-6 mt-4 z-10">
              <div className="w-3.5 h-4.5 bg-slate-900 rounded-full flex items-start justify-end p-0.5">
                <div className="w-1.5 h-1.5 bg-white rounded-full" />
              </div>
              <div className="w-3.5 h-4.5 bg-slate-900 rounded-full flex items-start justify-end p-0.5">
                <div className="w-1.5 h-1.5 bg-white rounded-full" />
              </div>
            </div>

            {/* Rosy cheeks & happy mouth */}
            <div className="flex items-center gap-6 mt-1 z-10">
              <div className="w-3 h-1.5 bg-rose-300/80 rounded-full blur-[1px]" />
              <div className="w-2.5 h-1.5 border-b-2 border-slate-900 rounded-full" />
              <div className="w-3 h-1.5 bg-rose-300/80 rounded-full blur-[1px]" />
            </div>

            {/* Sparkles */}
            <Sparkles className="absolute top-2 right-4 w-4 h-4 text-yellow-200 animate-spin" style={{ animationDuration: '4s' }} />
          </div>
        </div>
      </div>

      <div className="text-center max-w-md px-6 z-10">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-pink-500/20 border border-pink-500/30 text-pink-300 text-xs font-medium mb-3">
          <Heart className="w-3.5 h-3.5 fill-pink-400 text-pink-400" />
          <span>Mochi-Puff Online</span>
        </div>
        <h1 className="text-3xl font-extrabold tracking-tight text-white mb-2">
          FOX <span className="text-pink-400">AI</span>
        </h1>
        <p className="text-sm text-pink-200/80 mb-6 font-medium">
          Autonomous Agent • Deep Research • Science Workbench • Career Co-Pilot
        </p>

        {/* Progress & Countdown */}
        <div className="flex items-center justify-between text-xs text-pink-300/70 mb-2 font-mono">
          <span>INITIALIZING WORKSPACE</span>
          <span>{secondsRemaining}s</span>
        </div>
        <div className="w-full bg-pink-950/60 rounded-full h-1.5 mb-6 overflow-hidden border border-pink-500/20">
          <div
            className="bg-gradient-to-r from-pink-500 to-rose-300 h-1.5 rounded-full transition-all duration-1000 ease-linear"
            style={{ width: `${((5 - secondsRemaining) / 5) * 100}%` }}
          />
        </div>

        <button
          onClick={handleTransition}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-semibold tracking-wide text-white transition-colors cursor-pointer"
          aria-label="Skip Introduction and Enter Workspace"
        >
          <FastForward className="w-3.5 h-3.5" />
          <span>Skip to Workspace</span>
        </button>
      </div>
    </div>
  );
};
