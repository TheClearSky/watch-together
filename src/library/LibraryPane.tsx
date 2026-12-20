import { memo, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { FileLibrary, Workspace, WorkspaceSnapshot } from "@theclearsky/easy-folder-management-ui";
import { canLinkFolders } from "@theclearsky/easy-folder-management-ui";
import { FileSidebar, PanelErrorBoundary } from "@theclearsky/easy-folder-management-ui/ui";
import { toaster } from "../app/toaster";
import { Button, Icon } from "../ui";
import { saveToDevice } from "./saveToDevice";
import type { VideoDocument } from "./videoWorkspace";
import { videoPolicy } from "./videoWorkspace";
import "./library.css";

type LibraryFacts = {
  snapshot: WorkspaceSnapshot;
  workspace: Workspace<VideoDocument>;
  library: FileLibrary;
  /** A phone: one tap opens a film, there is no preview. */
  narrow: boolean;
};
type LibraryActions = {
  onOpenVideo: () => void;
  onLinkFolder: () => void;
  onUnlinkFolder: () => void;
  /** A film was opened from here. */
  onOpened: () => void;
};

/**
 * The video library: pick a film, link a folder, browse and manage it. Drawn
 * again only when the library itself changed: a folder can hold thousands of
 * films, and the page around it changes with every word of the chat.
 */
function LibraryPane({ onOpenVideo, onLinkFolder, onUnlinkFolder, onOpened, ...facts }: LibraryFacts & LibraryActions) {
  const latest = useRef<LibraryActions>({ onOpenVideo, onLinkFolder, onUnlinkFolder, onOpened });
  useLayoutEffect(() => {
    latest.current = { onOpenVideo, onLinkFolder, onUnlinkFolder, onOpened };
  });
  const actions = useMemo<LibraryActions>(
    () => ({
      onOpenVideo: () => latest.current.onOpenVideo(),
      onLinkFolder: () => latest.current.onLinkFolder(),
      onUnlinkFolder: () => latest.current.onUnlinkFolder(),
      onOpened: () => latest.current.onOpened(),
    }),
    [],
  );
  return <Films {...facts} {...actions} />;
}

const Films = memo(function Films({ snapshot, workspace, library, narrow, onOpenVideo, onLinkFolder, onUnlinkFolder, onOpened }: LibraryFacts & LibraryActions) {
  const [renameRequest, setRenameRequest] = useState<string | null>(null);
  const tree = snapshot.library.tree;

  return (
    <PanelErrorBoundary resetKey={snapshot.library.mode.kind}>
      <div data-wt="library-pane" data-mode={snapshot.library.mode.kind} className="wt-lib efm-paper">
        <Button variant="line" size="sm" icon="file" data-wt="library-open-video" onClick={onOpenVideo}>
          Pick a film…
        </Button>
        <FileSidebar
          className="wt-lib-side"
          snapshot={snapshot.library}
          policy={videoPolicy}
          activeFileId={snapshot.activeFileId}
          readOnly={snapshot.readOnly}
          folderActionsDisabled={snapshot.folderActionsDisabled}
          canLinkFolders={canLinkFolders()}
          previewOnClick={!narrow}
          onOpen={(id, { preview }) => {
            void workspace.openFile(id, { preview });
            onOpened();
          }}
          onLink={onLinkFolder}
          onUnlink={onUnlinkFolder}
          onReconnect={(access) =>
            void workspace.reconnect(access ? { access } : undefined)
          }
          access={snapshot.library.folderAccess}
          showAccessTag
          onChangeAccess={(access) => void workspace.setFolderAccess(access)}
          onNewFolder={(parentId) =>
            void library
              .createFolder(parentId, "New folder")
              .then((id) => setRenameRequest(id))
              .catch((error: unknown) =>
                toaster.show({
                  message: String(error instanceof Error ? error.message : error),
                }),
              )
          }
          onRename={(id, name) => void workspace.rename(id, name)}
          onMove={(ids, target) => void workspace.move(ids, target)}
          onDelete={(ids) => void workspace.remove(ids)}
          onUndoDelete={() => void workspace.undoDelete()}
          renameRequest={renameRequest}
          onRenameRequestHandled={() => setRenameRequest(null)}
          contextActions={(ids) =>
            snapshot.library.mode.kind === "memory" &&
            ids.length === 1 &&
            tree.nodes[ids[0]]?.kind === "file"
              ? [
                  {
                    id: "save",
                    label: "Save to device…",
                    onSelect: () => void saveToDevice(library, ids[0]),
                  },
                ]
              : []
          }
          renderIcon={(node, { inert }) => <Icon name={node.kind === "folder" ? "folder" : inert ? "file" : "reel"} size={14} />}
          onDismissError={() => library.dismissError()}
          onDismissNotice={() => library.dismissNotice()}
          strings={{
            title: "Videos",
            inBrowser: "In this browser",
            inBrowserTitle:
              "Videos kept in this browser (saved copies, or kept after unlinking). Linking a folder is optional.",
            linkFolder: "Link folder…",
            linkFolderTitle:
              "Optional: use a folder of videos on this computer (you choose read-only or read & write)",
            unlinkTitle: "Stop using this folder",
            inert: "Not a video",
            empty: canLinkFolders()
              ? "Nothing here yet. Pick a film above, or link a folder to browse all its videos. Copies you save from a share also land here."
              : "Nothing here yet. Pick a film above. Copies you save from a share also land here. (Linking a whole folder needs Chrome or Edge on a computer.)",
          }}
        />
      </div>
    </PanelErrorBoundary>
  );
});

export { LibraryPane };
