import type {CodeTerms} from './subscriptions.js';
export interface CodeBatchInput {name:string;gameIds:string[];durationDays:number|null;attempts:number|null;count:number;activationExpiresAt:number|null;operationId:string}
export interface CodeGameOption {id:string;name:string;enabled:boolean}
export type CodeState='unused'|'redeemed'|'disabled'|'expired';
export type DeliveryState='unassigned'|'sold'|'delivered';
export interface BatchSummary extends CodeTerms {id:string;name:string;count:number;createdAt:number;createdBy:string;unused:number;redeemed:number;disabled:number;expired:number;activationPercent:number;exportCount:number;lastExportedAt:number|null}
export interface AdminCode {id:string;label:string;status:CodeState;delivery:DeliveryState;revision:number;redeemedAt:number|null;exportCount:number;lastExportedAt:number|null}
export interface BatchDetails {batch:BatchSummary;items:AdminCode[];nextCursor:string|null}
export interface CodeBatchValues {items:{id:string;value:string}[]}
export interface CodeChange {codeId:string;expectedRevision:number;operationId:string;reason:string;action:'disable'|'delivery';delivery?:DeliveryState}
export interface CodeExportInput {batchId:string;kind:'all'|'unused'|'report';operationId:string}
export interface CodeExportResult {filename:string;mime:string;base64:string;rowCount:number;exportedAt:number}
