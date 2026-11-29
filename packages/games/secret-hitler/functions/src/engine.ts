import { randomInt } from "node:crypto";
import { powers } from "./protocol.ts";
import type { Board, Count, Decision, Government, Personal, Phase, Policy, Role, Seat, Win } from "./protocol.ts";

export class GameError extends Error {
  readonly key: string;
  constructor(key: string) { super(key); this.key = key; }
}
export function check(condition: unknown, key: string): asserts condition {
  if (!condition) throw new GameError(key);
}
type RNG = (limit: number) => number;
export interface Game {
  board: Board;
  roles: Record<string, Role>;
  deck: Policy[];
  discard: Policy[];
  hand: Policy[];
  votes: Record<string, boolean>;
  investigated: string[];
  loyalty: Personal["loyalty"];
  last: Government | null;
  normal: string | null;
  specialNext: string | null;
}

const distribution = { 5: [3, 1], 6: [4, 1], 7: [4, 2], 8: [5, 2], 9: [5, 3], 10: [6, 3] } as const;
const count = (n: number): n is Count => n in distribution;

export function newGame(code: string, hostName: string, hostSeat: string | null, seats: Seat[], readUntil: number): Game {
  return {
    board: {
      code, hostName, hostSeat, seats, phase: "lobby", version: 0, epoch: 0, match: 0, round: 0,
      startedWith: null, paused: false, president: null, chancellor: null, eligible: [], targets: [],
      liberal: 0, fascist: 0, tracker: 0, voted: [], ballots: null, approved: null,
      laws: [], executives: [], power: null, veto: null, winner: null, revealed: [], elections: [],
      readUntil, closedReason: null
    },
    roles: {}, deck: [], discard: [], hand: [], votes: {}, investigated: [], loyalty: null,
    last: null, normal: null, specialNext: null
  };
}

function shuffle<T>(items: readonly T[], rng: RNG): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}

function phase(game: Game, next: Phase) {
  game.board.phase = next;
  game.board.epoch++;
}
const alive = (g: Game) => g.board.seats.filter(s => s.alive);

export function eligible(g: Game): string[] {
  const seats = alive(g);
  return seats.filter(s => s.id !== g.board.president && s.id !== g.last?.chancellor &&
    !(seats.length > 5 && s.id === g.last?.president)).map(s => s.id);
}

function nextRound(g: Game, rng: RNG) {
  const b = g.board;
  if (g.specialNext) {
    b.president = g.specialNext;
    g.specialNext = null;
  } else {
    const i = b.seats.findIndex(s => s.id === g.normal);
    if (i === -1) {
      const seats = alive(g);
      g.normal = seats[rng(seats.length)]!.id;
    } else {
      for (let offset = 1; offset <= b.seats.length; offset++) {
        const seat = b.seats[(i + offset) % b.seats.length]!;
        if (seat.alive) { g.normal = seat.id; break; }
      }
    }
    b.president = g.normal;
  }
  b.chancellor = null;
  b.round++;
  b.power = null;
  b.veto = null;
  b.ballots = null;
  b.approved = null;
  b.voted = [];
  b.eligible = eligible(g);
  g.votes = {};
  phase(g, "nomination");
}

function refill(g: Game, rng: RNG) {
  if (g.deck.length >= 3) return;
  g.deck = shuffle([...g.deck, ...g.discard], rng);
  g.discard = [];
}

function finish(g: Game, win: Win) {
  g.board.winner = win;
  g.board.revealed = g.board.seats.map(s => ({ id: s.id, role: g.roles[s.id]! }));
  g.board.power = null;
  g.board.targets = [];
  g.hand = [];
  g.loyalty = null;
  phase(g, "finished");
}
function government(b: Board): Government {
  check(b.president && b.chancellor, "phase");
  return { president: b.president, chancellor: b.chancellor };
}
function enact(g: Game, policy: Policy, automatic: boolean, rng: RNG) {
  const b = g.board;
  b[policy]++;
  b.tracker = 0;
  b.laws.push({ round: b.round, policy, government: automatic ? null : government(b) });
  if (b.liberal === 5) return finish(g, "liberalPolicies");
  if (b.fascist === 6) return finish(g, "fascistPolicies");
  refill(g, rng);
  const power = !automatic && policy === "fascist" && b.startedWith ? powers[b.startedWith][b.fascist - 1] : null;
  if (!power) return phase(g, "discussion");
  b.power = power;
  b.targets = alive(g).filter(s => s.id !== b.president &&
    (power !== "investigate" || !g.investigated.includes(s.id))).map(s => s.id);
  if (power === "peek") {
    b.executives.push({ round: b.round, power, president: b.president! });
    phase(g, "inspect");
  } else phase(g, "power");
}
function inactive(g: Game, rng: RNG, waitingFor: "results" | "discussion") {
  if (++g.board.tracker < 3) return phase(g, waitingFor);
  g.last = null;
  const top = g.deck.shift();
  check(top, "deck");
  enact(g, top, true, rng);
  if (!g.board.winner) phase(g, waitingFor);
}

export function personal(g: Game, id: string | null, host: boolean): Personal {
  const b = g.board;
  const p: Personal = {
    seat: id, host, version: b.version, epoch: b.epoch, match: b.match, role: null, allies: [],
    vote: null, hand: [], loyalty: null, canVeto: false
  };
  if (!id || ["lobby", "cancelled", "closed", "finished"].includes(b.phase)) return p;
  const role = g.roles[id] ?? null;
  p.role = role;
  if (role === "fascist" || (role === "hitler" && b.startedWith! <= 6)) {
    p.allies = b.seats.filter(s => s.id !== id && g.roles[s.id] && g.roles[s.id] !== "liberal")
      .map(s => ({ id: s.id, role: g.roles[s.id]! }));
  }
  if (b.phase === "vote") p.vote = g.votes[id] ?? null;
  if ((b.phase === "president" && b.president === id) || (b.phase === "chancellor" && b.chancellor === id)) p.hand = [...g.hand];
  if (b.phase === "chancellor" && b.chancellor === id && b.fascist >= 5 && !b.veto) p.canVeto = true;
  if (b.phase === "inspect" && b.president === id) {
    if (b.power === "peek") p.hand = g.deck.slice(0, 3);
    if (b.power === "investigate") p.loyalty = g.loyalty;
  }
  return p;
}

export function addSeat(g: Game, id: string, name: string) {
  check(g.board.phase === "lobby", "started");
  check(g.board.seats.length < 10, "full");
  check(!g.board.seats.some(s => s.name === name), "duplicateName");
  g.board.seats.push({ id, name, alive: true, ready: false });
  g.board.version++;
}

function reset(g: Game) {
  const b = g.board;
  const clean = newGame(b.code, b.hostName, b.hostSeat,
    b.seats.map(s => ({ ...s, alive: true, ready: false })), b.readUntil);
  if (b.mode) clean.board.mode = b.mode;
  if (b.hostPhonePending) clean.board.hostPhonePending = true;
  clean.board.epoch = b.epoch + 1;
  clean.board.version = b.version;
  clean.board.match = b.match;
  Object.assign(g, clean);
}

export function close(g: Game, reason: NonNullable<Board["closedReason"]>) {
  const b = g.board;
  b.closedReason = reason;
  b.paused = false;
  b.ballots = null;
  b.voted = [];
  b.approved = null;
  b.power = null;
  b.targets = [];
  b.eligible = [];
  b.veto = null;
  g.votes = {};
  g.hand = [];
  g.loyalty = null;
  g.roles = {};
  g.deck = [];
  g.discard = [];
  phase(g, "closed");
}

export function decide(g: Game, actor: { seat: string | null; host: boolean }, d: Decision, rng: RNG = randomInt) {
  const b = g.board;
  const seat = b.seats.find(s => s.id === actor.seat);
  const host = () => check(actor.host, "forbidden");
  const during = (...allowed: Phase[]) => check(allowed.includes(b.phase), "phase");
  const president = () => check(seat?.alive && seat.id === b.president, "forbidden");
  const chancellor = () => check(seat?.alive && seat.id === b.chancellor, "forbidden");
  check(b.phase !== "closed", "closed");
  check(!b.paused || ["resume", "cancel", "close"].includes(d.kind), "paused");
  switch (d.kind) {
    case "deal": {
      host(); during("lobby");
      check(!b.hostPhonePending, "hostPhonePending");
      const n = b.seats.length;
      check(count(n), "count");
      const [liberals, fascists] = distribution[n];
      const pool = shuffle<Role>([...Array<Role>(liberals).fill("liberal"), ...Array<Role>(fascists).fill("fascist"), "hitler"], rng);
      b.startedWith = n;
      b.match++;
      g.roles = Object.fromEntries(b.seats.map((s, i) => [s.id, pool[i]!]));
      g.deck = shuffle<Policy>([...Array<Policy>(6).fill("liberal"), ...Array<Policy>(11).fill("fascist")], rng);
      phase(g, "roles");
      break;
    }
    case "ready":
      during("roles"); check(seat, "forbidden"); check(!seat.ready, "already");
      seat.ready = true;
      break;
    case "start":
      host(); during("roles"); check(b.seats.every(s => s.ready), "notReady");
      nextRound(g, rng);
      break;
    case "nominate":
      during("nomination"); president(); check(eligible(g).includes(d.target), "target");
      b.chancellor = d.target;
      b.eligible = [];
      phase(g, "vote");
      break;
    case "vote": {
      during("vote"); check(seat?.alive, "forbidden");
      g.votes[seat.id] = d.yes;
      b.voted = alive(g).filter(s => s.id in g.votes).map(s => s.id);
      if (b.voted.length !== alive(g).length) break;
      b.ballots = b.voted.map(id => ({ id, yes: g.votes[id]! }));
      const yes = b.ballots.filter(v => v.yes).length;
      const no = b.ballots.length - yes;
      b.approved = yes > no;
      const gov = government(b);
      b.elections.push({ round: b.round, government: gov, yes, no });
      g.votes = {};
      if (b.approved) {
        g.last = gov;
        if (b.fascist >= 3 && g.roles[gov.chancellor] === "hitler") {
          finish(g, "hitlerElected");
          break;
        }
        phase(g, "results");
      } else inactive(g, rng, "results");
      break;
    }
    case "advance":
      host(); during("results", "discussion");
      if (b.phase === "results" && b.approved) {
        b.ballots = null;
        b.voted = [];
        refill(g, rng);
        g.hand = g.deck.splice(0, 3);
        check(g.hand.length === 3, "deck");
        phase(g, "president");
      } else nextRound(g, rng);
      break;
    case "discard": {
      during("president", "chancellor");
      if (b.phase === "president") president();
      else chancellor();
      check(Number.isInteger(d.index) && d.index >= 0 && d.index < g.hand.length, "target");
      g.discard.push(g.hand.splice(d.index, 1)[0]!);
      if (b.phase === "president") phase(g, "chancellor");
      else {
        const policy = g.hand.pop();
        check(policy, "deck");
        enact(g, policy, false, rng);
      }
      break;
    }
    case "requestVeto":
      during("chancellor"); chancellor(); check(b.fascist >= 5 && !b.veto, "phase");
      b.veto = "requested";
      phase(g, "veto");
      break;
    case "answerVeto":
      during("veto"); president();
      b.veto = d.yes ? "accepted" : "rejected";
      if (d.yes) {
        g.discard.push(...g.hand);
        g.hand = [];
        // The current top tile survives a veto that fills the tracker.
        if (b.tracker < 2 || !g.deck.length) refill(g, rng);
        inactive(g, rng, "discussion");
      } else phase(g, "chancellor");
      break;
    case "target": {
      during("power"); president();
      check(b.targets.includes(d.target) && b.power && b.power !== "peek", "target");
      b.executives.push({ round: b.round, power: b.power, president: seat!.id, target: d.target });
      b.targets = [];
      if (b.power === "investigate") {
        g.investigated.push(d.target);
        g.loyalty = { id: d.target, party: g.roles[d.target] === "liberal" ? "liberal" : "fascist" };
        phase(g, "inspect");
      } else if (b.power === "special") {
        g.specialNext = d.target;
        phase(g, "discussion");
      } else {
        b.seats.find(s => s.id === d.target)!.alive = false;
        if (g.roles[d.target] === "hitler") finish(g, "hitlerExecuted");
        else phase(g, "discussion");
      }
      break;
    }
    case "seen":
      during("inspect"); president();
      g.loyalty = null;
      phase(g, "discussion");
      break;
    case "remove":
      host(); during("lobby");
      check(d.target !== b.hostSeat && b.seats.some(s => s.id === d.target), "target");
      b.seats = b.seats.filter(s => s.id !== d.target);
      break;
    case "pause":
      host(); during("roles", "nomination", "vote", "results", "president", "chancellor", "veto", "power", "inspect", "discussion");
      b.paused = true;
      b.epoch++;
      break;
    case "resume":
      host(); check(b.paused, "phase"); b.paused = false; b.epoch++;
      break;
    case "cancel":
      host(); during("roles", "nomination", "vote", "results", "president", "chancellor", "veto", "power", "inspect", "discussion");
      b.paused = false;
      b.voted = [];
      b.ballots = null;
      b.approved = null;
      b.eligible = [];
      b.targets = [];
      b.power = null;
      b.veto = null;
      g.roles = {};
      g.votes = {};
      g.hand = [];
      g.deck = [];
      g.discard = [];
      g.loyalty = null;
      phase(g, "cancelled");
      break;
    case "replay":
      host(); during("finished", "cancelled"); reset(g); break;
    case "close":
      host(); close(g, "host"); break;
  }
  g.board.version++;
}
