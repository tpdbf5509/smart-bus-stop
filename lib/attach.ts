import type { Attachment } from "./chat";

const MAX_TEXT_BYTES = 200_000;
const MAX_SIDE = 1280;

export const MAX_ATTACHMENTS = 5;

/** 이미지는 요청 크기에 맞게 줄이고, 나머지는 글로 읽습니다. */
export async function readAttachment(file: File): Promise<Attachment[]> {
  if (file.type.startsWith("image/")) return [await readImage(file)];
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
    return (await import("./pdf")).readPdf(file);
  }
  if (file.size > MAX_TEXT_BYTES)
    throw new Error(`${file.name}: 200KB가 넘는 파일은 넣을 수 없습니다.`);
  const text = await file.text();
  if (text.includes("\0") || text.includes("\uFFFD")) {
    throw new Error(`${file.name}: 이미지, PDF, 글 파일만 넣을 수 있습니다.`);
  }
  if (!text.trim()) throw new Error(`${file.name}: 빈 파일입니다.`);
  return [{ kind: "text", name: file.name, text }];
}

async function readImage(file: File): Promise<Attachment> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error(`${file.name}: 이 이미지는 열 수 없습니다.`);
  });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d")!;
  // JPEG에는 투명한 부분이 없어 흰색으로 채웁니다.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const data = canvas.toDataURL("image/jpeg", 0.82).split(",")[1];
  return { kind: "image", name: file.name, mediaType: "image/jpeg", data };
}
