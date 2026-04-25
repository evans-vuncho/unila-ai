import React from 'react';
import { motion } from 'framer-motion';
import { GraduationCap, LogIn, Sparkles } from 'lucide-react';
import { useAuth } from '../lib/AuthContext';

export const Login: React.FC = () => {
  const { login } = useAuth();

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-md w-full bg-slate-900/50 backdrop-blur-xl border border-slate-800 rounded-[2.5rem] p-8 md:p-12 shadow-2xl relative overflow-hidden"
      >
        {/* Decorative elements */}
        <div className="absolute -top-24 -left-24 w-48 h-48 bg-indigo-600/10 rounded-full blur-[80px]" />
        <div className="absolute -bottom-24 -right-24 w-48 h-48 bg-blue-600/10 rounded-full blur-[80px]" />

        <div className="relative z-10 flex flex-col items-center text-center">
          <div className="w-20 h-20 bg-gradient-to-br from-indigo-500 to-blue-600 rounded-3xl flex items-center justify-center mb-8 shadow-xl shadow-indigo-500/20 transform -rotate-3">
            <GraduationCap className="w-10 h-10 text-white" />
          </div>

          <h1 className="text-3xl font-bold text-white mb-4 tracking-tight">
            Universal Learning Assistant
          </h1>
          
          <p className="text-slate-400 text-sm leading-relaxed mb-10 max-w-xs">
            Unlock your potential in STEM with an elite, adaptive tutor that grows with you.
          </p>

          <button
            onClick={login}
            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-4 rounded-2xl flex items-center justify-center gap-3 transition-all active:scale-95 shadow-lg shadow-indigo-500/25 group"
          >
            <LogIn className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            Sign in with Google
          </button>

          <div className="mt-10 pt-8 border-t border-slate-800 w-full flex items-center justify-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            <span className="text-[10px] uppercase tracking-[0.2em] text-slate-500 font-bold">
              Adaptive Intelligence Active
            </span>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
