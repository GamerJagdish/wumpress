export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Packs files into one zip. They're stored as they are, since media doesn't shrink any further. */
export async function zipFiles(files: { fileName: string; blob: Blob }[]): Promise<Blob> {
  const { downloadZip } = await import('client-zip');
  const used = new Set<string>();
  const entries = files.map(({ fileName, blob }) => {
    const dot = fileName.lastIndexOf('.');
    const [base, ext] = dot > 0 ? [fileName.slice(0, dot), fileName.slice(dot)] : [fileName, ''];
    let name = fileName;
    for (let n = 2; used.has(name); n++) name = `${base} (${n})${ext}`;
    used.add(name);
    return { name, input: blob, lastModified: new Date() };
  });
  return downloadZip(entries).blob();
}
