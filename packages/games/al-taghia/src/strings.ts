import {diagnostic,safeError} from '../../../core/diagnostics';
import type { Phase, Policy, Power, Role, Win } from "../functions/src/protocol.ts";
export const policyAr: Record<Policy, string> = { liberal: "جمهوري", fascist: "انقلابي" };
export const roleAr: Record<Role, string> = { liberal: "الجمهوري", fascist: "الانقلابي", hitler: "الطاغية" };
export const phaseAr: Record<Phase, string> = {
  lobby: "غرفة الانتظار", roles: "توزيع الشخصيات", nomination: "ترشيح المستشار", vote: "التصويت",
  results: "نتائج التصويت", president: "بانتظار قرار الرئيس", chancellor: "بانتظار قرار المستشار",
  veto: "طلب المستشار حق النقض", power: "صلاحية رئاسية", inspect: "بانتظار انتهاء الاطلاع",
  discussion: "وقت النقاش", finished: "نهاية المباراة", cancelled: "أُلغيت المباراة", closed: "أُغلقت الغرفة"
};
export const powerAr: Record<Power, string> = {
  peek: "الاطلاع على القوانين", investigate: "التحقيق في الانتماء", special: "انتخابات خاصة", execute: "الإعدام"
};
export const powerMark: Record<Power, string> = { peek: "◉", investigate: "⌕", special: "↪", execute: "✕" };
export const winAr: Record<Win, string> = {
  liberalPolicies: "اعتُمدت خمسة قوانين جمهورية", fascistPolicies: "اعتُمدت ستة قوانين انقلابية",
  hitlerElected: "انتُخب الطاغية مستشارًا بعد اعتماد ثلاثة قوانين انقلابية على الأقل", hitlerExecuted: "أعدم الرئيس الطاغية"
};
const errors: Record<string, string> = {
  config: "يلزم إعداد Firebase أولًا. راجع دليل التشغيل.",
  forbidden: "لا تملك صلاحية تنفيذ هذا الإجراء.",
  guestOnly: "جلسة الدعوة مخصصة للضيف. افتح الموقع مباشرة إذا أردت إنشاء غرفة.",
  "permission-denied": "لا تملك صلاحية الوصول إلى هذه الغرفة أو تنفيذ هذا الإجراء.",
  unavailable: "تعذر الاتصال بالخادم. تحقق من اتصال الإنترنت وحاول مجددًا.",
  "deadline-exceeded": "استغرق الاتصال بالخادم وقتًا أطول من المتوقع. حاول مجددًا.",
  roomTimeout: "استغرق تحميل تحديثات الغرفة وقتًا أطول من المتوقع. حاول مجددًا.",
  sessionInvalid: "تعذر التحقق من جلستك. حاول استعادة الدخول.",
  "auth/operation-not-allowed": "خدمة الدخول المجهول غير متاحة. تواصل مع المنظّم.",
  "auth/unauthorized-domain": "عنوان هذه الصفحة غير مسموح به لتسجيل الدخول.",
  "resource-exhausted": "تعذر إتمام الطلب بسبب كثرة المحاولات. حاول بعد قليل.",
  "invalid-argument": "البيانات المدخلة غير صالحة. تحقق منها وحاول مجددًا.",
  "failed-precondition": "الخدمة غير جاهزة لإتمام الطلب. حاول مجددًا.",
  "storage-unavailable": "تعذر الوصول إلى تخزين الجلسة. اسمح للموقع بحفظ بياناته ثم أعد المحاولة.",
  device: "هذه الجلسة مرتبطة بالجهاز الأصلي.",
  auth: "تعذر التحقق من جلستك. حاول استعادة الدخول.",
  invalid: "تحقق من البيانات المدخلة.",
  stale: "تغيّرت حالة المباراة. أعد المحاولة بعد التحديث.",
  busy: "الجلسة نشطة في نافذة أخرى. أغلقها وحاول مجددًا بعد انتهاء مهلة الاتصال.",
  notFound: "الغرفة غير موجودة. تأكد من صحة رابط الدعوة.",
  closed: "انتهت هذه الغرفة ولم يعد الانضمام إليها متاحًا.",
  started: "بدأت المباراة بالفعل، ولا يمكن انضمام لاعبين جدد.", full: "اكتمل عدد اللاعبين.", duplicateName: "هذا الاسم مستخدم في الغرفة.",
  name: "أدخل اسمك.", count: "يلزم وجود 5 إلى 10 لاعبين.",
  previewExpired: "انتهت صلاحية رابط المعاينة. اطلب رابطًا جديدًا من المضيف.",
  hostPhonePending: "اربط جوال المضيف قبل توزيع الشخصيات.",
  notReady: "بعض اللاعبين لم يؤكدوا الاطلاع على شخصياتهم.", phase: "الإجراء غير متاح في هذه المرحلة.",
  paused: "المباراة متوقفة مؤقتًا.", already: "سُجّل الإجراء بالفعل.", target: "الخيار غير مؤهل.",
};
export class AppError extends Error {
  constructor(readonly code: string) { super(code); }
}

const authReasons: Record<string, string> = {
  "auth/network-request-failed": "unavailable",
  "auth/invalid-user-token": "sessionInvalid", "auth/user-token-expired": "sessionInvalid",
  "auth/user-disabled": "sessionInvalid", "auth/user-not-found": "sessionInvalid",
  unauthenticated: "sessionInvalid", "not-found": "notFound", aborted: "stale"
};
const known = (value: string) => Object.hasOwn(errors, value);

export function errorReason(error: unknown) {
  if (!error || typeof error !== "object") return "unknown";
  const code = "code" in error && typeof error.code === "string" ? error.code : "";
  const reason = "details" in error && error.details && typeof error.details === "object" &&
    "reason" in error.details ? error.details.reason : undefined;
  if (typeof reason === "string" && known(reason)) return reason;
  const status = code.replace(/^(functions|firestore)\//, "");
  // Older callables sent a short reason in the message but never for transport errors.
  if (["failed-precondition", "permission-denied", "resource-exhausted", "aborted", "invalid-argument"].includes(status) &&
      "message" in error && typeof error.message === "string" && known(error.message)) return error.message;
  const normalized = authReasons[status] ?? status;
  return known(normalized) ? normalized : "unknown";
}

export function message(error: unknown, operation = "request") {
  const reason = errorReason(error);
  diagnostic('api-error',{operation,...safeError(error),reason});
  if (import.meta.env.DEV) {
    const code = error && typeof error === "object" && "code" in error && typeof error.code === "string" &&
      /^[a-z-]+(?:\/[a-z-]+)?$/.test(error.code) ? error.code : undefined;
    console.warn("[لعبة الطاغية]", { operation, reason, code });
  }
  return errors[reason] ?? "حدث خطأ غير متوقع. حاول مجددًا.";
}
