import React, { useState, useEffect } from 'react';
import { X, ShieldCheck, UserCheck, GraduationCap, Check, Users, Sparkles } from 'lucide-react';
import { UserRole, UserSession, Employee } from '../types';
import { db } from '../lib/firebase';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';

interface UserRoleModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentSession?: UserSession;
  onSelectRole?: (session: UserSession) => void;
  employees: Employee[];
  
  targetUserId?: string;
  targetUserRole?: UserRole;
  targetUserEmployeeId?: string;
  targetUserName?: string;
  targetUserIsIndependent?: boolean;
  targetUserEmail?: string;
  onUpdateSuccess?: () => void;
}

export const ROLE_LABELS: Record<UserRole, { label: string; desc: string; icon: React.ElementType; color: string; badge: string }> = {
  staff: {
    label: 'إداري / إدارية',
    desc: 'صلاحيات إدارية للموظفين، الجدول، الانتظار، والمناوبة.',
    icon: ShieldCheck,
    color: 'orange',
    badge: 'صلاحيات إدارية 👔',
  },
  admin: {
    label: 'مدير النظام / الإدارة',
    desc: 'صلاحيات كاملة: التعديل والإضافة وإدارة الجداول والإعدادات والتقارير وتعيين البدلاء.',
    icon: ShieldCheck,
    color: 'emerald',
    badge: 'صلاحيات كاملة 🛡️',
  },
  receptionist: {
    label: 'موظف الاستقبال / الاستعلامات',
    desc: 'صلاحيات إدخال التأخير الصباحي، رصد الحضور والغياب، متابعة الإشراف والاطلاع على الموظفين.',
    icon: UserCheck,
    color: 'blue',
    badge: 'تسجيل وتأخير 📋',
  },
  teacher: {
    label: 'معلم / عضو كادر تعليمي',
    desc: 'اطلاع على الجدول الشخصي، حصص الانتظار المكلف بها، بطاقة الموظف، وسجل الحضور والغياب.',
    icon: GraduationCap,
    color: 'amber',
    badge: 'جدول وحصص شخصية 👨‍🏫',
  },
};

export const UserRoleModal: React.FC<UserRoleModalProps> = ({
  isOpen,
  onClose,
  currentSession,
  onSelectRole,
  employees,
  targetUserId,
  targetUserRole,
  targetUserEmployeeId,
  targetUserName,
  targetUserIsIndependent,
  targetUserEmail,
  onUpdateSuccess,
}) => {
  const [selectedRole, setSelectedRole] = useState<UserRole>(targetUserRole || currentSession?.role || 'admin');
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(
    targetUserEmployeeId || currentSession?.employeeId || (employees.find(e => e.role.includes('teacher'))?.id || employees[0]?.id || '')
  );
  const isPrimaryEmail = targetUserEmail?.toLowerCase() === 'ibra.alobidi@gmail.com';
  const [isIndependent, setIsIndependent] = useState<boolean>(
    isPrimaryEmail ? false : (targetUserIsIndependent ?? true)
  );
  const [isUpdating, setIsUpdating] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSelectedRole(targetUserRole || currentSession?.role || 'admin');
      setSelectedTeacherId(targetUserEmployeeId || currentSession?.employeeId || (employees.find(e => e.role.includes('teacher'))?.id || employees[0]?.id || ''));
      setIsIndependent(isPrimaryEmail ? false : (targetUserIsIndependent ?? true));
      setIsUpdating(false);
    }
  }, [isOpen, targetUserRole, currentSession, targetUserEmployeeId, employees, targetUserIsIndependent, isPrimaryEmail]);

  if (!isOpen) return null;

  const handleSave = async () => {
    let userName = targetUserName || 'مدير النظام';
    let empId: string | null = null;

    if (selectedRole === 'staff') {
      userName = targetUserName || 'إداري / إدارية';
    } else if (selectedRole === 'receptionist') {
      userName = targetUserName || 'موظف الاستقبال والانتظار';
    } else if (selectedRole === 'teacher') {
      const teacherObj = employees.find(e => e.id === selectedTeacherId);
      userName = teacherObj ? teacherObj.name : (targetUserName || 'معلم');
      empId = teacherObj?.id || null;
    } else if (selectedRole === 'admin') {
      userName = targetUserName || 'مدير النظام';
    }

    if (targetUserId) {
      setIsUpdating(true);
      try {
        const updateData: any = {
          role: selectedRole,
          employeeId: empId,
          name: userName,
          updatedAt: serverTimestamp(),
        };
        if (selectedRole === 'admin' && !isPrimaryEmail) {
          updateData.isIndependentAdmin = isIndependent;
        } else if (selectedRole !== 'admin') {
          updateData.isIndependentAdmin = false;
        }

        await updateDoc(doc(db, 'users', targetUserId), updateData);
        if (onUpdateSuccess) onUpdateSuccess();
        onClose();
      } catch (error) {
        console.error("Error updating user role:", error);
        alert("حدث خطأ أثناء تحديث الصلاحيات.");
      } finally {
        setIsUpdating(false);
      }
    } else {
      if (onSelectRole) {
        onSelectRole({
          role: selectedRole,
          employeeId: empId || undefined,
          userName,
        });
      }
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in print:hidden">
      <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden text-right">
        {/* Modal Header */}
        <div className="p-5 bg-gradient-to-r from-emerald-600 to-teal-700 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-white/10 rounded-xl backdrop-blur-md">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-base">تبديل دور المستخدم والصلاحيات</h3>
              <p className="text-[11px] text-emerald-100">اختر نوع الحساب لمعاينة الصلاحيات وتخصيص الواجهة</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-white/10 rounded-xl text-emerald-100 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 space-y-4">
          <div className="space-y-2.5">
            {(['admin', 'staff', 'receptionist', 'teacher'] as UserRole[]).map((roleKey) => {
              const info = ROLE_LABELS[roleKey];
              const Icon = info.icon;
              const isSelected = selectedRole === roleKey;

              return (
                <div
                  key={roleKey}
                  onClick={() => setSelectedRole(roleKey)}
                  className={`p-4 rounded-2xl border-2 transition-all cursor-pointer flex items-start justify-between gap-3 ${
                    isSelected
                      ? 'border-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/20 shadow-sm'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`p-2.5 rounded-xl shrink-0 mt-0.5 ${
                        isSelected
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-sm text-slate-900 dark:text-white">
                          {info.label}
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                          {info.badge}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                        {info.desc}
                      </p>

                      {/* Teacher Selection Sub-Option */}
                      {roleKey === 'teacher' && isSelected && (
                        <div className="mt-3 p-3 bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-900/60 rounded-xl space-y-1.5" onClick={(e) => e.stopPropagation()}>
                          <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5 text-emerald-600" />
                            <span>اختر اسم المعلم / المعلمة الحالي:</span>
                          </label>
                          <select
                            value={selectedTeacherId}
                            onChange={(e) => setSelectedTeacherId(e.target.value)}
                            className="w-full text-xs font-bold p-2 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-900 dark:text-white"
                          >
                            {employees.map((emp) => (
                              <option key={emp.id} value={emp.id}>
                                {emp.name} ({emp.subject || 'معلم'})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {/* Admin Independence Sub-Option */}
                      {roleKey === 'admin' && isSelected && !isPrimaryEmail && (
                        <div className="mt-3 p-3 bg-purple-50/80 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 rounded-xl space-y-1.5" onClick={(e) => e.stopPropagation()}>
                          <label className="flex items-start gap-2.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={isIndependent}
                              onChange={(e) => setIsIndependent(e.target.checked)}
                              className="mt-0.5 rounded text-purple-600 focus:ring-purple-500 w-4 h-4 cursor-pointer"
                            />
                            <div>
                              <span className="text-xs font-bold text-purple-900 dark:text-purple-200 block">
                                مسؤول نظام مستقل (مدرسة مستقلة)
                              </span>
                              <span className="text-[11px] text-purple-700 dark:text-purple-300 leading-snug block mt-0.5">
                                عند التفعيل: يعمل هذا المسؤول على بيانات خاصة به منفصلة، ويدير فقط المستخدمين الذين يضيفهم، ويعملون على بياناته. عند الإلغاء: يعمل على بيانات الحساب الذي أضافه.
                              </span>
                            </div>
                          </label>
                        </div>
                      )}
                    </div>
                  </div>

                  <div
                    className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-1 ${
                      isSelected
                        ? 'border-emerald-600 bg-emerald-600 text-white'
                        : 'border-slate-300 dark:border-slate-600'
                    }`}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="pt-2 flex justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold rounded-xl transition-colors text-xs"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={isUpdating}
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-xs transition-colors text-xs flex items-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              <span>{isUpdating ? 'جاري الحفظ...' : 'تأكيد التبديل'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
