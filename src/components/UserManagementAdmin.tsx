import React, { useState, useEffect } from 'react';
import { User, Plus, Trash2, Shield, AlertCircle, Eye, EyeOff, Edit, KeyRound } from 'lucide-react';
import { UserRoleModal } from './UserRoleModal';
import { db, auth } from '../lib/firebase';
import { collection, query, getDocs, doc, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { initializeApp, deleteApp, getApp, getApps } from 'firebase/app';
import { getAuth, createUserWithEmailAndPassword, deleteUser, sendPasswordResetEmail } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { SystemAccount, UserRole, Employee } from '../types';
import { getDualDateString } from '../utils/helpers';

interface UserManagementAdminProps {
  employees: Employee[];
}

export const UserManagementAdmin: React.FC<UserManagementAdminProps> = ({ employees }) => {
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
  
  const [showPassword, setShowPassword] = useState(false);
  const [editingUser, setEditingUser] = useState<SystemAccount | null>(null);

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    setIsLoading(true);
    try {
      const q = query(collection(db, 'users'));
      const snapshot = await getDocs(q);
      const fetchedUsers: SystemAccount[] = [];
      snapshot.forEach(doc => {
        const data = doc.data();
        fetchedUsers.push({
          id: doc.id,
          email: data.email || '',
          name: data.name || '',
          role: data.role as UserRole,
          employeeId: data.employeeId,
          createdAt: data.createdAt ? getDualDateString(data.createdAt.toDate()) : '',
        });
      });
      setUsers(fetchedUsers);
    } catch (e) {
      console.error("Error fetching users:", e);
      setError('فشل في جلب المستخدمين. تأكد من صلاحياتك.');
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
    
    // Create secondary app to avoid logging out current user
    const secondaryApp = getApps().find(app => app.name === "Secondary") || initializeApp(firebaseConfig, "Secondary");
    const secondaryAuth = getAuth(secondaryApp);
    
    try {
      const userCredential = await createUserWithEmailAndPassword(secondaryAuth, newEmail, newPassword);
      const uid = userCredential.user.uid;
      
      // Save to firestore
      const userData: any = {
        email: newEmail,
        name: newName,
        role: newRole,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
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
      setIsAdding(false);
      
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

  const handleDeleteUser = async (id: string, role: string) => {
    if (role === 'admin' && users.filter(u => u.role === 'admin').length <= 1) {
      setError('لا يمكن حذف حساب المدير الوحيد');
      return;
    }
    
    if (window.confirm('هل أنت متأكد من حذف هذا المستخدم؟ لا يمكن التراجع عن هذا الإجراء.')) {
      try {
        setIsLoading(true);
        // Note: we can't easily delete auth user from client without them signing in,
        // but we can remove their firestore document which revokes system access based on our logic.
        await deleteDoc(doc(db, 'users', id));
        await fetchUsers();
      } catch (e: any) {
        console.error("Error deleting user:", e);
        setError('حدث خطأ أثناء حذف المستخدم');
      } finally {
        setIsLoading(false);
      }
    }
  };

  return (
    <div className="mt-8 border-t border-slate-200 pt-6">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-bold text-slate-800 flex items-center gap-2">
          <Shield className="w-5 h-5 text-indigo-500" />
          إدارة حسابات المستخدمين
        </h3>
        {!isAdding && (
          <button
            onClick={() => setIsAdding(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 text-indigo-600 hover:bg-indigo-100 rounded-xl font-bold text-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            إضافة مستخدم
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
          onUpdateSuccess={() => {
            setEditingUser(null);
            fetchUsers();
          }}
        />
      )}
    </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 text-red-700 rounded-xl text-xs flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {isAdding && (
        <form onSubmit={handleAddUser} className="mb-6 p-4 bg-slate-50 border border-slate-200 rounded-2xl space-y-4">
          <h4 className="font-bold text-slate-700 text-sm mb-2">إضافة مستخدم جديد للنظام</h4>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">الاسم الكامل *</label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500"
                placeholder="أحمد محمد"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">البريد الإلكتروني *</label>
              <input
                type="email"
                required
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 text-left"
                dir="ltr"
                placeholder="user@school.com"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">كلمة المرور *</label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500 text-left"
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
              <label className="block text-xs font-medium text-slate-700 mb-1">الدور / الصلاحية *</label>
              <select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as UserRole)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500"
              >
                <option value="admin">مدير نظام (صلاحيات كاملة)</option>
                <option value="receptionist">موظف استقبال (إدارة الحضور والغياب)</option>
                <option value="teacher">معلم (عرض فقط)</option>
                <option value="staff">إداري / إدارية</option>
              </select>
            </div>
            
            {newRole === 'teacher' && (
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">المعلم المرتبط بالأنظمة</label>
                <select
                  value={newEmployeeId}
                  onChange={(e) => setNewEmployeeId(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-indigo-500"
                  required
                >
                  <option value="">-- اختر المعلم --</option>
                  {employees.filter(e => e.role === 'teacher').map(emp => (
                    <option key={emp.id} value={emp.id}>{emp.name}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
          
          <div className="flex items-center justify-end gap-2 mt-4 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsAdding(false)}
              className="px-4 py-2 text-slate-600 hover:bg-slate-100 rounded-xl text-xs font-bold transition-colors"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={isLoading}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-colors disabled:opacity-50"
            >
              {isLoading ? 'جاري الإضافة...' : 'إضافة المستخدم'}
            </button>
          </div>
        </form>
      )}

      {isLoading && !isAdding ? (
        <div className="flex justify-center p-4">
          <div className="animate-spin w-5 h-5 border-2 border-indigo-500 border-t-transparent rounded-full" />
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200">
          <table className="w-full text-sm text-right">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
              <tr>
                <th className="px-4 py-3 font-medium">المستخدم</th>
                <th className="px-4 py-3 font-medium">الدور</th>
                <th className="px-4 py-3 font-medium">تاريخ الإضافة</th>
                <th className="px-4 py-3 font-medium w-16">إجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {users.map(user => (
                <tr key={user.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-4 py-3">
                    <div className="font-bold text-slate-800 flex items-center gap-2">
                      <User className="w-4 h-4 text-slate-400" />
                      {user.name}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5" dir="ltr">{user.email}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold ${
                      user.role === 'admin' ? 'bg-purple-100 text-purple-700' :
                      user.role === 'receptionist' ? 'bg-blue-100 text-blue-700' :
                      user.role === 'staff' ? 'bg-orange-100 text-orange-700' :
                      'bg-emerald-100 text-emerald-700'
                    }`}>
                      {user.role === 'admin' ? 'مدير نظام' :
                       user.role === 'receptionist' ? 'استقبال' :
                       user.role === 'staff' ? 'إداري / إدارية' : 'معلم'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">
                    {user.createdAt}
                  </td>
                  <td className="px-4 py-3 flex items-center gap-1">
                    <button
                      onClick={() => handleResetUserPassword(user.email)}
                      className="p-1.5 text-amber-500 hover:bg-amber-50 rounded-lg transition-colors"
                      title="إعادة تعيين كلمة المرور"
                    >
                      <KeyRound className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setEditingUser(user)}
                      className="p-1.5 text-blue-500 hover:bg-blue-50 rounded-lg transition-colors"
                      title="تعديل الصلاحيات"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteUser(user.id, user.role)}
                      className="p-1.5 text-rose-500 hover:bg-rose-50 rounded-lg transition-colors"
                      title="حذف"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {users.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-4 py-8 text-center text-slate-500 text-sm">
                    لا يوجد مستخدمين مضافين
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
