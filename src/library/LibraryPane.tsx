import { useState } from "react";
import type { FileLibrary, Workspace, WorkspaceSnapshot } from "@theclearsky/easy-folder-management-ui";
import { canLinkFolders } from "@theclearsky/easy-folder-management-ui";
import { FileSidebar, PanelErrorBoundary } from "@theclearsky/easy-folder-management-ui/ui";
import { toaster } from "../app/toaster";
import type { VideoDocument } from "./videoWorkspace";
import { videoPolicy } from "./videoWorkspace";

type LibraryPaneProps = {
  snapshot: WorkspaceSnapshot;
  workspace: Workspace<VideoDocument>;
  library: FileLibrary;
  /** A drawer over the page (phones) instead of a column beside it. */
  narrow: boolean;
  onOpenVideo: () => void;
  onLinkFolder: () => void;
  onUnlinkFolder: () => void;
  onCloseDrawer: () => void;
};

/** The video library: open a file, link a folder, browse and manage it. */
function LibraryPane({ snapshot, workspace, library, narrow, onOpenVideo, onLinkFolder, onUnlinkFolder, onCloseDrawer }: LibraryPaneProps) {
  const [renameRequest, setRenameRequest] = useState<string | null>(null);
  const tree = snapshot.library.tree;

  /** A file from the in-browser library, handed to the browser's downloads. */
  const saveToDevice = async (fileId: string) => {
    try {
      const file = await library.getFile(fileId);
      const url = URL.createObjectURL(file);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = file.name;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {
      toaster.show({
        message: `Couldn’t save the file: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  };

  return (
    <PanelErrorBoundary resetKey={snapshot.library.mode.kind}>
      <div
        className={`flex min-h-0 flex-col bg-secondary-black ${narrow ? "h-full w-[min(320px,86vw)] shadow-2xl" : "h-full"}`}
      >
        <button
          type="button"
          onClick={onOpenVideo}
          className="flex flex-none cursor-pointer items-center gap-2 border-b border-secondary-dark-gray px-3 py-2.5 text-left text-[13px] text-accent transition-colors hover:bg-white/[0.04] pointer-coarse:py-3.5 pointer-coarse:text-[15px]"
        >
          🎞 Open a video file…
        </button>
        <FileSidebar
          className="h-full min-h-0 flex-1"
        snapshot={snapshot.library}
        policy={videoPolicy}
        activeFileId={snapshot.activeFileId}
        readOnly={snapshot.readOnly}
        folderActionsDisabled={snapshot.folderActionsDisabled}
        canLinkFolders={canLinkFolders()}
        previewOnClick={!narrow}
        onOpen={(id, { preview }) => {
          void workspace.openFile(id, { preview });
          if (narrow) onCloseDrawer();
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
                  onSelect: () => void saveToDevice(ids[0]),
                },
              ]
            : []
        }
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
            ? "Nothing here yet. Use “Open a video file” above, or link a folder to browse all its videos. Copies you save from a share also land here."
            : "Nothing here yet. Use “Open a video file” above. Copies you save from a share also land here. (Linking a whole folder needs Chrome or Edge on a computer.)",
        }}
        />
      </div>
    </PanelErrorBoundary>
  );
}

export { LibraryPane };
