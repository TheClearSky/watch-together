import type { FileLibrary } from '@theclearsky/easy-folder-management-ui';
import { toaster } from '../app/toaster';

/** A file from the library, handed to the browser's own downloads. */
async function saveToDevice(library: FileLibrary, fileId: string) {
  try {
    const file = await library.getFile(fileId);
    const url = URL.createObjectURL(file);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = file.name;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (error) {
    toaster.show({
      message: `Couldn’t save the file: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
}

export { saveToDevice };
