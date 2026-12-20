import { useEffect, useState } from 'react';
import type { RoomSnapshot } from '@theclearsky/easy-peer-room';
import { newFaceSeed } from '../ui';

type Profile = { name: string; avatar: number };

/**
 * The name and stamp you go in with: filled from what this browser remembers,
 * edited on the card, used when you start or join a room.
 */
function useProfile(me: RoomSnapshot['me'] | undefined) {
  const [name, setName] = useState(me?.name ?? '');
  const [avatar, setAvatar] = useState(me?.avatar ?? 0);
  // The session loads asynchronously: take its remembered name and stamp.
  useEffect(() => {
    if (!me) return;
    setName((current) => current || me.name);
    if (me.avatar !== undefined) setAvatar(me.avatar);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once the session exists
  }, [me?.memberId]);

  return {
    name,
    avatar,
    setName,
    newFace: () => setAvatar((current) => newFaceSeed(current)),
    value: (): Profile => ({ name: name.trim() || me?.name || 'Guest', avatar }),
  };
}

type ProfileState = ReturnType<typeof useProfile>;

export { useProfile };
export type { Profile, ProfileState };
