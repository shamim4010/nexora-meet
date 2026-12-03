// Tiny holder for the Socket.IO instance so routes and the meeting
// orchestrator can emit room events without importing index.js (which
// would create a circular dependency).
let ioRef = null;

export function setIo(io) {
  ioRef = io;
}

export function getIo() {
  return ioRef;
}

// Emit an event to every socket joined to a meeting room
// ("meeting:<id>", see the meeting:join handler in index.js).
export function emitToMeeting(meetingId, event, payload) {
  if (!ioRef || !meetingId) return;
  ioRef.to("meeting:" + meetingId).emit(event, payload);
}

// Emit an event to an arbitrary named room (clients join named rooms
// such as "tasks" via the room:join handler in index.js).
export function emitToRoom(room, event, payload) {
  if (!ioRef || !room) return;
  ioRef.to(room).emit(event, payload);
}
