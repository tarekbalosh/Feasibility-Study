import React, { useState } from 'react';
import { toast } from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import { LoginModal } from '@/components/auth/LoginModal';

/** Props for the SaveReportButton */
interface SaveReportButtonProps {
  reportContent: any; // JSON structure of the report
  pdfPath?: string; // optional existing PDF path (if already generated)
}

export const SaveReportButton: React.FC<SaveReportButtonProps> = ({ reportContent, pdfPath }) => {
  const { user } = useAuth(); // { user?: { id: string } }
  const [showModal, setShowModal] = useState(false);

  const handleSave = async () => {
    if (!user) {
      // Store data in sessionStorage for later retrieval
      sessionStorage.setItem('pendingReport', JSON.stringify({ reportContent, pdfPath }));
      setShowModal(true);
      return;
    }

    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          userId: user.id,
          projectId: reportContent.projectId,
          content: reportContent,
          pdfPath,
        }),
      });
      if (!res.ok) throw new Error('Failed to save report');
      toast.success('تم حفظ التقرير بنجاح');
    } catch (err) {
      console.error(err);
      toast.error('خطأ في حفظ التقرير');
    }
  };

  return (
    <>
      <button
        onClick={handleSave}
        className="px-4 py-2 bg-green-600 text-white rounded"
      >
        حفظ التقرير
      </button>
      <LoginModal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        redirectTo="/tool"
      />
    </>
  );
};
