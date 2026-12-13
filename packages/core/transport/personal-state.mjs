// A delayed read must not replace a newer decision receipt in the same room.
export function newerPersonal(current, incoming) {
 return !current || incoming.version >= current.version ? incoming : current;
}
export function personalMatches(personal, board) {
 return Boolean(personal && board && personal.epoch === board.epoch && personal.match === board.match);
}
// A committed receipt may arrive before the public listener; never fetch an already superseded epoch.
export function receiptCoversBoard(personal, board) {
 return Boolean(personal && board && personal.match === board.match && personal.epoch >= board.epoch);
}
