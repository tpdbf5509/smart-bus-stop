import type { Attachment } from "./chat";

const MAX_PDF_BYTES = 30_000_000;
const MAX_PAGES = 200;
const MAX_CHARS = 150_000;
/** 글이 없는 스캔 문서는 앞의 몇 쪽만 그림으로 넣습니다. */
const MAX_PICTURES = 4;
const SIDE = 1280;

/** PDF의 글을 꺼냅니다. 스캔한 문서라 글이 없으면 쪽을 그림으로 바꿉니다. */
export async function readPdf(file: File): Promise<Attachment[]> {
  if (file.size > MAX_PDF_BYTES) throw new Error(`${file.name}: 30MB까지 넣을 수 있습니다.`);
  const pdf = await import("pdfjs-dist");
  pdf.GlobalWorkerOptions.workerSrc = "/pdf/pdf.worker.min.mjs";
  const task = pdf.getDocument({
    data: await file.arrayBuffer(),
    cMapUrl: "/pdf/cmaps/",
    standardFontDataUrl: "/pdf/standard_fonts/",
    wasmUrl: "/pdf/wasm/",
  });
  try {
    const doc = await task.promise.catch((error: Error) => {
      throw new Error(
        error.name === "PasswordException"
          ? `${file.name}: 비밀번호가 걸린 PDF는 열 수 없습니다.`
          : `${file.name}: PDF를 열 수 없습니다.`,
      );
    });
    let text = "";
    let empty = true;
    const count = Math.min(doc.numPages, MAX_PAGES);
    for (let i = 1; i <= count && text.length < MAX_CHARS; i++) {
      const { items } = await (await doc.getPage(i)).getTextContent();
      const page = items.map((t) => ("str" in t ? t.str + (t.hasEOL ? "\n" : "") : "")).join("");
      if (page.trim()) empty = false;
      text += `[${i}쪽]\n${page.trim()}\n\n`;
    }
    if (!empty) {
      const cut = text.length > MAX_CHARS || doc.numPages > count;
      const note = cut ? "\n[문서가 길어 뒷부분은 뺐습니다]" : "";
      return [{ kind: "text", name: file.name, text: text.slice(0, MAX_CHARS).trim() + note }];
    }
    const pictures: Attachment[] = [];
    for (let i = 1; i <= Math.min(doc.numPages, MAX_PICTURES); i++) {
      const page = await doc.getPage(i);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: SIDE / Math.max(size.width, size.height) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await page.render({ canvas, viewport }).promise;
      const data = canvas.toDataURL("image/jpeg", 0.8).split(",")[1];
      pictures.push({
        kind: "image",
        name: `${file.name} ${i}/${doc.numPages}쪽`,
        mediaType: "image/jpeg",
        data,
      });
    }
    return pictures;
  } finally {
    await task.destroy();
  }
}
