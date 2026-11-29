# قاعدة البيانات

كل البيانات الخاصة خلف Cloud Functions المتحقق من الهوية وجلسة التطبيق والدور. المتصفح لا يكتب users أو الأرصدة أو الأدوار أو الأكواد أو إعدادات الألعاب. القراءة المباشرة الوحيدة المسموحة هي إشارة جلسة الحساب نفسه؛ بقية المسارات مغلقة افتراضيًا.

| المسار | الغرض |
|---|---|
| users/{uid} | بيانات العرض والبحث وإيقاف المنصة ونسخة التعديل |
| accountSessions/{uid} | هاش سر الجلسة وإصدارها ونهايتها وإبطالها |
| sessionSignals/{uid} | إشعار صاحب الحساب بتغيير جلسته |
| adminRoles/{uid} | الدور والصلاحيات ونطاق الألعاب وإصدارها |
| games/{id}, gameSettings/{id} | العرض والتشغيل والإعدادات المستقلة لكل لعبة |
| siteContent/main | محتوى الموقع العام وإصداره الإداري |
| codeBatches/{id} | شروط الدفعة واسمها وسجل تجهيز التصدير |
| activationCodes/{hash} | شروط وحالة التفعيل والتسليم دون القيمة الكاملة |
| codeSecrets/{hash} | قيمة الكود لإعادة التصدير المصرح به، خاصة بالخادم |
| activationPreviews/{uidHash-codeHash} | تأكيد معاينة قصير العمر |
| codeRedemptions/{hash} | التفعيل الواحد وحسابه وألعابه ووقته |
| subscriptions/{uid}/games/{id} | منح مستقلة وتواريخها ورصيدها وإصدارها |
| subscriptionEvents | منح المحاولات واستهلاكها وتعديلاتها |
| accountActivity/{uid}/entries | سجل الحساب المفلتر المسموح عرضه لصاحبه |
| gameSessions/{id}/participants | المباراة وعضويتها وفرقها |
| gameSessionMemberships/{uid}/sessions | مؤشر خاص لسجل مباريات الحساب |
| activeSessionLocks | قفل واحد لصاحب الاشتراك لكل لعبة |
| gameSessionSecrets | دعوات الغرف الخاصة |
| auditLogs | أثر العمليات الإدارية والأمنية |
| rateLimits | حدود طلبات محمية لكل مستخدم ونوع عملية |

مجموعات Operations الخاصة بكل خدمة تحفظ معرف العملية والبصمة والنتيجة دون كلمات مرور أو أسرار جلسات أو أكواد كاملة. تعيد الخدمات التحقق من الصلاحية الحالية قبل إعادة نتيجة قديمة. المنح والخصم والتفعيل متعدد الألعاب والقفل معاملات ذرية. لا توجد ألعاب مسجلة حاليًا؛ الوحدات الجديدة تُضاف برمجيًا ولا تفتح قواعد عامة للكتابة.

الحدود: 200 منحة نشطة لكل حساب ولعبة، و10 ألعاب لكل كود، و200 كود لكل دفعة، و100 مشارك لكل غرفة. الاشتراكات والسجلات والحسابات وصفحات الأكواد عشرون عنصرًا، والدفعات عشر. المعاملات تقرأ المستندات قبل الكتابة. تبقى أحداث التاريخ محفوظة حتى بعد إلغاء الرصيد أو إزالة لعبة من السجل.

فهارس users المركبة تغطي disabled/providers مع createdAt أو searchName أو searchEmail؛ وفهرس codeRedemptions يغطي uid مع createdAt التنازلي. بقية الاستعلامات تعتمد الفهارس الافتراضية ومعرف المستند. تُنشر firestore.indexes.json ويجب انتظار جاهزيتها والتحقق من الاستعلامات على Staging؛ المحاكي لا يثبت أن الفهرس السحابي بُني.

```mermaid
erDiagram
 users ||--o{ subscriptions : owns
 games ||--o{ subscriptions : access
 codeBatches ||--o{ activationCodes : contains
 activationCodes ||--|| codeSecrets : exports
 activationCodes ||--o| codeRedemptions : redeems_once
 users ||--o{ codeRedemptions : activates
 subscriptions ||--o{ subscriptionEvents : history
 users ||--o{ gameSessions : owns
 gameSessions ||--o{ gameResults : produces
 games ||--o{ gameSessions : runs
```

## الاحتفاظ ببيانات اللعب
بيانات gameData وgameResults اختيارية حسب برمجة كل لعبة. تسجل المباراة gameDataRetention كنسخة ثابتة من تعريف اللعبة عند إنشائها. الحذف المصرح به ينظف مسارات اللعبة فقط. الحقل gameDataDeleteAfter يستعمل في الوثائق المؤقتة مع إعدادَي TTL المرفقين؛ لا يحذف السجل المحاسبي أو الحساب. راجع game-data-retention.md، ولا تعتبر TTL مفعلًا سحابيًا قبل النشر والتحقق.

