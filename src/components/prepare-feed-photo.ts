import { feedPhotoEdge, feedPhotoFormats, feedPhotoUploadBytes } from "@/lib/feed-photo-limits";

const maxOriginalBytes = 20 * 1024 * 1024;

function jpeg(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error()), "image/jpeg", quality);
  });
}

export async function prepareFeedPhotoFile(file: File): Promise<File> {
  const heic = /^image\/hei[cf](-sequence)?$/i.test(file.type) || /\.hei[cf]$/i.test(file.name);
  const raster = feedPhotoFormats.some(format => format === file.type) ||
    (!file.type && /\.(jpe?g|png|webp)$/i.test(file.name));
  if (file.size === 0 || file.size > maxOriginalBytes || (!raster && !heic)) {
    throw new Error("Choose a JPG, PNG, WebP, or HEIC photo up to 20 MB.");
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) throw new Error();
    const canvas = document.createElement("canvas");
    for (const edge of [feedPhotoEdge, 1200, 900]) {
      const scale = Math.min(1, edge / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) throw new Error();
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await jpeg(canvas, 0.8);
      if (blob.size <= feedPhotoUploadBytes) return new File([blob], "feed-photo.jpg", {type: "image/jpeg"});
    }
    throw new Error();
  } catch {
    if (heic) throw new Error("This browser couldn’t open the HEIC photo. Export a JPEG copy from Photos and choose it here.");
    throw new Error("This photo could not be opened. Try another JPG, PNG, or WebP.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
