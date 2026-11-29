export interface CodeTerms {gameIds:string[];durationDays:number|null;attempts:number|null;activationExpiresAt:number|null;batchId:string}
export interface AttemptGrant {id:string;startedAt:number;expiresAt:number|null;remaining:number|null}
export interface SubscriptionRecord {gameId:string;gameName:string;firstActivatedAt:number;updatedAt:number;timeEndsAt:number|null;grants:AttemptGrant[];revision?:number;cancelled?:boolean}
export interface SubscriptionView {gameId:string;gameName:string;startedAt:number;endsAt:number|null;nextChangeAt:number|null;remainingAttempts:number;unlimited:boolean;status:'active'|'exhausted'|'expired'|'paused'|'cancelled';imageUrl?:string|null;coverImageUrl?:string|null;purchaseUrl?:string|null}
export interface ActivationPreview {previewId:string;expiresAt:number;durationDays:number|null;attempts:number|null;games:SubscriptionView[]}
export interface ActivationResult {activatedAt:number;games:SubscriptionView[]}
export interface SubscriptionPage {items:SubscriptionView[];nextCursor:string|null;serverNow:number}
export interface MatchPermit {matchId:string;gameId:string;startedAt:number;expiresAt:number;status:'active'|'completed'|'closed'|'expired'}
