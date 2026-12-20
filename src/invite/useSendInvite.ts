import { useEffect, useState } from 'react';
import { copyText, shareInvite } from './inviteModel';
import type { Invite } from './inviteModel';

const COPIED_MS = 2000;

/** Handing the invitation over: copied, or given to another app. */
function useSendInvite(invite: Invite, onSent?: () => void) {
  const [copied, setCopied] = useState(false);
  // Counts the refusals, so each one can select the link again.
  const [refused, setRefused] = useState(0);
  useEffect(() => {
    if (!copied) return undefined;
    const timer = window.setTimeout(() => setCopied(false), COPIED_MS);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copy = async (text = invite.link): Promise<boolean> => {
    const ok = await copyText(text);
    if (ok) {
      setCopied(true);
      setRefused(0);
      onSent?.();
    } else setRefused((times) => times + 1);
    return ok;
  };
  /** The device's own sheet, which has everything installed on it; without one, a copy. */
  const share = async () => {
    const how = await shareInvite(invite);
    if (how === 'sent') onSent?.();
    else if (how === 'no-sheet') await copy();
  };
  return { copied, refused, copy, share };
}

export { useSendInvite };
