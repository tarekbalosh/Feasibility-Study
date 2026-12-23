import { prisma } from "../config/prisma";

export interface ToolRecord {
  id: string;
  slug: string;
  name: string;
  description: string;
  isEnabled: boolean;
  accessLevel: string;
  comingSoon: boolean;
  updatedAt: Date;
  updatedBy: string | null;
}

const DEFAULT_TOOLS: Array<{
  slug: string;
  name: string;
  description: string;
  isEnabled: boolean;
  accessLevel: string;
  comingSoon: boolean;
}> = [
  {
    slug: "feasibility-study",
    name: "دراسة الجدوى الذكية",
    description:
      "أنشئ دراسة جدوى احترافية متكاملة لمشروعك بالذكاء الاصطناعي خلال دقائق.",
    isEnabled: true,
    accessLevel: "public",
    comingSoon: false,
  },
  {
    slug: "swot",
    name: "تحليل SWOT",
    description:
      "اكتشف نقاط قوة مشروعك وضعفه والفرص والتهديدات المحيطة به في تحليل رباعي واحد.",
    isEnabled: true,
    accessLevel: "public",
    comingSoon: false,
  },
  {
    slug: "pest",
    name: "تحليل PEST",
    description:
      "حلّل البيئة الخارجية لمشروعك عبر الأبعاد السياسية والاقتصادية والاجتماعية والتقنية والقانونية، يدوياً أو بمساعدة الذكاء الاصطناعي.",
    isEnabled: true,
    accessLevel: "public",
    comingSoon: false,
  },
  {
    slug: "porter",
    name: "تحليل قوى بورتر الخمس",
    description:
      "حلل البيئة التنافسية لقطاعك وقس مدى جاذبيته عبر قوى بورتر، يدوياً أو باستخدام الذكاء الاصطناعي.",
    isEnabled: true,
    accessLevel: "public",
    comingSoon: false,
  },
];

// كاش قصير الأمد (30 ثانية) مع إبطال فوري عند أي تغيير
const CACHE_TTL_MS = 30_000;
let cachedTools: ToolRecord[] | null = null;
let cacheTimestamp = 0;

export function invalidateToolsCache(): void {
  cachedTools = null;
  cacheTimestamp = 0;
}

async function ensureDefaultTools(): Promise<void> {
  const existing = await prisma.tool.findMany({ select: { slug: true } });
  const existingSlugs = new Set(existing.map((t) => t.slug));
  const missing = DEFAULT_TOOLS.filter((t) => !existingSlugs.has(t.slug));
  if (missing.length > 0) {
    await prisma.tool.createMany({
      data: missing,
      skipDuplicates: true,
    });
  }
}

export async function getAllToolsFromDb(forceFresh = false): Promise<ToolRecord[]> {
  const now = Date.now();
  if (!forceFresh && cachedTools && now - cacheTimestamp < CACHE_TTL_MS) {
    return cachedTools;
  }

  let tools = await prisma.tool.findMany();
  const existingSlugs = new Set(tools.map((t) => t.slug));
  if (DEFAULT_TOOLS.some((t) => !existingSlugs.has(t.slug))) {
    await ensureDefaultTools();
    tools = await prisma.tool.findMany();
  }

  // ترتيب مطابق للسجل الرسمي وإخفاء أي أدوات محذوفة ما زالت في قاعدة البيانات
  const orderMap = new Map(DEFAULT_TOOLS.map((t, idx) => [t.slug, idx]));
  tools = tools.filter((t) => orderMap.has(t.slug));
  tools.sort((a, b) => {
    const oa = orderMap.get(a.slug) ?? 999;
    const ob = orderMap.get(b.slug) ?? 999;
    return oa - ob;
  });

  cachedTools = tools;
  cacheTimestamp = now;
  return tools;
}

export async function getEnabledToolsFromDb(): Promise<ToolRecord[]> {
  const all = await getAllToolsFromDb();
  return all.filter((t) => t.isEnabled);
}

export async function getEnabledToolSlugs(): Promise<Set<string>> {
  const enabled = await getEnabledToolsFromDb();
  return new Set(enabled.map((t) => t.slug));
}

export async function isToolEnabled(slug: string): Promise<boolean> {
  const clean = slug.trim().toLowerCase();
  const all = await getAllToolsFromDb();
  const found = all.find((t) => t.slug.toLowerCase() === clean);
  if (!found) return false;
  return found.isEnabled;
}

export async function setToolEnabled(
  slug: string,
  isEnabled: boolean,
  updatedBy: string
): Promise<{ previous: ToolRecord; updated: ToolRecord } | null> {
  const clean = slug.trim().toLowerCase();
  await ensureDefaultTools();

  const existing = await prisma.tool.findUnique({ where: { slug: clean } });
  if (!existing) return null;

  const updated = await prisma.tool.update({
    where: { slug: clean },
    data: {
      isEnabled,
      updatedBy,
    },
  });

  invalidateToolsCache();
  return { previous: existing, updated };
}
