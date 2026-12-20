import type { ConfirmRequest } from '@theclearsky/easy-folder-management-ui';

type DeleteRequest = Extract<ConfirmRequest, { kind: 'delete' }>;

const count = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;

/**
 * Under "Delete …?" in the library: what goes, and whether it can come back.
 * One thing is asked about by its name in quotes, several as "3 items".
 */
function deleteBody({ label, onDisk, openable, otherFiles, hidden, permanent }: DeleteRequest): string {
  const several = /^\d+ items$/.test(label);
  const lines = [`${several ? 'They are' : 'It is'} deleted from ${onDisk ? 'your disk' : 'this browser’s library'}.`];
  if (hidden > 0) lines.push(`${count(hidden, 'hidden item')} inside (like .git) ${hidden === 1 ? 'goes' : 'go'} too.`);
  if (permanent === 0) lines.push('You can undo this until the page is reloaded.');
  else if (permanent >= openable + otherFiles) lines.push('This cannot be undone.');
  else lines.push(`${count(permanent, 'file')} cannot be brought back with Undo.`);
  return lines.join(' ');
}

export { deleteBody };
