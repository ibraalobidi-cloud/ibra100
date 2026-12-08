import React, { useState, useEffect } from 'react';
import { User, Plus, Trash2, Shield, AlertCircle, Eye, EyeOff, Edit, KeyRound, CheckCircle2, UserCheck, Lock, Unlock, Filter } from 'lucide-react';
import { UserRoleModal } from './UserRoleModal';
import { db, auth } from '../lib/firebase';
import { collection, query, where, getDocs, doc, setDoc, updateDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { initializeApp, deleteApp, getApps } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { SystemAccount, UserRole, Employee, UserSession } from '../types';
import { getDualDateString, ROLE_LABELS } from '../utils/helpers';

interface UserManagementAdminProps {
  employees: Employee[];
  currentUserSession?: UserSession | null;
}

export const UserManagementAdmin: React.FC<UserManagementAdminProps> = ({ employees, currentUserSession }) => {
  const [users, setUsers] = useState<SystemAccount[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  
  const [isAdding, setIsAdding] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('receptionist');
  const [newEmployeeId, setNewEmployeeId] = useState('');
  const [newIsIndependentAdmin, setNewIsIndependentAdmin] = useState(true);
  
  const [showPassword, setShowPassword] = useState(false);
  const [editingUser, setEditingUser] = useState<SystemAccount | null>(null);

  // Filter tab for primary admin
  const [activeFilter, setActiveFilter] = useState<'all' | 'primary' | 'independent'>('all');

  const currentAuthUser = auth.currentUser;
  const currentEmail = currentAuthUser?.email?.toLowerCase() || currentUserSession?.email?.toLowerCase() || '';
  const currentUid = currentAuthUser?.uid || currentUserSession?.userId || '';
  
  // The system owner / primary admin
  const isPrimaryAdmin = currentEmail === 'ibra.alobidi@gmail.com' || currentUserSession?.isPrimaryAdmin === true;

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    setIsLoading(true);
    setError('');
    try {
      // المدير الرئيسي يرى كل الحسابات، وغيره يرى فقط الحسابات التي أضافها
      const q = isPrimaryAdmin
        ? query(collection(db, 'users'))
        : query(collection(db, 'users'), where('createdBy', '==', currentUid));
      const snapshot = await getDocs(q);
      const fetchedUsers: SystemAccount[] = [];
      snapshot.forEach(docSnap => {
        const data = docSnap.data();
        const userEmail = (data.email || '').toLowerCase();
        const isUserPrimary = userEmail === 'ibra.alobidi@gmail.com' || data.isPrimaryAdmin === true;
        
        // If not primary admin, default to independent admin if created by someone else or role is admin
        const isIndependent = isUserPrimary ? false : (data.isIndependentAdmin ?? true);

        fetchedUsers.push({
          id: docSnap.id,
          email: data.email || '',
          name: data.name || '',
          role: data.role as UserRole,
          employeeId: data.employeeId,
          createdAt: data.createdAt ? getDualDateString(data.createdAt.toDate()) : '',
          createdBy: data.createdBy,
          creatorEmail: data.creatorEmail,
          createdByName: data.createdByName,
          isIndependentAdmin: isIndependent,
          isPrimaryAdmin: isUserPrimary,
        });
      });
      setUsers(fetchedUsers);
    } catch (e) {
      console.error("Error fetching users:", e);
      setError('فشل في جلب المستخدمين. تأكد من صلاحياتك واتصالك بالإنترنت.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail || !newPassword || !newName) {
      setError('يرجى تعبئة جميع الحقول المطلوبة');
      return;
    }
    
    setIsLoading(true);
    setError('');
    setSuccessMessage('');
    
    // Create secondary app to avoid logging out current user
    const secondaryApp = getApps().find(app => app.name === "Secondary") || initializeApp(firebaseConfig, "Secondary");
    const secondaryAuth = getAuth(secondaryApp);
    
    try {
      const userCredential = await createUserWithEmailAndPassword(secondaryAuth, newEmail.trim(), newPassword);
      const uid = userCredential.user.uid;
      
      const adminCreatorName = currentUserSession?.userName || currentAuthUser?.displayName || (isPrimaryAdmin ? 'المدير العام' : 'مسؤول النظام');

      // Save to firestore with createdBy and isolation flag
      const userData: any = {
        email: newEmail.trim().toLowerCase(),
        name: newName.trim(),
        role: newRole,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: currentUid,
        creatorEmail: currentEmail,
        createdByName: adminCreatorName,
        // صاحب البيانات الذي يعمل عليه المستخدم الجديد = صاحب بيانات من أضافه
        parentOwnerId: currentUserSession?.dataOwnerId || currentUid,
        // المدير الذي يضيفه المدير الرئيسي يمكن أن يكون مستقلاً؛ ومن يضيفه مسؤول مستقل يعمل على بيانات مدرسته
        isIndependentAdmin: newRole === 'admin' ? (isPrimaryAdmin ? newIsIndependentAdmin : false) : false,
        isPrimaryAdmin: false,
      };
      
      if (newRole === 'teacher' && newEmployeeId) {
        userData.employeeId = newEmployeeId;
      }

      await setDoc(doc(db, 'users', uid), userData);
      
      // sign out the secondary app
      await secondaryAuth.signOut();
      await deleteApp(secondaryApp);
      
      // Reset form
      setNewEmail('');
      setNewPassword('');
      setNewName('');
      setNewRole('receptionist');
      setNewEmployeeId('');
      setNewIsIndependentAdmin(true);
      setIsAdding(false);
      
      setSuccessMessage('تمت إضافة المستخدم بنجاح.');
      setTimeout(() => setSuccessMessage(''), 4000);

      await fetchUsers();
    } catch (e: any) {
      console.error("Error creating user:", e);
      let errorMessage = e.message || 'حدث خطأ أثناء إنشاء المستخدم';
      if (e.code === 'auth/email-already-in-use') {
        errorMessage = 'البريد الإلكتروني مسجل مسبقاً في النظام. يرجى استخدام بريد إلكتروني آخر.';
      } else if (e.code === 'auth/weak-password') {
        errorMessage = 'كلمة المرور ضعيفة. يرجى استخدام 6 أحرف أو أرقام على الأقل.';
      }
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  const handleToggleIndependence = async (targetUser: SystemAccount) => {
    if (!isPrimaryAdmin) {
      setError('فقط المدير الرئيسي يمتلك صلاحية تغيير وضع عزل المسؤولين.');
      return;
    }
    if (targetUser.isPrimaryAdmin || targetUser.email.toLowerCase() === 'ibra.alobidi@gmail.com') {
      setError('لا يمكن تعديل وضع عزل حساب المدير الرئيسي');
      return;
    }

    try {
      setIsLoading(true);
      const nextState = !targetUser.isIndependentAdmin;
      await updateDoc(doc(db, 'users', targetUser.id), {
        isIndependentAdmin: nextState,
        updatedAt: serverTimestamp(),
      });
      setSuccessMessage(`تم ${nextState ? 'تحويل المستخدم إلى مسؤول مستقل ببيانات خاصة به' : 'إلغاء الاستقلال: صار يعمل على بيانات الحساب الذي أضافه'} بنجاح.`);
      setTimeout(() => setSuccessMessage(''), 4000);
      await fetchUsers();
    } catch (err: any) {
      console.error("Error updating admin status:", err);
      setError('حدث خطأ أثناء تعديل صلاحية العزل.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResetUserPassword = async (email: string) => {
    if (!email) return;
    if (window.confirm('هل أنت متأكد من إرسال رابط إعادة تعيين كلمة المرور إلى هذا المستخدم؟')) {
      try {
        setIsLoading(true);
        setError('');
        setSuccessMessage('');
        await sendPasswordResetEmail(auth, email);
        setSuccessMessage('تم إرسال رابط استعادة كلمة المرور إلى ' + email + ' بنجاح.');
        setTimeout(() => setSuccessMessage(''), 5000);
      } catch (e: any) {
        console.error("Error sending reset email:", e);
        setError('حدث خطأ أثناء إرسال رابط استعادة كلمة المرور.');
      } finally {
        setIsLoading(false);
      }
    }
  };

  const handleDeleteUser = async (userToDelete: SystemAccount) => {
    if (userToDelete.isPrimaryAdmin || userToDelete.email.toLowerCase() === 'ibra.alobidi@gmail.com') {
      setError('لا يمكن حذف حساب المدير العام الرئيسي للنظام');
      return;
    }
    
    // Check permission: Independent admins can ONLY delete users they created
    if (!isPrimaryAdmin) {
      const isCreatedByMe = (userToDelete.createdBy && userToDelete.createdBy === currentUid) ||
                            (userToDelete.creatorEmail && userToDelete.creatorEmail.toLowerCase() === currentEmail);
      if (!isCreatedByMe) {
        setError('لا يمكنك حذف مستخدم لم تقم أنت بإضافته.');
        return;
      }
    }

    if (isPrimaryAdmin && userToDelete.role === 'admin' && users.filter(u => u.role === 'admin').length <= 1) {
      setError('لا يمكن حذف حساب المدير الوحيد');
      return;
    }
    
    if (window.confirm(`هل أنت متأكد من حذف المستخدم "${userToDelete.name}"؟ لا يمكن التراجع عن هذا الإجراء.`)) {
      try {
        setIsLoading(true);
        await deleteDoc(doc(db, 'users', userToDelete.id));
        setSuccessMessage('تم حذف المستخدم بنجاح.');
        setTimeout(() => setSuccessMessage(''), 4000);
        await fetchUsers();
      } catch (e: any) {
        console.error("Error deleting user:", e);
        setError('حدث خطأ أثناء حذف المستخدم');
      } finally {
        setIsLoading(false);
      }
    }
  };

  // Filtered users according to user's permissions:
  // 1. Primary Admin: can see all users, and can filter by tab
  // 2. Independent Admin: strictly sees ONLY users created by themselves (u.createdBy === currentUid || u.creatorEmail === currentEmail)
  const visibleUsers = users.filter(user => {
    if (isPrimaryAdmin) {
      if (activeFilter === 'primary') {
        // Users belonging to the primary administration
        return user.isPrimaryAdmin || user.createdBy === currentUid || user.creatorEmail === currentEmail || (!user.createdBy && !user.isIndependentAdmin);
      }
      if (activeFilter === 'independent') {
        // Users that are independent admins or created by independent admins
        return user.isIndependentAdmin || (user.createdBy && user.createdBy !== currentUid && !user.isPrimaryAdmin);
      }
      return true;
    }

    // Independent Admin: STRICT ISOLATION
    // Only sees users they created!
    const isCreatedByMe = (user.createdBy && user.createdBy === currentUid) ||
                          (user.creatorEmail && user.creatorEmail.toLowerCase() === currentEmail);
    return isCreatedByMe;
  });

  return (
    <div className="mt-8 border-t border-slate-200 dark:border-slate-800 pt-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Shield className="w-5 h-5 text-indigo-500" />
            <span>إدارة حسابات المستخدمين</span>
            {isPrimaryAdmin ? (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-800">
                لوحة المالك والمدير الرئيسي 👑
              </span>
            ) : (
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-300 dark:border-purple-800">
                مسؤول نظام مستقل 🛡️
              </span>
            )}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {isPrimaryAdmin 
              ? 'إدارة حسابات النظام وتعيين الصلاحيات وعزل مسؤولي النظام المستقلين.'
              : 'يمكنك هنا إضافة وإدارة الحسابات التابعة لك فقط ضمن صلاحياتك المعزولة.'}
          </p>
        </div>

        {!isAdding && (
          <button
            onClick={() => setIsAdding(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs transition-colors shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة مستخدم</span>
          </button>
        )}

        {/* Editing User Modal */}
        {editingUser && (
          <UserRoleModal
            isOpen={!!editingUser}
            onClose={() => setEditingUser(null)}
            employees={employees}
            targetUserId={editingUser.id}
            targetUserRole={editingUser.role}
            targetUserEmployeeId={editingUser.employeeId}
            targetUserName={editingUser.name}
            targetUserIsIndependent={editingUser.isIndependentAdmin}
            targetUserEmail={editingUser.email}
            onUpdateSuccess={() => {
              setEditingUser(null);
              fetchUsers();
            }}
          />
        )}
      </div>

      {/* Independent Admin Security Banner */}
      {!isPrimaryAdmin && (
        <div className="mb-4 p-3.5 bg-gradient-to-r from-purple-50 to-indigo-50 dark:from-purple-950/30 dark:to-indigo-950/30 border border-purple-200 dark:border-purple-800 rounded-2xl flex items-start gap-3">
          <Lock className="w-5 h-5 text-purple-600 dark:text-purple-400 shrink-0 mt-0.5" />
          <div className="text-xs leading-relaxed text-purple-900 dark:text-purple-200">
            <span className="font-bold block mb-0.5">وضع الصلاحية المعزولة مفعل لحسابك:</span>
            أنت مسجل كـ <strong>مسؤول نظام مستقل</strong>. تظهر هنا فقط الحسابات التي تضيفها بنفسك، وكل من تضيفه يعمل على بيانات مدرستك حسب الصلاحية التي تختارها له: المدير والإداري والاستقبال يعدّلون، والمعلم يطّلع فقط.
          </div>
        </div>
      )}

      {/* Filter Tabs for Primary Admin */}
      {isPrimaryAdmin && (
        <div className="flex items-center gap-2 mb-4 overflow-x-auto pb-1 text-xs">
          <span className="text-slate-500 font-bold flex items-center gap-1 shrink-0">
            <Filter className="w-3.5 h-3.5" />
            تصفية العرض:
          </span>
          <button
            type="button"
            onClick={() => setActiveFilter('all')}
            className={`px-3 py-1.5 rounded-lg font-bold transition-colors ${
              activeFilter === 'all'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            جميع المستخدمين ({users.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveFilter('primary')}
            className={`px-3 py-1.5 rounded-lg font-bold transition-colors ${
              activeFilter === 'primary'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            المضافين عبر الإدارة الرئيسية ({users.filter(u => u.isPrimaryAdmin || u.createdBy === currentUid || u.creatorEmail === currentEmail || (!u.createdBy && !u.isIndependentAdmin)).length})
          </button>
          <button
            type="button"
            onClick={() => setActiveFilter('independent')}
            className={`px-3 py-1.5 rounded-lg font-bold transition-colors ${
              activeFilter === 'independent'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'bg-slate-100 hover:bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
            }`}
          >
            المسؤولين المستقلين ومستخدميهم ({users.filter(u => u.isIndependentAdmin || (u.createdBy && u.createdBy !== currentUid && !u.isPrimaryAdmin)).length})
          </button>
        </div>
      )}

      {error && (
        <div className="mb-4 p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 rounded-xl text-xs flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {successMessage && (
        <div className="mb-4 p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 rounded-xl text-xs flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{successMessage}</span>
        </div>
      )}

      {isAdding && (
        <form onSubmit={handleAddUser} className="mb-6 p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-slate-700 dark:text-slate-200 text-sm">إضافة مستخدم جديد للنظام</h4>
            <span className="text-[11px] font-bold text-slate-500">
              {isPrimaryAdmin ? 'إضافة بحساب الإدارة الرئيسية' : 'إضافة مستخدم تابع لصلاحيتك'}
            </span>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">الاسم الكامل *</label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500"
                placeholder="أحمد محمد"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">البريد الإلكتروني *</label>
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 text-left"
                dir="ltr"
                placeholder="user@school.com"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">كلمة المرور *</label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 text-left"
                  dir="ltr"
                  minLength={6}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="text-[10px] text-slate-500 mt-1">يجب أن تتكون من 6 أحرف أو أرقام على الأقل</p>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">الدور / الصلاحية *</label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as UserRole)}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500"
              >
                <option value="admin">مدير نظام (صلاحيات إدارية)</option>
                <option value="receptionist">موظف استقبال (إدارة الحضور والغياب)</option>
                <option value="teacher">معلم (عرض فقط)</option>
                <option value="staff">إداري / إدارية</option>
              </select>
            </div>
            
            {/* If adding an Admin, provide independent isolation toggle */}
            {newRole === 'admin' && isPrimaryAdmin && (
              <div className="md:col-span-2 p-3.5 bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 rounded-xl space-y-2">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newIsIndependentAdmin}
                    onChange={(e) => setNewIsIndependentAdmin(e.target.checked)}
                    className="mt-0.5 rounded text-purple-600 focus:ring-purple-500 w-4 h-4 cursor-pointer"
                  />
                  <div>
                    <span className="text-xs font-bold text-purple-900 dark:text-purple-200 block">
                      مسؤول نظام مستقل (مدرسة مستقلة ببياناتها)
                    </span>
                    <span className="text-[11px] text-purple-700 dark:text-purple-300 leading-snug block mt-0.5">
                      يعمل على بيانات خاصة به منفصلة عن بياناتك، ويدير فقط المستخدمين الذين يضيفهم، وهؤلاء يعملون على بيانات مدرسته حسب صلاحياتهم. بدون هذا الخيار يعمل المسؤول على بياناتك أنت.
                    </span>
                  </div>
                </label>
              </div>
            )}

            {newRole === 'teacher' && (
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">المعلم المرتبط بالأنظمة</label>
                <select
                  value={newEmployeeId}
                  onChange={(e) => setNewEmployeeId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500"
                  required
                >
                  <option value="">-- اختر الموظف / المعلم --</option>
                  {employees.map(emp => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} ({ROLE_LABELS[emp.role] || emp.role} - {emp.subject})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          
          <div className="flex items-center justify-end gap-2 mt-4 pt-4 border-t border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setIsAdding(false)}
              className="px-4 py-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl text-xs font-bold transition-colors"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={isLoading}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-colors disabled:opacity-50 flex items-center gap-1.5"
            >
              {isLoading ? 'جاري الإضافة...' : 'إضافة المستخدم'}
            </button>
          </div>
        </form>
      )}

      {isLoading && !isAdding ? (
        <div className="flex justify-center p-8">
          <div className="animate-spin w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full" />
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs divide-y divide-slate-100 dark:divide-slate-800">
          {visibleUsers.map(user => {
            const isOwnerAccount = user.isPrimaryAdmin || user.email.toLowerCase() === 'ibra.alobidi@gmail.com';
            const isSelf = user.id === currentUid || user.email.toLowerCase() === currentEmail;
            const canManage = isPrimaryAdmin || user.createdBy === currentUid || user.creatorEmail === currentEmail;

            return (
              <div key={user.id} className="p-3.5 space-y-2.5 hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors">
                {/* الاسم والبريد */}
                <div className="min-w-0">
                      <div className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                        <User className="w-4 h-4 text-slate-400 shrink-0" />
                        <span>{user.name}</span>
                        {isSelf && (
                          <span className="text-[10px] font-bold px-1.5 py-0.2 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded">
                            (أنت)
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2" dir="ltr">
                        <span className="break-all">{user.email}</span>
                        {isPrimaryAdmin && user.createdByName && (
                          <span className="text-[10px] text-slate-400 font-sans" dir="rtl">
                            • أضيف بواسطة: {user.createdByName}
                          </span>
                        )}
                      </div>
                </div>

                {/* الصلاحية وتاريخ الإضافة */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-col gap-1 items-start">
                        {isOwnerAccount ? (
                          <span className="px-2.5 py-1 rounded-lg text-[10px] font-extrabold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300 dark:border-amber-800 flex items-center gap-1">
                            <span>👑 مدير رئيسي (المالك)</span>
                          </span>
                        ) : user.role === 'admin' ? (
                          <div className="flex items-center gap-1.5">
                            <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold ${
                              user.isIndependentAdmin
                                ? 'bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200 dark:border-purple-800'
                                : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                            }`}>
                              {user.isIndependentAdmin ? 'مسؤول نظام مستقل 🛡️' : 'مدير نظام (كامل)'}
                            </span>
                            {/* Quick toggle for Primary Admin */}
                            {isPrimaryAdmin && (
                              <button
                                type="button"
                                onClick={() => handleToggleIndependence(user)}
                                title={user.isIndependentAdmin ? "تحويل إلى مدير كامل الصلاحية (إلغاء العزل)" : "تحويل إلى مسؤول مستقل (عزل رؤية المستخدمين)"}
                                className="p-1 text-slate-400 hover:text-purple-600 rounded transition-colors"
                              >
                                {user.isIndependentAdmin ? <Lock className="w-3.5 h-3.5 text-purple-600" /> : <Unlock className="w-3.5 h-3.5 text-slate-400" />}
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold ${
                            user.role === 'receptionist' ? 'bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300' :
                            user.role === 'staff' ? 'bg-orange-100 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300' :
                            'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                          }`}>
                            {user.role === 'receptionist' ? 'استقبال' :
                             user.role === 'staff' ? 'إداري / إدارية' : 'معلم'}
                          </span>
                        )}
                        {user.isIndependentAdmin && user.role === 'admin' && (
                          <span className="text-[10px] text-purple-600 dark:text-purple-400 font-medium">
                            يرى فقط المستخدمين الذين يضيفهم
                          </span>
                        )}
                      </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    أضيف في: {user.createdAt}
                  </span>
                </div>

                {/* الإجراءات */}
                <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => handleResetUserPassword(user.email)}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200 dark:border-amber-900/60 rounded-lg transition-colors"
                    title="إرسال رابط إعادة تعيين كلمة المرور إلى بريد المستخدم"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>كلمة المرور</span>
                  </button>

                  {canManage && (
                    <button
                      type="button"
                      onClick={() => setEditingUser(user)}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900/60 rounded-lg transition-colors"
                      title="تعديل الصلاحيات والعزل"
                    >
                      <Edit className="w-3.5 h-3.5" />
                      <span>تغيير الصلاحية</span>
                    </button>
                  )}

                  {!isOwnerAccount && canManage && (
                    <button
                      type="button"
                      onClick={() => handleDeleteUser(user)}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300 border border-rose-200 dark:border-rose-900/60 rounded-lg transition-colors"
                      title="حذف"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {visibleUsers.length === 0 && (
            <div className="px-4 py-10 text-center text-slate-500 dark:text-slate-400 text-sm">
                    {!isPrimaryAdmin ? (
                      <div className="space-y-2">
                        <p className="font-bold text-slate-700 dark:text-slate-300">لا يوجد مستخدمين مضافين بواسطتك حتى الآن</p>
                        <p className="text-xs text-slate-400">
                          بصفتك مسؤول نظام مستقل، تظهر هنا فقط الحسابات التي تنشئها بنفسك. انقر على «إضافة مستخدم» أعلاه للبدء في إضافة مستخدميك.
                        </p>
                      </div>
                    ) : (
                      'لا يوجد مستخدمين مطابقين لخيارات التصفية'
                    )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
