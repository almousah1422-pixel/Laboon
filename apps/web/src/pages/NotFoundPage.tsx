import { EmptyState, LinkButton } from '../../../../packages/design-system';
export function NotFoundPage() { return <section className="page"><EmptyState title="هذه الصفحة غير موجودة" action={<LinkButton to="/">العودة للرئيسية</LinkButton>}>قد يكون الرابط غير صحيح أو تغير عنوان الصفحة.</EmptyState></section>; }
