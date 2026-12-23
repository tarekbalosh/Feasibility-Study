import React from 'react';
import { withAdminAuth } from '@/lib/adminAuth';
import Head from 'next/head';
import { useQuery } from '@tanstack/react-query';
import { AdminLayout } from '@/layouts/AdminLayout';
import { getOverview } from '@/services/admin.service';
import { StatCard, StatCardSkeleton } from '@/components/dashboard/StatCard';
import { Users, Briefcase, FolderGit2, Activity, CreditCard } from 'lucide-react';
import { formatNumber } from '@/utils/formatters';

export default function AdminDashboard() {
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ['admin-overview'],
    queryFn: getOverview,
  });

  if (isLoading) {
    return (
      <AdminLayout>
        <Head>
          <title>لوحة الإدارة - Enterplan</title>
        </Head>
        <div className="mb-8">
          <h1 className="text-3xl font-bold tracking-tight text-gray-900">نظرة عامة</h1>
          <p className="mt-2 text-sm text-gray-500">إحصائيات النظام والأداء العام لمنصة Enterplan.</p>
        </div>
        <div
          className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 items-stretch"
          aria-busy="true"
        >
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
          <StatCardSkeleton />
        </div>
      </AdminLayout>
    );
  }

  if (error || !data?.success) {
    return (
      <AdminLayout>
        <Head>
          <title>لوحة الإدارة - Enterplan</title>
        </Head>
        <div className="flex h-[60vh] flex-col items-center justify-center gap-4 text-center px-4">
          <p className="text-sm font-medium text-red-600">
            حدث خطأ أثناء تحميل البيانات. يرجى التأكد من صلاحياتك أو إعادة المحاولة.
          </p>
          <button
            type="button"
            onClick={() => void refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-2 rounded-xl bg-brand-blue hover:bg-brand-blue-hover px-5 py-2.5 text-sm font-semibold text-white shadow-sm disabled:opacity-60 transition-colors"
          >
            {isFetching ? 'جارٍ إعادة المحاولة...' : 'إعادة المحاولة'}
          </button>
        </div>
      </AdminLayout>
    );
  }

  const stats = data.data;

  const statCards = [
    { title: 'إجمالي المستخدمين', value: stats.totalUsers, icon: Users, color: 'blue' as const },
    { title: 'مساحات العمل', value: stats.totalWorkspaces, icon: Briefcase, color: 'emerald' as const },
    { title: 'إجمالي المشاريع', value: stats.totalProjects, icon: FolderGit2, color: 'indigo' as const },
    { title: 'عمليات الأدوات', value: stats.totalToolRuns, icon: Activity, color: 'amber' as const },
    { title: 'الإيرادات ($)', value: stats.revenue, icon: CreditCard, color: 'emerald' as const },
  ];

  return (
    <AdminLayout>
      <Head>
        <title>لوحة الإدارة - Enterplan</title>
      </Head>

      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight text-gray-900">نظرة عامة</h1>
        <p className="mt-2 text-sm text-gray-500">إحصائيات النظام والأداء العام لمنصة Enterplan.</p>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 items-stretch">
        {statCards.map((stat, i) => (
          <StatCard
            key={i}
            title={stat.title}
            value={formatNumber(stat.value)}
            icon={stat.icon}
            color={stat.color}
          />
        ))}
      </div>
    </AdminLayout>
  );
}

export const getServerSideProps = withAdminAuth();
