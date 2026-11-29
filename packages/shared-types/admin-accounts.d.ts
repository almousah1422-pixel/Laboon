import type {Permission} from './permissions.js';
import type {SubscriptionView} from './subscriptions.js';
export interface AccountSearch {search?:string;field?:'name'|'email'|'uid';status?:'all'|'active'|'disabled';provider?:'all'|'password'|'google.com'|'apple.com';sort?:'newest'|'oldest'|'name'|'email';cursor?:string}
export interface AccountRole {role:'player'|'admin'|'super-admin';active:boolean;permissions:Permission[];gameIds:string[];revision:number}
export interface AdminAccount {uid:string;displayName:string;email:string|null;providers:string[];createdAt:number;disabled:boolean;providerDisabled:boolean;authMissing:boolean;adminRevision:number;role:AccountRole;canEdit:boolean;canManageSubscriptions:boolean;subscriptions:SubscriptionView[];moreSubscriptions:boolean}
export interface AdminAccountPage {items:AdminAccount[];nextCursor:string|null}
export interface AdminAccountUpdate {targetUid:string;expectedRevision:number;operationId:string;displayName?:string;disabled?:boolean;reason:string}
export interface ManagedSubscription extends SubscriptionView {revision:number}
export interface SubscriptionAdjustment {targetUid:string;gameId:string;expectedRevision:number;operationId:string;action:'grant'|'cancel';durationDays:number|null;attempts:number|null;reason:string}
export interface AccountActivity {id:string;kind:string;createdAt:number;actor:string;reason?:string;gameId?:string;batchId?:string}
export interface AccountRecordPage {items:Array<ManagedSubscription|AccountActivity>;nextCursor:string|null;kind:'subscriptions'|'activity'|'redemptions'}
