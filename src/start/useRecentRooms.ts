import { useEffect, useState } from 'react';
import type { RoomSnapshot } from '@theclearsky/easy-peer-room';
import { forgetRoom, noteRoom, readRooms } from './recentRooms';

/** The rooms I was in, kept up as I come and go. */
function useRecentRooms(snapshot: RoomSnapshot | null) {
  const [rooms, setRooms] = useState(readRooms);
  const code = snapshot?.code ?? null;
  const status = snapshot?.status.kind;
  const inside = status === 'in-room' ? code : null;
  // Noted on the way in, and once more on the way out: the last room left is on top.
  useEffect(() => {
    if (!inside) return;
    const note = () => setRooms(noteRoom(inside, Date.now()));
    note();
    window.addEventListener('pagehide', note);
    return () => {
      window.removeEventListener('pagehide', note);
      note();
    };
  }, [inside]);
  const forget = (gone: string) => setRooms(forgetRoom(gone));
  // Put out of a room: no point in offering it again. (Runs after the note above.)
  useEffect(() => {
    if (status === 'kicked' && code) setRooms(forgetRoom(code));
  }, [status, code]);
  return { rooms, forget };
}

export { useRecentRooms };
