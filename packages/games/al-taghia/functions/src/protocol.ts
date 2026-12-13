export const powers = {
  5: [null, null, "peek", "execute", "execute"],
  6: [null, null, "peek", "execute", "execute"],
  7: [null, "investigate", "special", "execute", "execute"],
  8: [null, "investigate", "special", "execute", "execute"],
  9: ["investigate", "investigate", "special", "execute", "execute"],
  10: ["investigate", "investigate", "special", "execute", "execute"]
} as const;

export type Count = keyof typeof powers;
export type Policy = "liberal" | "fascist";
export type Role = Policy | "hitler";
export type Power = NonNullable<(typeof powers)[Count][number]>;
export type Phase = "lobby" | "roles" | "nomination" | "vote" | "results" |
  "president" | "chancellor" | "veto" | "power" | "inspect" | "discussion" |
  "finished" | "cancelled" | "closed";
export type Win = "liberalPolicies" | "fascistPolicies" | "hitlerElected" | "hitlerExecuted";
export interface Seat { id: string; name: string; alive: boolean; ready: boolean }
export interface Government { president: string; chancellor: string }
export interface Ballot { id: string; yes: boolean }
export interface Election { round: number; government: Government; yes: number; no: number }
export interface Law { round: number; policy: Policy; government: Government | null }
export interface Executive { round: number; power: Power; president: string; target?: string }
export interface MatchSummary {
  winner: Win | null;
  roles: { id: string; role: Role }[];
  laws: Law[];
  executives: Executive[];
  elections: Election[];
}
export type RoomMode = "shared" | "phones";
export interface Board {
  code: string;
  mode?: RoomMode;
  hostPhonePending?: boolean;
  hostName: string;
  hostSeat: string | null;
  seats: Seat[];
  phase: Phase;
  version: number;
  epoch: number;
  match: number;
  round: number;
  startedWith: Count | null;
  paused: boolean;
  president: string | null;
  chancellor: string | null;
  eligible: string[];
  targets: string[];
  liberal: number;
  fascist: number;
  tracker: number;
  voted: string[];
  ballots: Ballot[] | null;
  approved: boolean | null;
  laws: Law[];
  executives: Executive[];
  power: Power | null;
  veto: "requested" | "accepted" | "rejected" | null;
  winner: Win | null;
  revealed: MatchSummary["roles"];
  elections: Election[];
  readUntil: number;
  closedReason: "host" | "idle" | "absent" | null;
}
export interface Personal {
  seat: string | null;
  host: boolean;
  version: number;
  epoch: number;
  match: number;
  role: Role | null;
  allies: { id: string; role: Role }[];
  vote: boolean | null;
  hand: Policy[];
  loyalty: { id: string; party: Policy } | null;
  canVeto: boolean;
}
export type Decision =
  | { kind: "nominate" | "target" | "remove"; target: string }
  | { kind: "discard"; index: number }
  | { kind: "vote" | "answerVeto"; yes: boolean }
  | { kind: "deal" | "ready" | "start" | "advance" | "requestVeto" | "seen" |
      "pause" | "resume" | "cancel" | "replay" | "close" };
export const timing = { presence: 65_000, heartbeat: 20_000, host: 3_600_000, idle: 43_200_000, retention: 3_600_000 };
