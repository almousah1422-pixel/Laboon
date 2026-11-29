import {authController} from '../auth';
import type {CodeBatchInput,BatchSummary,BatchDetails,CodeState,CodeChange,CodeExportInput,CodeExportResult,CodeGameOption,CodeBatchValues} from '../../shared-types/code-administration';
export const createCodeBatch=(input:CodeBatchInput)=>authController.request<{batchId:string}>('createCodeBatch',{...input});
export const listCodeGames=()=>authController.request<{items:CodeGameOption[]}>('listCodeGames');
export const listCodeBatches=(search?:string,cursor?:string)=>authController.request<{items:BatchSummary[];nextCursor:string|null}>('listCodeBatches',{...(search?{search}:{}),...(cursor?{cursor}:{})});
export const getCodeBatch=(batchId:string,status:CodeState|'all',cursor?:string,code?:string)=>authController.request<BatchDetails>('getCodeBatch',{batchId,status,...(cursor?{cursor}:{}),...(code?{code}:{})});
export const readCodeBatchValues=(batchId:string)=>authController.request<CodeBatchValues>('readCodeBatchValues',{batchId});
export const changeActivationCode=(input:CodeChange)=>authController.request<{revision:number}>('changeActivationCode',{...input});
export const exportCodeBatch=(input:CodeExportInput)=>authController.request<CodeExportResult>('exportCodeBatch',{...input});
export function downloadCodeExport(file:CodeExportResult){const bytes=Uint8Array.from(atob(file.base64),c=>c.charCodeAt(0));const url=URL.createObjectURL(new Blob([bytes],{type:file.mime}));const anchor=document.createElement('a');anchor.href=url;anchor.download=file.filename;document.body.appendChild(anchor);anchor.click();anchor.remove();setTimeout(()=>URL.revokeObjectURL(url),60_000);}
