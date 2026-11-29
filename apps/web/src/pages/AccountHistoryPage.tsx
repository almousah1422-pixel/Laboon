import {LinkButton} from '../../../../packages/design-system';
import {PlayerGate} from '../components/PlayerGate';
import {AccountRecords} from '../components/AccountRecords';
export function AccountHistoryPage(){return <PlayerGate><section className="page"><div className="page-heading"><p className="eyebrow">حسابي</p><h1>اشتراكاتي وسجل حسابي</h1><p>تفعيلات الأكواد وتغييرات الاشتراكات وعمليات الحساب. لا تعرض السجلات كلمات المرور أو أسرار الدخول.</p><div className="actions"><LinkButton to="/account" variant="secondary">حسابي</LinkButton><LinkButton to="/activate">تفعيل كود</LinkButton></div></div><AccountRecords initialKind="activity"/></section></PlayerGate>;}
