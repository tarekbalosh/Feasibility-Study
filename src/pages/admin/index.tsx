import React, { useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { Eye, EyeOff, ShieldCheck, Loader2, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { GetServerSideProps } from 'next';
import { ADMIN_COOKIE, verifyAdminSession } from '@/lib/adminSession';
import { usePlatformAdmin } from '@/hooks/usePlatformAdmin';
import { useAuth } from '@/context/AuthContext';

export default function AdminLogin() {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const { user } = useAuth();
  const { isPlatformAdmin, isEntering, enterPlatformDashboard } = usePlatformAdmin();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });

      let data;
      try {
        data = await res.json();
      } catch {
        data = {};
      }

      if (res.ok) {
        router.push('/admin/dashboard');
      } else {
        setError(data.message || 'كلمة المرور غير صحيحة أو تم تجاوز الحد المسموح.');
      }
    } catch {
      setError('حدث خطأ في الاتصال. حاول مجدداً.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div dir="rtl" className="min-h-screen bg-gray-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <Head>
        <title>دخول لوحة إدارة المنصة</title>
      </Head>

      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="mx-auto w-12 h-12 rounded-2xl bg-brand-blue-light text-brand-blue flex items-center justify-center mb-3 border border-brand-blue-border">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <h2 className="text-center text-3xl font-extrabold text-gray-900">
          دخول لوحة إدارة المنصة
        </h2>
        <p className="mt-2 text-center text-sm text-gray-500">
          الإدارة العامة لمنصة Enterplan
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md space-y-4">
        {isPlatformAdmin && user && (
          <div className="bg-white py-6 px-4 shadow sm:rounded-lg sm:px-10 border border-brand-blue-border/70">
            <p className="text-sm font-semibold text-gray-900 mb-1">
              مرحباً {user.name}
            </p>
            <p className="text-xs text-gray-500 mb-4">
              حسابك ({user.email}) مصرّح له بالوصول إلى لوحة إدارة المنصة.
            </p>
            <Button
              type="button"
              onClick={() => void enterPlatformDashboard()}
              disabled={isEntering}
              className="w-full flex items-center justify-center gap-2 py-2.5"
            >
              {isEntering ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>جارٍ الانتقال...</span>
                </>
              ) : (
                <>
                  <span>الانتقال إلى لوحة إدارة المنصة</span>
                  <ArrowLeft className="w-4 h-4" />
                </>
              )}
            </Button>
          </div>
        )}

        <div className="bg-white py-8 px-4 shadow sm:rounded-lg sm:px-10 border border-gray-100">
          <form className="space-y-6" onSubmit={handleSubmit}>
            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700">
                كلمة مرور مدير النظام
              </label>
              <div className="mt-1 relative rounded-md shadow-sm">
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="appearance-none block w-full px-3 py-2 pr-10 border border-gray-300 rounded-md placeholder-gray-400 focus:outline-none focus:ring-primary focus:border-primary sm:text-sm"
                  dir="ltr"
                />
                <button
                  type="button"
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-gray-400 hover:text-gray-500"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? (
                    <EyeOff className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Eye className="h-5 w-5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            {error && (
              <div className="text-red-600 text-sm font-medium text-center bg-red-50 p-2 rounded">
                {error}
              </div>
            )}

            <div>
              <Button
                type="submit"
                variant={isPlatformAdmin ? 'outline' : 'primary'}
                className="w-full flex justify-center py-2.5"
                disabled={loading}
              >
                {loading ? 'جاري التحقق...' : 'دخول إلى لوحة التحكم'}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

export const getServerSideProps: GetServerSideProps = async (context) => {
  if (verifyAdminSession(context.req.cookies?.[ADMIN_COOKIE])) {
    return {
      redirect: {
        destination: '/admin/dashboard',
        permanent: false,
      },
    };
  }

  return {
    props: {},
  };
};
