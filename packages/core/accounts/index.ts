import {authController} from '../auth';
import type {AccountSearch,AdminAccount,AdminAccountPage,AdminAccountUpdate,SubscriptionAdjustment,ManagedSubscription,AccountRecordPage} from '../../shared-types/admin-accounts';
export const listAdminAccounts=(input:AccountSearch)=>authController.request<AdminAccountPage>('listAdminAccounts',{...input});
export const getAdminAccount=(targetUid:string)=>authController.request<AdminAccount>('getAdminAccount',{targetUid});
export const updateAdminAccount=(input:AdminAccountUpdate)=>authController.request<{revision:number;disabled:boolean;displayName:string}>('updateAdminAccount',{...input});
export const adjustAccountSubscription=(input:SubscriptionAdjustment)=>authController.request<ManagedSubscription>('adjustAccountSubscription',{...input});
export const listAccountRecords=(kind:AccountRecordPage['kind'],targetUid?:string,cursor?:string)=>authController.request<AccountRecordPage>('listAccountRecords',{kind,...(targetUid?{targetUid}:{}),...(cursor?{cursor}:{})});
