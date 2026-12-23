export function downloadFile(file: File): void {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Opens the share menu, or downloads the file where that isn't possible. Needs a recent tap. */
export async function shareFile(file: File): Promise<void> {
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      // Closing the menu isn't a failure.
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
  }
  downloadFile(file);
}

/** For files to keep. Apps on an iPhone's Home Screen can only save through the share menu; computers just download. */
export async function saveFile(file: File): Promise<void> {
  if (window.matchMedia("(pointer: coarse)").matches) return shareFile(file);
  downloadFile(file);
}
