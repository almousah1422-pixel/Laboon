import { useState, type FormEvent } from 'react';
import { Alert, Badge, Button, Card, Dialog, EmptyState, LoadingState, TextField } from '../../../../packages/design-system';
type PreviewState = 'empty' | 'loading' | 'error' | 'success';
export default function DesignSystemPage() {
  const [state, setState] = useState<PreviewState>('empty');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  function submit(event: FormEvent) {
    event.preventDefault(); setMessage('');
    if (name.trim().length < 2) { setError('أدخل حرفين على الأقل.'); return; }
    setError(''); setMessage('نجح التحقق من الحقل محليًا. لم تُرسل بيانات إلى الخادم.');
  }
  return <section className="page"><div className="page-heading"><p className="eyebrow">دليل التصميم الداخلي</p><h1>هوية واحدة، وتجارب متّسقة.</h1><p>معاينة فعلية للمكونات المشتركة. تظهر هذه الصفحة في البيئة التجريبية فقط؛ أمثلتها ليست عمليات حساب أو شراء.</p></div><Alert title="الهوية قابلة للتحديث">الألوان معتمدة من طلب المشروع. الاسم النصي والخط النظامي عناصر مؤقتة حتى استلام ملف الهوية، وليسا شعارًا أو خطًا رسميًا نهائيًا.</Alert><div className="design-grid">
    <Card className="design-full"><h2>الألوان الأساسية</h2><div className="swatches"><div className="swatch swatch--petrol">بترولي<code>#123B3A</code></div><div className="swatch swatch--ivory">عاجي<code>#F3EDE1</code></div><div className="swatch swatch--coral">مرجاني<code>#F27A5E</code></div><div className="swatch swatch--lime">ليموني<code>#D9F36A</code></div></div></Card>
    <Card><h2>الأزرار والنافذة</h2><div className="stack"><Button onClick={() => setDialogOpen(true)}>فتح نافذة المراجعة</Button><Button variant="secondary" onClick={() => setState('success')}>عرض حالة النجاح</Button><Button busy>جارٍ التنفيذ…</Button><Button disabled variant="secondary">غير متاح</Button></div></Card>
    <Card><h2>النماذج والتحقق</h2><form onSubmit={submit} noValidate><TextField label="الاسم في المعاينة" value={name} required maxLength={80} autoComplete="off" hint="حقل لاختبار التصميم فقط؛ لا ينشئ حسابًا." error={error} onChange={e => {setName(e.target.value);setError('');setMessage('');}}/><Button type="submit" variant="secondary">اختبار التحقق</Button></form>{message && <Alert tone="success">{message}</Alert>}</Card>
    <Card className="design-full"><h2>حالات الواجهة</h2><div className="state-controls" role="group" aria-label="اختر حالة المعاينة">{([['empty','الفراغ'],['loading','التحميل'],['error','الخطأ'],['success','النجاح']] as const).map(([value,label]) => <Button key={value} variant="secondary" aria-pressed={state === value} onClick={() => setState(value)}>{label}</Button>)}</div><div aria-label="معاينة الحالة">{state === 'empty' && <EmptyState title="لا توجد عناصر للعرض">مثال لحالة فراغ، دون بيانات مستخدمين.</EmptyState>}{state === 'loading' && <LoadingState label="معاينة مؤشر التحميل…"/>}{state === 'error' && <Alert tone="error" title="مثال لرسالة خطأ">تعذّر إكمال الطلب. هذه معاينة مرئية وليست نتيجة طلب حقيقي.</Alert>}{state === 'success' && <Alert tone="success" title="مثال لرسالة نجاح">المكون جاهز لعرض نتيجة عملية ناجحة عند تنفيذ خدمات المنصة.</Alert>}</div></Card>
    <Card><h2>التنبيهات</h2><div className="stack"><Alert title="معلومة توضيحية">يظهر النص بجوار اللون حتى لا يعتمد فهم الرسالة على اللون وحده.</Alert><Alert tone="error">رسالة الخطأ مرتبطة بدور تنبيه مناسب لقارئات الشاشة.</Alert></div></Card>
    <Card><h2>الشارات</h2><div className="actions"><Badge>عام</Badge><Badge tone="info">معلومة</Badge><Badge tone="success">ناجح</Badge><Badge tone="error">خطأ</Badge></div><p>شارات تسمية لحالات واضحة، وليست بيانات اشتراكات حقيقية.</p></Card>
  </div><Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} title="نافذة مراجعة المكوّن"><p>يمكن التنقل داخلها بلوحة المفاتيح وإغلاقها بزر Escape. يعود التركيز إلى زر الفتح عند الإغلاق.</p><Button onClick={() => setDialogOpen(false)}>إغلاق والعودة</Button></Dialog></section>;
}
