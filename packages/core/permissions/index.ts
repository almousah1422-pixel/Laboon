import {authController} from '../auth';
import type {AccessProfile,AdminRoleInput,Permission} from '../../shared-types/permissions';
export const permissionLabels:Record<Permission,string>={
  'accounts.view':'عرض الحسابات','accounts.edit':'تعديل الحسابات','subscriptions.manage':'إدارة الاشتراكات','site.manage':'إدارة واجهة الموقع',
  'games.view':'عرض الألعاب','games.manage':'إدارة ألعاب محددة','codes.create':'إنشاء الأكواد','codes.export':'تصدير الأكواد','codes.disable':'إيقاف الأكواد','reports.view':'عرض التقارير',
};
export const getMyAccess=()=>authController.request<AccessProfile>('getMyAccess');
export const setAdminRole=(input:AdminRoleInput)=>authController.request<{revision:number;targetUid:string;active:boolean}>('setAdminRole',{...input});
// UI convenience only; server authorization is always checked independently.
export function canAccess(access:AccessProfile,permission:Permission,gameId?:string){
  if(permission==='games.manage'&&!gameId)return false;
  return access.role==='super-admin'||(access.role==='admin'&&access.permissions.includes(permission)&&(permission!=='games.manage'||access.gameIds.includes(gameId!)));
}
