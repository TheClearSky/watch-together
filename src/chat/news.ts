/**
 * The room's own lines in the chat: somebody at the door, somebody let in, the
 * remote handed over, a new owner. Every page writes them for itself, from how
 * the room was and how it is now; nothing about them is ever sent.
 *
 * The first look at a room, at a share, says nothing: what was already so when
 * this page came is no news. And what has been said is remembered for as long
 * as the page is in the room, so a connection that drops and returns, or an
 * owner who leaves, never says it twice.
 */

/** The room, as far as it makes news. */
type RoomFacts = {
  code: string;
  owner: string;
  members: Readonly<Record<string, { name: string }>>;
  /** People asking to come in (only those who may answer know of them). */
  atDoor: readonly { memberId: string; name: string }[];
  /** Every film being shown: who shows it, and who else has its remote. */
  remotes: readonly { shareId: string; sharer: string; holder: string | null }[];
};

type News =
  | { what: 'door'; who: string }
  | { what: 'in'; who: string }
  | { what: 'remote'; from: string; to: string }
  | { what: 'remote-back'; to: string }
  | { what: 'owner'; who: string };

type NewsDesk = {
  /** What is new since the last look. */
  read(facts: RoomFacts): News[];
  /** Out of the room. */
  forget(): void;
};

function createNews(): NewsDesk {
  let code: string | null = null;
  let owner = '';
  let members: RoomFacts['members'] = {};
  /** Announced at the door, until they are in. */
  const announced = new Set<string>();
  const holders = new Map<string, string | null>();

  const forget = () => {
    code = null;
    announced.clear();
    holders.clear();
  };

  return {
    forget,
    read(facts) {
      if (code !== facts.code) forget();
      const first = code === null;
      const nameOf = (id: string) => facts.members[id]?.name ?? members[id]?.name ?? 'Someone';
      const news: News[] = [];

      if (!first) {
        for (const id of Object.keys(facts.members)) if (!members[id]) news.push({ what: 'in', who: nameOf(id) });
        if (facts.owner !== owner) news.push({ what: 'owner', who: nameOf(facts.owner) });
      }
      for (const { memberId, name } of facts.atDoor) {
        if (announced.has(memberId) || facts.members[memberId]) continue;
        announced.add(memberId);
        news.push({ what: 'door', who: name });
      }
      for (const id of announced) if (facts.members[id]) announced.delete(id);
      for (const { shareId, sharer, holder: controller } of facts.remotes) {
        const holder = controller === sharer ? null : controller;
        const before = holders.get(shareId);
        holders.set(shareId, holder);
        if (before === undefined || before === holder) continue;
        news.push(holder === null ? { what: 'remote-back', to: nameOf(sharer) } : { what: 'remote', from: nameOf(sharer), to: nameOf(holder) });
      }

      ({ code, owner, members } = facts);
      return news;
    },
  };
}

/** The sentence, cut where the name of whoever now has the remote stands. */
function newsWords(news: News): { before: string; holder?: string; after: string } {
  switch (news.what) {
    case 'door':
      return { before: `${news.who} is at the door`, after: '' };
    case 'in':
      return { before: `${news.who} came in`, after: '' };
    case 'remote':
      return { before: `${news.from} gave `, holder: news.to, after: ' the remote' };
    case 'remote-back':
      return { before: 'The remote is back with ', holder: news.to, after: '' };
    case 'owner':
      return { before: `${news.who} is now the room owner`, after: '' };
  }
}

export { createNews, newsWords };
export type { News, NewsDesk, RoomFacts };
