/** What an invitation says and where it goes. The link's form is fixed: old links must keep working. */

type Invite = {
  code: string;
  link: string;
  /** Who is inviting. */
  from?: string;
};

const canNativeShare = () => typeof navigator !== 'undefined' && typeof navigator.share === 'function';

function inviteMessage({ code, from }: Invite): string {
  return `🍿 ${from ? `${from} invited you to` : 'Join'} a watch party on watch-together — room ${code}`;
}

/** The message with the link under it, for whatever takes plain text. */
const inviteText = (invite: Invite) => `${inviteMessage(invite)}\n${invite.link}`;

type InviteWay = 'whatsapp' | 'telegram' | 'facebook' | 'email' | 'text';

function inviteWays(invite: Invite): Record<InviteWay, string> {
  const { code, link } = invite;
  const text = encodeURIComponent(inviteText(invite));
  // For crawlers and redirects that drop the #fragment (Facebook): ?room=<code>,
  // which the app turns back into #/room/<code> on load (main.tsx).
  const queryLink = `${link.split('#')[0]}?room=${encodeURIComponent(code)}`;
  return {
    whatsapp: `https://wa.me/?text=${text}`,
    telegram: `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(inviteMessage(invite))}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(queryLink)}`,
    email: `mailto:?subject=${encodeURIComponent('Watch party tonight? 🍿')}&body=${text}`,
    text: `sms:?&body=${text}`,
  };
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers / denied: a hidden textarea + execCommand.
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}

/** `sent`: it left with the share sheet. `closed`: the person closed the sheet. `no-sheet`: there is none, or it refused. */
async function shareInvite(invite: Invite): Promise<'sent' | 'closed' | 'no-sheet'> {
  if (!canNativeShare()) return 'no-sheet';
  try {
    await navigator.share({ title: 'watch-together', text: inviteMessage(invite), url: invite.link });
    return 'sent';
  } catch (error) {
    return (error as DOMException | undefined)?.name === 'AbortError' ? 'closed' : 'no-sheet';
  }
}

/** Instagram takes no link from the web: its messages are opened to paste into. */
const INSTAGRAM_MESSAGES = 'https://www.instagram.com/direct/inbox/';

export { canNativeShare, copyText, INSTAGRAM_MESSAGES, inviteMessage, inviteText, inviteWays, shareInvite };
export type { Invite };
