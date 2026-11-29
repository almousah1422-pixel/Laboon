export type Permission = 'accounts.view' | 'accounts.edit' | 'subscriptions.manage' | 'site.manage' | 'games.view' | 'games.manage' | 'codes.create' | 'codes.export' | 'codes.disable' | 'reports.view';
export interface AccessProfile { role:'player'|'admin'|'super-admin'; permissions:Permission[]; gameIds:string[]; revision:number; }
export interface AdminRoleInput { targetUid:string; permissions:Permission[]; gameIds:string[]; active:boolean; expectedRevision:number; operationId:string; }
