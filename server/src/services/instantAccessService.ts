import crypto from "crypto";
import { prisma } from "../config/prisma";
import { hasActiveWorkspace, linkPendingMemberships } from "./workspaceService";
import { validateEmail } from "../utils/emailValidator";

// ——————————————————————————————————————————————
// الدخول الفوري — بلا كلمة مرور وبلا رمز تحقق بالبريد
// ——————————————————————————————————————————————

export interface InstantAccessPayload {
  email: string;
  name?: string;
  companyName?: string;
  mode?: "login" | "signup";
}

/**
 * يفتح جلسة فوراً من البريد (واسم المستخدم/الشركة عند التسجيل)، دون إرسال أي رمز تحقق.
 *
 * - عند mode === "login": إذا لم يكن البريد مسجلاً ولا يملك دعوة معلقة، يعيد { notRegistered: true } دون إنشاء حساب تلقائي.
 * - عند mode === "signup": إذا كان البريد مسجلاً ومفعلاً بالفعل، يعيد { alreadyRegistered: true }.
 * - التوافق الخلفي (بدون mode): بريد جديد بلا اسم يعيد { needsName: true }، ومع الاسم ينشئ الحساب.
 */
export async function instantAccess(data: InstantAccessPayload) {
  const email = await validateEmail(data.email);
  const mode = data.mode;
  const providedName = data.name?.trim() || "";
  const providedCompany = data.companyName?.trim() || "";

  let user = await prisma.user.findUnique({ where: { email } });

  // في وضع إنشاء حساب جديد: إذا كان البريد مسجلاً مسبقاً، نُعلم الواجهة ولا نسجّل الدخول تلقائياً
  if (mode === "signup" && user && user.isVerified) {
    return {
      alreadyRegistered: true as const,
      needsName: false as const,
      notRegistered: false as const,
      email,
    };
  }

  if (!user) {
    // هل يملك هذا البريد دعوة معلّقة؟
    const pendingInvitesCount = await prisma.workspaceInvite.count({
      where: { email, accepted: false },
    });

    const isInvited = pendingInvitesCount > 0;

    // في وضع تسجيل الدخول: لا نُنشئ حساباً تلقائياً لبريد غير مسجّل (ما لم يكن مدعواً لدعوة معلّقة)
    if (mode === "login" && !isInvited) {
      return {
        notRegistered: true as const,
        alreadyRegistered: false as const,
        needsName: false as const,
        email,
      };
    }

    // بريد جديد بلا اسم بعد وليس مدعواً: نطلبه قبل إنشاء الحساب
    if (!isInvited && providedName.length < 2) {
      return {
        needsName: true as const,
        notRegistered: false as const,
        alreadyRegistered: false as const,
        email,
      };
    }

    user = await prisma.user.create({
      data: {
        name: providedName.length >= 2 ? providedName.slice(0, 100) : email.split("@")[0],
        email,
        // لا كلمة مرور في هذا المسار. القيمة عشوائية لا يعرفها أحد —
        // لأن العمود إلزامي، ولئلا تفتح سلسلة فارغة باباً للدخول.
        passwordHash: crypto.randomBytes(32).toString("hex"),
        // لا توثيق بريد منفصل بعد اليوم في هذا المسار
        isVerified: true,
      },
    });
  } else if (!user.isVerified) {
    // حساب قديم لم يوثَّق عبر مسار كلمة المرور: هذا المسار لا يشترط توثيقاً أصلاً
    user = await prisma.user.update({
      where: { id: user.id },
      data: {
        ...(providedName.length >= 2 ? { name: providedName.slice(0, 100) } : {}),
        isVerified: true,
        verificationToken: null,
        verificationTokenExpiry: null,
      },
    });
  }

  await linkPendingMemberships(user.id, user.email).catch(() => 0);
  let workspaceExists = await hasActiveWorkspace(user.id);

  // Auto-create workspace if it doesn't exist to bypass the Stepper page
  if (!workspaceExists) {
    const wsName =
      (providedCompany.length >= 2 ? providedCompany.slice(0, 100) : "") ||
      user.name?.trim() ||
      email.split("@")[0];
    const newWorkspace = await prisma.workspace.create({
      data: {
        name: wsName,
        ownerId: user.id,
      },
    });
    await prisma.workspaceMember.create({
      data: {
        workspaceId: newWorkspace.id,
        userId: user.id,
        email: user.email,
        role: "owner",
        status: "active",
        joinedAt: new Date(),
      },
    });
    workspaceExists = true;
  }

  return {
    needsName: false as const,
    notRegistered: false as const,
    alreadyRegistered: false as const,
    id: user.id,
    email: user.email,
    name: user.name,
    subscriptionTier: user.subscriptionTier,
    subscriptionStatus: user.subscriptionStatus,
    hasWorkspace: workspaceExists,
  };
}
