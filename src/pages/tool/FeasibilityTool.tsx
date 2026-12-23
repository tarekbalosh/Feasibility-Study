import React, { useEffect } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ArrowRight } from 'lucide-react';
import { getReturnLabel, sanitizeReturnTo } from '@/utils/planReturnContext';
import { FeasibilityProvider, useFeasibilityTool } from '@/hooks/useFeasibilityTool';
import { useAuth } from '@/context/AuthContext';
import { StepIndicator } from '@/components/tool/StepIndicator';
import { NavigationButtons } from '@/components/tool/NavigationButtons';

// Import Steps
import SectorSelection from './steps/SectorSelection';
import ProjectNameAndPurpose from './steps/ProjectNameAndPurpose';
import InitialInvestment from './steps/InitialInvestment';
import PartnersAndShares from './steps/PartnersAndShares';
import SetupAndEstablishment from './steps/SetupAndEstablishment';
import ExpectedSales from './steps/ExpectedSales';
import ItemsAndCosts from './steps/ItemsAndCosts';
import CommissionAndTax from './steps/CommissionAndTax';
import MonthlyExpenses from './steps/MonthlyExpenses';
import GenerationScreen from './steps/GenerationScreen';
import Analysis from './steps/Analysis';
import AuthGate from './steps/AuthGate';
import Report from './steps/Report';
import Export from './steps/Export';
import GuestAuthOverlay from './steps/GuestAuthOverlay';

import { WorkspaceGuard } from '@/components/workspace/WorkspaceGuard';

const WizardContent = () => {
  const { currentStep, totalSteps, nextStep, prevStep, isAnalyzing, form } = useFeasibilityTool();
  const { isAuthenticated } = useAuth();
  const [showAuthOverlay, setShowAuthOverlay] = React.useState(false);

  React.useEffect(() => {
    if (isAuthenticated) {
      setShowAuthOverlay(false);
    }
  }, [isAuthenticated]);
  
  const partners = form.watch('partnersData') || [];
  const totalPercentage = partners.reduce((sum, p) => sum + (Number(p.percentage) || 0), 0);

  let nextLabel = '';
  let disableNext = false;
  let hideButtons = false;

  if (currentStep === 1) {
    hideButtons = true;
  } else if (currentStep === 2) {
    nextLabel = 'ابدأ بناء الدراسة';
  } else if (currentStep === 3) {
    nextLabel = 'التالي: الشركاء';
  } else if (currentStep === 4) {
    nextLabel = 'التالي: التجهيزات';
    disableNext = totalPercentage !== 100;
  } else if (currentStep === 5) {
    nextLabel = 'التالي: المبيعات';
  } else if (currentStep === 6) {
    nextLabel = 'التالي: الأصناف وتكاليفها';
  } else if (currentStep === 7) {
    nextLabel = 'التالي: العمولة والضريبة';
  } else if (currentStep === 8) {
    nextLabel = 'الخطوة الأخيرة: مصاريفك الشهرية';
  } else if (currentStep === 9) {
    nextLabel = 'أنشئ دراستي';
  } else if (currentStep === 10) {
    hideButtons = true; // Generation Screen handles its own navigation
  } else if (currentStep === 11) {
    nextLabel = 'عرض التقرير الكامل';
  } else if (currentStep === 12) {
    hideButtons = true; // Auth Gate handles its own logic and navigation
  } else if (currentStep === 13) {
    nextLabel = 'التالي: خيارات التصدير';
  } else if (currentStep === 14) {
    hideButtons = true; // Export screen has its own buttons
  }

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        // Prevent default only if we are advancing the step
        const target = e.target as HTMLElement;
        const tagName = target.tagName.toLowerCase();
        
        // Don't trigger if user is typing in a textarea or activating a button
        if (tagName === 'textarea' || tagName === 'button') {
          return;
        }

        if (!hideButtons && !disableNext) {
          e.preventDefault();
          if (currentStep === 13 && !isAuthenticated) {
            setShowAuthOverlay(true);
          } else {
            nextStep();
          }
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [hideButtons, disableNext, nextStep]);

  const router = useRouter();
  const returnTo = sanitizeReturnTo(router.query.returnTo);
  const backHref = returnTo || '/dashboard/Overview';
  const backLabel = getReturnLabel(returnTo);

  return (
    <div className="py-2 sm:py-4 font-sans" dir="rtl">
      <Head>
        <title>أداة دراسة الجدوى الذكية | Enterplan</title>
        <meta name="description" content="أداة متعددة الخطوات لإنشاء دراسة جدوى مبدئية" />
      </Head>

      <div className="max-w-4xl mx-auto">
        <div className="text-center mb-10 print:hidden">
          <div className="flex justify-start mb-4">
            <Link
              href={backHref}
              className="inline-flex items-center gap-2 text-sm font-medium text-gray-500 hover:text-brand-blue transition-colors"
            >
              <ArrowRight className="w-4 h-4" />
              <span>{backLabel}</span>
            </Link>
          </div>
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold text-gray-900 mb-3">أداة دراسة الجدوى الذكية</h1>
          <p className="text-gray-500 text-base sm:text-lg">قم بإدخال بيانات مشروعك وسنقوم بتحليلها وتقديم تقرير مبدئي</p>
        </div>

        <div className="bg-white rounded-2xl sm:rounded-3xl shadow-xl border border-gray-100 p-4 sm:p-6 md:p-10 print:shadow-none print:border-none print:p-0">
          <div className="print:hidden">
            <StepIndicator />
          </div>
          
          <div className="min-h-[400px]">
            {currentStep === 1 && <SectorSelection />}
            {currentStep === 2 && <ProjectNameAndPurpose />}
            {currentStep === 3 && <InitialInvestment />}
            {currentStep === 4 && <PartnersAndShares />}
            {currentStep === 5 && <SetupAndEstablishment />}
            {currentStep === 6 && <ExpectedSales />}
            {currentStep === 7 && <ItemsAndCosts />}
            {currentStep === 8 && <CommissionAndTax />}
            {currentStep === 9 && <MonthlyExpenses />}
            {currentStep === 10 && <GenerationScreen />}
            {currentStep === 11 && <Analysis />}
            {currentStep === 12 && <AuthGate />}
            {currentStep === 13 && <Report />}
            {currentStep === 14 && <Export />}
          </div>

          <div className="print:hidden">
            <NavigationButtons
              currentStep={currentStep}
              totalSteps={totalSteps}
              onNext={() => {
                if (currentStep === 13 && !isAuthenticated) {
                  setShowAuthOverlay(true);
                } else {
                  nextStep();
                }
              }}
              onPrev={prevStep}
              isAnalyzing={isAnalyzing}
              nextLabel={nextLabel}
              disableNext={disableNext}
              hideButtons={hideButtons}
            />
          </div>
        </div>
      </div>
      {showAuthOverlay && (
        <GuestAuthOverlay onClose={() => setShowAuthOverlay(false)} />
      )}
    </div>
  );
};

export const getServerSideProps = async () => ({ props: {} });

/**
 * المسار القديم /tool/FeasibilityTool ما زال قابلاً للفتح مباشرةً،
 * فيُلَفّ بحارس مساحة العمل هو أيضاً — وإلا لَفُتحت الأداة من هذا
 * الباب دون المرور بـ /tools/feasibility-study/start.
 * الحارس المتداخل (عند التحميل عبر مشغّل الأدوات) بلا أثر: كلا
 * النسختين تقرأ الحالة نفسها من WorkspaceContext.
 */
export default function FeasibilityToolPage() {
  return (
    <WorkspaceGuard>
      <FeasibilityProvider>
        <WizardContent />
      </FeasibilityProvider>
    </WorkspaceGuard>
  );
}
