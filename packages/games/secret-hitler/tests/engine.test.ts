import { test } from "node:test";
import assert from "node:assert/strict";
import { addSeat, decide, eligible, newGame, personal } from "../functions/src/engine.ts";
import type { Game } from "../functions/src/engine.ts";
import { powers } from "../functions/src/protocol.ts";
import type { Count, Decision, Policy, Role } from "../functions/src/protocol.ts";

const host = { host: true, seat: null };
const stay = (n: number) => n - 1;
const action = (g: Game, d: Decision, id?: string) => decide(g, id ? { seat: id, host: false } : host, d, stay);
const room = (n: number) => {
  const g = newGame("ABCDEF", "Host", null, [], 999);
  for (let i = 1; i <= n; i++) addSeat(g, "p" + i, "Player " + i);
  action(g, { kind: "deal" });
  return g;
};
function start(g: Game) {
  for (const p of g.board.seats) action(g, { kind: "ready" }, p.id);
  action(g, { kind: "start" });
}
function elect(g: Game, yes: boolean, preferred?: string) {
  const target = preferred ?? eligible(g).find(id => g.roles[id] !== "hitler") ?? eligible(g)[0]!;
  action(g, { kind: "nominate", target }, g.board.president!);
  for (const p of g.board.seats.filter(p => p.alive)) action(g, { kind: "vote", yes }, p.id);
}
function legislate(g: Game, want: Policy) {
  action(g, { kind: "advance" });
  const nominee = g.board.chancellor!;
  assert.equal(personal(g, nominee, false).hand.length, 0);
  const keep = g.hand.indexOf(want);
  assert(keep >= 0, "scripted deck must contain the expected policy");
  action(g, { kind: "discard", index: keep === 0 ? 1 : 0 }, g.board.president!);
  assert.equal(personal(g, g.board.president, false).hand.length, 0);
  assert.equal(personal(g, nominee, false).hand.length, 2);
  const index = g.hand.indexOf(want);
  action(g, { kind: "discard", index: index === 0 ? 1 : 0 }, nominee);
}
for (const [n, l, f] of [[5, 3, 1], [6, 4, 1], [7, 4, 2], [8, 5, 2], [9, 5, 3], [10, 6, 3]] as const) {
  test(n + " seats: distribution, knowledge, and a complete five-law game", () => {
    const g = room(n);
    const roles = Object.values(g.roles);
    assert.equal(roles.filter(x => x === "liberal").length, l);
    assert.equal(roles.filter(x => x === "fascist").length, f);
    assert.equal(roles.filter(x => x === "hitler").length, 1);
    assert.deepEqual([g.deck.filter(x => x === "liberal").length, g.deck.filter(x => x === "fascist").length], [6, 11]);
    for (const [id, role] of Object.entries(g.roles)) {
      const info = personal(g, id, false);
      assert.equal(info.role, role);
      assert.equal(info.allies.length, role === "fascist" ? f : role === "hitler" && n <= 6 ? 1 : 0);
    }
    assert.equal(personal(g, null, true).role, null);
    assert.throws(() => action(g, { kind: "start" }), /notReady/);
    g.deck = [...Array.from({ length: 5 }, () => ["liberal", "fascist", "fascist"] as const).flat(), "liberal", "fascist"];
    start(g);
    for (let i = 0; i < 5; i++) {
      elect(g, true);
      legislate(g, "liberal");
      assert.equal(g.board.liberal, i + 1);
      assert.equal(g.deck.length + g.discard.length + g.board.laws.length, 17);
      if (i < 4) action(g, { kind: "advance" });
    }
    assert.equal(g.board.winner, "liberalPolicies");
    assert.equal(g.board.revealed.length, n);
    action(g, { kind: "replay" });
    assert.equal(g.board.phase, "lobby");
    assert.equal(g.board.laws.length + g.board.revealed.length + Object.keys(g.roles).length, 0);
  });
}

test("private mutable ballots; tie, term limits and three failed governments", () => {
  const g = room(6); start(g);
  g.deck = ["fascist", ...g.deck.slice(1)];
  g.last = { president: "p1", chancellor: "p2" };
  assert(!eligible(g).includes("p1"));
  g.board.seats[2]!.alive = false;
  assert(eligible(g).includes("p1"));
  g.board.seats[2]!.alive = true;
  action(g, { kind: "nominate", target: "p4" }, "p6");
  action(g, { kind: "vote", yes: false }, "p1");
  assert.equal(g.board.ballots, null);
  assert.equal(personal(g, "p2", false).vote, null);
  action(g, { kind: "vote", yes: true }, "p1");
  for (const id of ["p2", "p3", "p4", "p5", "p6"]) action(g, { kind: "vote", yes: ["p2", "p3"].includes(id) }, id);
  assert.equal(g.board.approved, false);
  assert.equal(g.board.ballots!.length, 6);
  assert.throws(() => action(g, { kind: "vote", yes: true }, "p1"), /phase/);
  for (let i = 0; i < 2; i++) { action(g, { kind: "advance" }); elect(g, false); }
  assert.equal(g.board.tracker, 0);
  assert.equal(g.board.laws[0]?.government, null);
  assert.equal(g.last, null);
  action(g, { kind: "advance" });
  assert.equal(g.board.ballots, null);
});

test("presidential power tracks, private investigation and special election return", () => {
  const expected = {
    5: [null, null, "peek", "execute", "execute"],
    6: [null, null, "peek", "execute", "execute"],
    7: [null, "investigate", "special", "execute", "execute"],
    8: [null, "investigate", "special", "execute", "execute"],
    9: ["investigate", "investigate", "special", "execute", "execute"],
    10: ["investigate", "investigate", "special", "execute", "execute"]
  };
  assert.deepEqual(powers, expected);
  const g = room(9); start(g); g.board.fascist = 1;
  g.deck.reverse();
  elect(g, true); legislate(g, "fascist");
  const president = g.board.president!;
  const hitler = Object.keys(g.roles).find(id => g.roles[id] === "hitler")!;
  const target = g.board.targets.find(id => id !== hitler)!;
  action(g, { kind: "target", target }, president);
  assert.deepEqual(personal(g, president, false).loyalty, { id: target, party: g.roles[target] });
  assert.equal(personal(g, target, false).loyalty, null);
  action(g, { kind: "seen" }, president);
  assert.equal(personal(g, president, false).loyalty, null);
  action(g, { kind: "advance" }); elect(g, true); legislate(g, "fascist");
  assert.equal(g.board.power, "special");
  const normal = g.board.president!;
  action(g, { kind: "target", target: "p5" }, normal);
  action(g, { kind: "advance" });
  assert.equal(g.board.president, "p5");
  elect(g, false);
  action(g, { kind: "advance" });
  assert.equal(g.board.president, "p2");
});

test("peek, execution privacy and immediate Hitler execution", () => {
  const g = room(6); start(g); g.board.fascist = 2;
  g.deck.reverse();
  elect(g, true); legislate(g, "fascist");
  const p = g.board.president!;
  assert.deepEqual(personal(g, p, false).hand, g.deck.slice(0, 3));
  action(g, { kind: "seen" }, p);
  assert.deepEqual(personal(g, p, false).hand, []);
  action(g, { kind: "advance" }); elect(g, true); legislate(g, "fascist");
  let target = g.board.targets.find(id => g.roles[id] === "liberal")!;
  action(g, { kind: "target", target }, g.board.president!);
  assert.equal(g.board.seats.find(s => s.id === target)?.alive, false);
  assert.deepEqual(g.board.revealed, []);
  action(g, { kind: "advance" }); elect(g, true); legislate(g, "fascist");
  target = g.board.targets.find(id => g.roles[id] === "hitler")!;
  action(g, { kind: "target", target }, g.board.president!);
  assert.equal(g.board.winner, "hitlerExecuted");
});

test("Hitler election ends immediately and six laws can win independently", () => {
  for (const reason of ["hitlerElected", "fascistPolicies"] as const) {
    const g = room(7); start(g);
    g.deck.reverse();
    g.board.fascist = reason === "hitlerElected" ? 3 : 5;
    const id = "p2";
    if (reason === "hitlerElected") [g.roles[id], g.roles["p7"]] = ["hitler", g.roles[id] as Role];
    elect(g, true, id);
    if (reason === "fascistPolicies") legislate(g, "fascist");
    assert.equal(g.board.winner, reason);
    assert.equal(g.board.phase, "finished");
    assert.throws(() => action(g, { kind: "advance" }), /phase/);
  }
});

test("veto denial, consensus, chaos preserves top policy, and reshuffle excludes enacted laws", () => {
  for (const accept of [false, true]) {
    const g = room(7); start(g); g.board.fascist = 5; g.board.tracker = 2;
    g.deck = ["liberal", "fascist", "liberal", "fascist"];
    g.discard = ["liberal", "fascist", "liberal"];
    elect(g, true); action(g, { kind: "advance" });
    action(g, { kind: "discard", index: 1 }, g.board.president!);
    const c = g.board.chancellor!;
    assert.equal(g.board.tracker, 2);
    assert(personal(g, c, false).canVeto);
    action(g, { kind: "requestVeto" }, c);
    assert.throws(() => action(g, { kind: "answerVeto", yes: true }, c), /forbidden/);
    action(g, { kind: "answerVeto", yes: accept }, g.board.president!);
    if (accept) {
      assert.equal(g.board.winner, "fascistPolicies");
      assert.equal(g.board.laws[0]?.government, null);
      assert.equal(g.last, null);
    } else {
      assert.equal(personal(g, c, false).canVeto, false);
      assert.equal(g.board.phase, "chancellor");
      assert.equal(g.hand.length, 2);
      assert.equal(g.board.tracker, 2);
      assert.equal(g.board.laws.length, 0);
      action(g, { kind: "discard", index: 0 }, c);
      assert.equal(g.board.liberal, 1);
      assert.equal(g.deck.length, 6);
    }
    assert.equal(g.board.tracker, 0);
  }
});

test("accepted veto ends the session without a new hand and passes presidency after chaos if needed", () => {
  for (const tracker of [0, 1, 2]) {
    const g = room(7); start(g);
    g.board.fascist = 5;
    g.board.tracker = tracker;
    g.deck = ["liberal", "fascist", "liberal", "liberal"];
    elect(g, true);
    action(g, { kind: "advance" });
    const president = g.board.president!;
    const next = g.board.seats[(g.board.seats.findIndex(seat => seat.id === president) + 1) % 7]!.id;
    action(g, { kind: "discard", index: 1 }, president);
    action(g, { kind: "requestVeto" }, g.board.chancellor!);
    action(g, { kind: "answerVeto", yes: true }, president);
    assert.equal(g.board.phase, "discussion");
    assert.deepEqual(g.hand, []);
    assert.deepEqual(personal(g, president, false).hand, []);
    assert.equal(g.board.tracker, tracker === 2 ? 0 : tracker + 1);
    assert.equal(g.board.liberal, tracker === 2 ? 1 : 0);
    assert.equal(g.board.power, null);
    assert.deepEqual(g.board.executives, []);
    assert.equal(g.deck.length + g.discard.length, tracker === 2 ? 3 : 4);
    if (tracker === 2) {
      assert.equal(g.board.laws[0]?.policy, "liberal");
      assert.equal(g.board.laws[0]?.government, null);
      assert.equal(g.last, null);
    } else {
      assert.equal(g.board.laws.length, 0);
      assert.deepEqual([...g.deck, ...g.discard].sort(), ["fascist", "liberal", "liberal", "liberal"]);
    }
    action(g, { kind: "advance" });
    assert.equal(g.board.phase, "nomination");
    assert.equal(g.board.president, next);
    assert.deepEqual(g.hand, []);
  }
});

test("pause rejects decisions, resume preserves state, and cancellation clears secrets", () => {
  const g = room(5); start(g);
  const candidate = eligible(g)[0]!;
  assert.throws(() => action(g, { kind: "nominate", target: candidate }, candidate), /forbidden/);
  action(g, { kind: "pause" });
  assert.throws(() => action(g, { kind: "nominate", target: candidate }, g.board.president!), /paused/);
  action(g, { kind: "resume" });
  action(g, { kind: "nominate", target: candidate }, g.board.president!);
  action(g, { kind: "cancel" });
  assert.equal(g.board.winner, null);
  assert.equal(g.deck.length + g.discard.length + Object.keys(g.roles).length, 0);
  assert.equal(g.board.phase, "cancelled");
});

test("the fifth Fascist law opens veto only in later legislative sessions", () => {
  const g = room(6);
  g.deck.reverse();
  g.board.fascist = 4;
  start(g);
  elect(g, true);
  action(g, { kind: "advance" });
  action(g, { kind: "discard", index: 0 }, g.board.president!);
  const first = g.board.chancellor!;
  assert.equal(personal(g, first, false).canVeto, false);
  assert.throws(() => action(g, { kind: "requestVeto" }, first), /phase/);
  action(g, { kind: "discard", index: 0 }, first);
  assert.equal(g.board.fascist, 5);
  assert.equal(g.board.power, "execute");
  assert.equal(personal(g, first, false).canVeto, false);
  const target = g.board.targets.find(id => g.roles[id] === "liberal")!;
  action(g, { kind: "target", target }, g.board.president!);
  action(g, { kind: "advance" });
  elect(g, true);
  action(g, { kind: "advance" });
  action(g, { kind: "discard", index: 0 }, g.board.president!);
  assert.equal(personal(g, g.board.chancellor!, false).canVeto, true);
});
