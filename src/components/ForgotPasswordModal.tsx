import React, { useEffect, useState } from 'react';
import { HelpCircle, ShieldCheck, X } from 'lucide-react';
import { sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '../lib/firebase';

interface ForgotPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ForgotPasswordModal: React.FC<ForgotPasswordModalProps> = ({ isOpen, onClose }) => {
  const [resetEmail, setResetEmail] = useState('');
  const [resetMessage, setResetMessage] = useState('');
  const [isResetting, setIsResetting] = useState(false);

  // إغلاق النافذة بزر Esc
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setResetMessage('');
        setResetEmail('');
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail) return;
    setIsResetting(true);
    setResetMessage('');
    try {
      await sendPasswordResetEmail(auth, resetEmail);
      setResetMessage('تم إرسال رابط استعادة كلمة المرور إلى بريدك الإلكتروني بنجاح.');
      setResetEmail('');
    } catch (err: any) {
      if (import.meta.env.DEV) console.error(err);
      if (err.code === 'auth/user-not-found') {
        setResetMessage('البريد الإلكتروني غير مسجل في النظام.');
      } else {
        setResetMessage('حدث خطأ أثناء إرسال رابط الاستعادة. تأكد من صحة البريد الإلكتروني.');
      }
    } finally {
      setIsResetting(false);
    }
  };

  const handleClose = () => {
    setResetMessage('');
    setResetEmail('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in" dir="rtl" role="dialog" aria-modal="true">
      <div className="bg-white rounded-3xl max-w-sm w-full border border-slate-200 shadow-2xl overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="font-bold text-slate-800 flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-emerald-600" />
            استعادة كلمة المرور
          </h3>
          <button
            type="button"
            onClick={handleClose}
            aria-label="إغلاق"
            className="p-1.5 hover:bg-slate-100 rounded-xl text-slate-500 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 space-y-4">
          <div className="w-16 h-16 bg-emerald-50 rounded-full flex items-center justify-center mx-auto text-emerald-600 mb-2">
            <ShieldCheck className="w-8 h-8" />
          </div>
          <p className="text-slate-600 text-sm leading-relaxed text-center">
            أدخل بريدك الإلكتروني المسجل وسنقوم بإرسال رابط لإعادة تعيين كلمة المرور.
          </p>
          
          {resetMessage && (
            <div className={`p-3 rounded-xl text-sm ${resetMessage.includes('بنجاح') ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
              {resetMessage}
            </div>
          )}

          <form onSubmit={handleResetPassword} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="reset-email" className="text-sm font-bold text-slate-700">البريد الإلكتروني</label>
              <input
                id="reset-email"
                type="email"
                autoComplete="email"
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl py-2.5 px-4 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-colors text-left"
                dir="ltr"
                placeholder="name@example.com"
                required
                disabled={isResetting}
              />
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={handleClose}
                className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold rounded-xl transition-colors"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={isResetting || !resetEmail}
                className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-md transition-all disabled:opacity-70"
              >
                {isResetting ? 'جاري الإرسال...' : 'إرسال الرابط'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
