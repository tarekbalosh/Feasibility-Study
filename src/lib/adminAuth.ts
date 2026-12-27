import { GetServerSideProps, GetServerSidePropsContext, GetServerSidePropsResult } from 'next';
import { ADMIN_COOKIE, verifyAdminSession } from './adminSession';

/**
 * حارس (Guard) للتحقق من مصادقة مسؤول المنصة في الخادم.
 * يتحقق من توقيع كعكة الجلسة؛ أما الصلاحيات التفصيلية فيفرضها الخادم الخلفي
 * على كل طلب، وتُخفي واجهة AdminLayout الأقسام غير المصرّح بها.
 */
export function withAdminAuth<P extends { [key: string]: any }>(
  gssp?: GetServerSideProps<P>
): GetServerSideProps<P> {
  return async (context: GetServerSidePropsContext): Promise<GetServerSidePropsResult<P>> => {
    const session = verifyAdminSession(context.req.cookies?.[ADMIN_COOKIE]);

    if (!session) {
      return {
        redirect: {
          destination: '/admin',
          permanent: false,
        },
      };
    }

    if (gssp) {
      return await gssp(context);
    }

    return {
      props: {} as P,
    };
  };
}
