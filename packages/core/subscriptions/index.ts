import {authController} from '../auth';
import type {ActivationPreview,ActivationResult,SubscriptionPage} from '../../shared-types/subscriptions';
export const previewActivationCode=(code:string)=>authController.request<ActivationPreview>('previewActivationCode',{code});
export const redeemActivationCode=(code:string,previewId:string,operationId:string)=>authController.request<ActivationResult>('redeemActivationCode',{code,previewId,operationId});
export const listMySubscriptions=(cursor?:string)=>authController.request<SubscriptionPage>('listMySubscriptions',{...(cursor?{cursor}:{})});
