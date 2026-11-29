export type GameSessionStatus='waiting'|'active'|'completed'|'closed'|'expired';
export interface SessionParticipant {uid:string;displayName:string;host:boolean;team:number|null;joinedAt:number}
export interface GameSessionSummary {sessionId:string;gameId:string;gameName:string;mode:'direct'|'room';status:GameSessionStatus;owner:boolean;createdAt:number;expiresAt:number;revision:number;participantCount:number}
export interface GameSessionView extends GameSessionSummary {startedAt:number|null;participants:SessionParticipant[];inviteCode?:string;minParticipants:number;maxParticipants:number;teamCount:number;serverNow:number}
export interface GameSessionPage {items:GameSessionSummary[];nextCursor:string|null;serverNow:number}
