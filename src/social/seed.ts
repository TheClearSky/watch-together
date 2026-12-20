import { seedFromId } from '../ui/stampModel';

/**
 * A person's seed (0-65535): it picks the engraved plate of their stamp, and
 * travels with the name, so that everybody sees the same stamp. Who never
 * picked one has one derived from the member id.
 */
function avatarSeed(avatar: number | undefined, memberId: string): number {
  return avatar ?? seedFromId(memberId);
}

function randomAvatar(): number {
  return crypto.getRandomValues(new Uint16Array(1))[0];
}

export { avatarSeed, randomAvatar };
