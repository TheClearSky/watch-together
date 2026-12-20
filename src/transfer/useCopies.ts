import { useMemo } from 'react';
import type { FileLibrary, Workspace } from '@theclearsky/easy-folder-management-ui';
import type { RoomSession } from '@theclearsky/easy-peer-room';
import type { RoomFeatures } from '../app/useRoomFeatures';
import { saveToDevice } from '../library/saveToDevice';
import type { VideoDocument } from '../library/videoWorkspace';
import { copyAsk } from '../requests/kinds';
import type { Line } from '../requests/line';
import type { Ask } from '../requests/model';
import { avatarSeed } from '../social/Avatar';
import { copyPrint, incoming, outgoing } from './copyLines';
import { formatSize } from './size';

type CopiesInput = {
  room: RoomSession | null;
  features: RoomFeatures;
  library: FileLibrary;
  workspace: Workspace<VideoDocument>;
};

/** Copies: who asks me for one, and the ones on their way. */
function useCopies({ room, features, library, workspace }: CopiesInput) {
  const { downloads, shares, transfers } = features;

  const asks = useMemo<Ask[]>(
    () =>
      transfers
        .filter((transfer) => transfer.direction === 'out' && transfer.status === 'asking')
        .map((transfer) => copyAsk(transfer, formatSize(transfer.size), avatarSeed(room?.avatarOf(transfer.peer), transfer.peer))),
    [transfers, room],
  );

  const lines = !downloads
    ? []
    : transfers.flatMap((transfer): Line[] => {
        const view = shares?.view(transfer.shareId);
        const acts = {
          cancel: () => downloads.cancel(transfer.id),
          dismiss: () => downloads.dismiss(transfer.id),
          again: view && !view.ended && !view.lost && downloads.canSave() ? () => void downloads.request(transfer.shareId) : undefined,
          open: () => {
            if (transfer.fileId) void workspace.openFile(transfer.fileId);
            downloads.dismiss(transfer.id);
          },
          saveToDevice: () => transfer.fileId && void saveToDevice(library, transfer.fileId),
        };
        const line = transfer.direction === 'in' ? incoming(transfer, acts) : outgoing(transfer, avatarSeed(room?.avatarOf(transfer.peer), transfer.peer), acts);
        return line ? [line] : [];
      });

  return { asks, lines, print: copyPrint(transfers) };
}

export { useCopies };
