import React, { useState } from 'react';
import Head from 'next/head';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Star,
  MessageSquareHeart,
  Sparkles,
  Lightbulb,
  Bug,
  MessageCircle,
  Trash2,
  Search,
  Building2,
  User as UserIcon,
  Clock,
  Inbox,
  type LucideIcon,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { withAdminAuth } from '@/lib/adminAuth';
import { AdminLayout } from '@/layouts/AdminLayout';
import { useAdminMe } from '@/hooks/useAdminMe';
import {
  getFeedbacks,
  updateFeedbackStatus,
  deleteFeedback,
} from '@/services/admin.service';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { formatDateTime, formatNumber } from '@/utils/formatters';

type FeedbackStatus = 'new' | 'reviewed' | 'planned' | 'resolved';

const CATEGORY_META: Record<
  string,
  { label: string; className: string; icon: LucideIcon }
> = {
  general: {
    label: 'تقييم عام',
    className: 'bg-slate-100 text-slate-700 border-slate-200',
    icon: MessageCircle,
  },
  improvement: {
    label: 'اقتراح تحسين',
    className: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    icon: Sparkles,
  },
  feature: {
    label: 'طلب ميزة جديدة',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: Lightbulb,
  },
  bug: {
    label: 'مشكلة تقنية',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
    icon: Bug,
  },
};

const STATUS_META: Record<FeedbackStatus, { label: string; className: string }> = {
  new: { label: 'جديد', className: 'bg-amber-50 text-amber-700 border-amber-200' },
  reviewed: { label: 'تمت المراجعة', className: 'bg-sky-50 text-sky-700 border-sky-200' },
  planned: { label: 'مخطط للتنفيذ', className: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  resolved: { label: 'تم التنفيذ', className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
};

export default function AdminFeedbackPage() {
  const queryClient = useQueryClient();
  const { hasPermission } = useAdminMe();
  const canManageFeedback = hasPermission('feedback.manage');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [ratingFilter, setRatingFilter] = useState<number | ''>('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['admin-feedbacks', page, search, ratingFilter, categoryFilter, statusFilter],
    queryFn: () =>
      getFeedbacks({
        page,
        limit: 15,
        search: search.trim() || undefined,
        rating: ratingFilter || undefined,
        category: categoryFilter || undefined,
        status: statusFilter || undefined,
      }),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: FeedbackStatus }) =>
      updateFeedbackStatus(id, status),
    onSuccess: () => {
      toast.success('تم تحديث حالة التقييم.');
      queryClient.invalidateQueries({ queryKey: ['admin-feedbacks'] });
    },
    onError: () => {
      toast.error('تعذّر تحديث حالة التقييم.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteFeedback(id),
    onSuccess: () => {
      toast.success('تم حذف التقييم.');
      queryClient.invalidateQueries({ queryKey: ['admin-feedbacks'] });
    },
    onError: () => {
      toast.error('تعذّر حذف التقييم.');
    },
  });

  const summary = data?.summary || { totalAll: 0, averageRating: 0, newCount: 0 };
  const feedbacks: any[] = data?.data || [];

  const handleDelete = (id: string) => {
    if (window.confirm('هل أنت متأكد من حذف هذا التقييم نهائياً؟')) {
      deleteMutation.mutate(id);
    }
  };

  return (
    <AdminLayout>
      <Head>
        <title>ملاحظات العملاء - لوحة الإدارة | Enterplan</title>
      </Head>

      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2.5">
              <MessageSquareHeart className="text-indigo-600" size={26} />
              <span>ملاحظات العملاء</span>
            </h1>
            <p className="text-gray-500 mt-1 text-sm">
              آراء المستخدمين وتقييماتهم ومقترحات التحسين والميزات المطلوبة من داخل المنصة
            </p>
          </div>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Card className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-500">إجمالي التقييمات</p>
              <p className="text-2xl font-bold text-gray-900 mt-1 tabular-nums">
                {formatNumber(summary.totalAll)}
              </p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <MessageSquareHeart size={22} />
            </div>
          </Card>

          <Card className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-500">متوسط التقييم</p>
              <div className="flex items-center gap-2 mt-1">
                <p className="text-2xl font-bold text-gray-900 tabular-nums">
                  {summary.averageRating ? `${summary.averageRating} / 5` : '—'}
                </p>
                {summary.averageRating > 0 && (
                  <Star size={18} className="fill-amber-400 text-amber-400" />
                )}
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-500 flex items-center justify-center">
              <Star size={22} />
            </div>
          </Card>

          <Card className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-500">تقييمات جديدة بانتظار المراجعة</p>
              <p className="text-2xl font-bold text-amber-600 mt-1 tabular-nums">
                {formatNumber(summary.newCount)}
              </p>
            </div>
            <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Inbox size={22} />
            </div>
          </Card>
        </div>

        {/* Filters */}
        <Card className="p-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <Search
                size={15}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="بحث بالعميل أو النص أو المقترح..."
                className="w-full h-10 pr-9 pl-3 text-sm rounded-xl border border-gray-200 bg-gray-50 focus:bg-white focus:outline-none focus:border-indigo-500"
              />
            </div>

            <select
              value={ratingFilter}
              onChange={(e) => {
                setRatingFilter(e.target.value ? Number(e.target.value) : '');
                setPage(1);
              }}
              className="h-10 px-3 text-sm rounded-xl border border-gray-200 bg-white focus:outline-none focus:border-indigo-500"
            >
              <option value="">كل التقييمات</option>
              <option value="5">5 نجوم (ممتاز)</option>
              <option value="4">4 نجوم (جيد جداً)</option>
              <option value="3">3 نجوم (جيد)</option>
              <option value="2">نجمتان (مقبول)</option>
              <option value="1">نجمة واحدة (سيء)</option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 px-3 text-sm rounded-xl border border-gray-200 bg-white focus:outline-none focus:border-indigo-500"
            >
              <option value="">كل التصنيفات</option>
              <option value="general">تقييم عام</option>
              <option value="improvement">اقتراح تحسين</option>
              <option value="feature">طلب ميزة جديدة</option>
              <option value="bug">مشكلة تقنية</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 px-3 text-sm rounded-xl border border-gray-200 bg-white focus:outline-none focus:border-indigo-500"
            >
              <option value="">كل الحالات</option>
              <option value="new">جديد</option>
              <option value="reviewed">تمت المراجعة</option>
              <option value="planned">مخطط للتنفيذ</option>
              <option value="resolved">تم التنفيذ</option>
            </select>
          </div>
        </Card>

        {/* Feedback Cards List */}
        <div className="space-y-3">
          {isLoading ? (
            <Card className="p-10 text-center text-gray-500 text-sm">
              جارٍ تحميل تقييمات العملاء...
            </Card>
          ) : feedbacks.length === 0 ? (
            <Card className="p-12 text-center">
              <MessageSquareHeart size={36} className="mx-auto text-gray-300 mb-3" />
              <p className="text-sm font-semibold text-gray-700">لا توجد تقييمات مطابقة حالياً</p>
              <p className="text-xs text-gray-400 mt-1">
                ستظهر هنا جميع تقييمات ومقترحات العملاء فور إرسالها من لوحة مساحة العمل
              </p>
            </Card>
          ) : (
            feedbacks.map((item) => {
              const cat = CATEGORY_META[item.category] || CATEGORY_META.general;
              const CatIcon = cat.icon;
              const statusKey = (item.status as FeedbackStatus) || 'new';
              const statusStyle = STATUS_META[statusKey] || STATUS_META.new;

              return (
                <Card key={item.id} className="p-5 space-y-4">
                  {/* Top Row: Stars, Category, User Info, Status Selector & Delete */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {/* Stars (اختياري لملاحظات الزوار السريعة) */}
                        {item.rating ? (
                          <div className="inline-flex items-center gap-0.5 bg-amber-50 border border-amber-200/80 px-2.5 py-1 rounded-lg">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                size={14}
                                className={
                                  s <= item.rating
                                    ? 'fill-amber-400 text-amber-400'
                                    : 'text-amber-200'
                                }
                              />
                            ))}
                            <span className="text-xs font-bold text-amber-800 mr-1.5 tabular-nums">
                              {item.rating}/5
                            </span>
                          </div>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold border bg-slate-50 text-slate-600 border-slate-200">
                            ملاحظة زائر
                          </span>
                        )}

                        {/* Category Badge */}
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border ${cat.className}`}
                        >
                          <CatIcon size={13} />
                          <span>{cat.label}</span>
                        </span>

                        {/* Status Badge */}
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold border ${statusStyle.className}`}
                        >
                          {statusStyle.label}
                        </span>
                      </div>

                      {/* Metadata: User, Workspace, Date, Page */}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
                        <span className="inline-flex items-center gap-1 font-medium text-gray-700" data-clarity-mask="true">
                          <UserIcon size={13} className="text-gray-400" />
                          {item.user
                            ? `${item.user.name || 'مستخدم'} (${item.user.email || '—'})`
                            : 'زائر غير مسجّل'}
                        </span>
                        {item.workspace?.name && (
                          <span className="inline-flex items-center gap-1">
                            <Building2 size={13} className="text-gray-400" />
                            {item.workspace.name}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <Clock size={13} className="text-gray-400" />
                          {formatDateTime(item.createdAt)}
                        </span>
                        {item.pagePath && (
                          <span
                            dir="ltr"
                            className="text-[11px] font-mono bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded"
                          >
                            {item.pagePath}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Actions */}
                    {canManageFeedback && (
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={statusKey}
                        disabled={statusMutation.isPending}
                        onChange={(e) =>
                          statusMutation.mutate({
                            id: item.id,
                            status: e.target.value as FeedbackStatus,
                          })
                        }
                        aria-label="تغيير حالة التقييم"
                        className="h-9 px-2.5 text-xs font-semibold rounded-lg border border-gray-200 bg-white text-gray-700 focus:outline-none focus:border-indigo-500"
                      >
                        <option value="new">جديد</option>
                        <option value="reviewed">تمت المراجعة</option>
                        <option value="planned">مخطط للتنفيذ</option>
                        <option value="resolved">تم التنفيذ</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => handleDelete(item.id)}
                        disabled={deleteMutation.isPending}
                        title="حذف التقييم"
                        aria-label="حذف التقييم"
                        className="h-9 w-9 rounded-lg border border-gray-200 text-gray-400 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 flex items-center justify-center transition-colors"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                    )}
                  </div>

                  {/* Content: Comment & Suggestions */}
                  {(item.comment || item.suggestions) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 border-t border-gray-100">
                      <div className="rounded-xl bg-gray-50 border border-gray-100 p-3.5">
                        <p className="text-[11px] font-bold text-gray-500 mb-1">رأيه عن المنصة</p>
                        <p className="text-sm text-gray-800 whitespace-pre-wrap leading-relaxed">
                          {item.comment || <span className="text-gray-400">لم يُضف تعليقاً عاماً</span>}
                        </p>
                      </div>
                      <div className="rounded-xl bg-indigo-50/40 border border-indigo-100 p-3.5">
                        <p className="text-[11px] font-bold text-indigo-700 mb-1">
                          مقترحات التحسين والإضافات
                        </p>
                        <p className="text-sm text-gray-800 whitespace-pre-wrap leading-relaxed">
                          {item.suggestions || (
                            <span className="text-gray-400">لم يُضف مقترحات محددة</span>
                          )}
                        </p>
                      </div>
                    </div>
                  )}
                </Card>
              );
            })
          )}
        </div>

        {/* Pagination */}
        {data?.pagination && data.pagination.total > 0 && (
          <Card className="p-4 flex justify-between items-center">
            <span className="text-sm text-gray-500">
              إجمالي {formatNumber(data.pagination.total)} تقييم
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="text-xs px-3 py-1.5"
                disabled={page === 1}
                onClick={() => setPage((p) => p - 1)}
              >
                السابق
              </Button>
              <Button
                variant="outline"
                className="text-xs px-3 py-1.5"
                disabled={page >= data.pagination.pages}
                onClick={() => setPage((p) => p + 1)}
              >
                التالي
              </Button>
            </div>
          </Card>
        )}
      </div>
    </AdminLayout>
  );
}

export const getServerSideProps = withAdminAuth();
