import React, { useState } from 'react';
import { LogIn, AlertCircle, HelpCircle, X, User, Lock } from 'lucide-react';
import { UserSession, Employee } from '../types';
import { auth, db } from '../lib/firebase';
import { resolveDataOwnerId } from '../lib/dataOwner';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { ForgotPasswordModal } from './ForgotPasswordModal';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { PWAInstallButton } from './PWAInstallButton';

interface LoginScreenProps {
  onLogin: (session: UserSession) => void;
  employees: Employee[];
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLogin, employees }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isForgotPasswordOpen, setIsForgotPasswordOpen] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      const result = await signInWithEmailAndPassword(auth, email, password);
      const user = result.user;

      try {
        const userDocRef = doc(db, 'users', user.uid);
        const userDoc = await getDoc(userDocRef);

        if (userDoc.exists()) {
          const data = userDoc.data();
          const isPrimary = (user.email?.toLowerCase() === 'ibra.alobidi@gmail.com') || data.isPrimaryAdmin === true;
          onLogin({
            role: data.role as any,
            employeeId: data.employeeId,
            userName: data.name,
            userId: user.uid,
            email: user.email || '',
            isIndependentAdmin: isPrimary ? false : (data.isIndependentAdmin ?? true),
            isPrimaryAdmin: isPrimary,
            dataOwnerId: resolveDataOwnerId(user.uid, data, user.email),
          });
        } else {
          const isPrimary = (user.email?.toLowerCase() === 'ibra.alobidi@gmail.com');
          try {
            await setDoc(userDocRef, {
              email: user.email,
              name: isPrimary ? 'مدير النظام الرئيسي' : 'مدير النظام',
              role: 'admin',
              isIndependentAdmin: !isPrimary,
              isPrimaryAdmin: isPrimary,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (e) {
             console.warn("Could not save new user document to Firestore:", e);
          }
          
          onLogin({
            role: 'admin',
            userName: isPrimary ? 'مدير النظام الرئيسي' : 'مدير النظام',
            userId: user.uid,
            email: user.email || '',
            isIndependentAdmin: !isPrimary,
            isPrimaryAdmin: isPrimary,
          });
        }
      } catch (docError) {
        // لا نمنح صلاحية المدير عند تعذّر قراءة الصلاحيات؛ يتولى App.tsx استخدام الصلاحيات المحفوظة أو عرض رسالة تعذّر الاتصال
        if (import.meta.env.DEV) console.warn("Firestore unavailable while verifying role:", docError);
      }
    } catch (err: any) {
      if (import.meta.env.DEV) console.error(err);
      setError('البريد الإلكتروني أو كلمة المرور غير صحيحة.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-emerald-50 via-slate-50 to-slate-100 flex flex-col items-center justify-center p-4" dir="rtl">
      <div className="bg-white rounded-3xl w-full max-w-md border border-slate-200 shadow-xl overflow-hidden animate-fade-in">
        <div className="p-8 bg-gradient-to-br from-emerald-700 to-emerald-950 text-white flex flex-col items-center justify-center text-center">
          <div className="w-24 h-24 bg-white/10 rounded-3xl flex items-center justify-center backdrop-blur-md mb-6 shadow-inner border border-white/20">
            <svg 
              xmlns="http://www.w3.org/2000/svg" 
              viewBox="0 0 64 64" 
              className="w-14 h-14 text-white" 
              fill="none" 
              stroke="currentColor" 
              strokeWidth="2.5" 
              strokeLinecap="round" 
              strokeLinejoin="round"
            >
              {/* Open Book Base */}
              <path d="M32 48 C 24 44 14 44 8 46 V 26 C 14 24 24 24 32 28 Z" />
              <path d="M32 48 C 40 44 50 44 56 46 V 26 C 50 24 40 24 32 28 Z" />
              <path d="M32 48 V 28" />
              
              {/* Floating Graduation Cap */}
              <path d="M32 8 L 12 17 L 32 26 L 52 17 Z" />
              <path d="M 18 19.5 V 28 C 18 33 24 37 32 37 C 40 37 46 33 46 28 V 19.5" />
              
              {/* Tech Node / Tassel */}
              <path d="M52 17 V 28" />
              <circle cx="52" cy="31" r="3" fill="currentColor" stroke="none" />
              
              {/* Center Brain/Tech Core Spark */}
              <circle cx="32" cy="17" r="2.5" fill="currentColor" stroke="none" />
              <path d="M32 6 V 3" />
              <path d="M32 61 V 58" />
              <path d="M5 32 H 2" />
              <path d="M62 32 H 59" />
            </svg>
          </div>
          <h1 className="text-2xl font-bold mb-2">تسجيل الدخول</h1>
          <p className="text-emerald-100 text-sm">مرحباً بك في نظام إدارة المدرسة الذكي</p>
        </div>

        <form onSubmit={handleLogin} className="p-8 space-y-5">
          {error && (
            <div role="alert" className="bg-red-50 text-red-700 p-3 rounded-xl flex items-start gap-2 text-sm border border-red-200">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <p>{error}</p>
            </div>
          )}
          
          <div className="space-y-1.5">
            <label htmlFor="login-email" className="text-sm font-bold text-slate-700">البريد الإلكتروني</label>
            <div className="relative">
              <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-slate-400">
                <User className="w-5 h-5" />
              </div>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                inputMode="email"
                value={email}
                onChange={(e) => { setEmail(e.target.value); if (error) setError(''); }}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 pr-10 pl-4 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-colors"
                placeholder="أدخل البريد الإلكتروني"
                required
                disabled={isLoading}
              />
            </div>
          </div>
          
          <div className="space-y-1.5">
            <label htmlFor="login-password" className="text-sm font-bold text-slate-700">كلمة المرور</label>
            <div className="relative">
              <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-slate-400">
                <Lock className="w-5 h-5" />
              </div>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => { setPassword(e.target.value); if (error) setError(''); }}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 pr-10 pl-4 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-colors"
                placeholder="أدخل كلمة المرور"
                required
                disabled={isLoading}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3 px-4 rounded-xl shadow-md transition-all flex items-center justify-center gap-2 mt-4 disabled:opacity-70"
          >
            <LogIn className="w-5 h-5" aria-hidden="true" />
            <span>{isLoading ? 'جاري تسجيل الدخول...' : 'تسجيل الدخول'}</span>
          </button>
          
          <div className="text-center mt-4">
            <button
              type="button"
              onClick={() => setIsForgotPasswordOpen(true)}
              className="text-sm text-emerald-600 hover:text-emerald-700 font-bold transition-colors"
            >
              نسيت كلمة المرور؟
            </button>
          </div>
        </form>
      </div>

      {/* Quick PWA Install Option on Login */}
      <div className="mt-4 flex items-center justify-center">
        <PWAInstallButton variant="badge" />
      </div>

      {/* Forgot Password Modal */}
      <ForgotPasswordModal 
        isOpen={isForgotPasswordOpen} 
        onClose={() => setIsForgotPasswordOpen(false)} 
      />
    </div>
  );
};