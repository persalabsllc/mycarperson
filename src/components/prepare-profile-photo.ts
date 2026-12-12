export async function prepareProfilePhoto(file: File): Promise<string> {
  if (
    file.size > 12 * 1024 * 1024 ||
    !["image/jpeg", "image/png", "image/webp"].includes(file.type)
  ) {
    throw new Error("Choose a JPG, PNG, or WebP photo up to 12 MB.");
  }
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const size = Math.min(image.naturalWidth, image.naturalHeight);
    if (!size) throw new Error();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 288;
    const context = canvas.getContext("2d");
    if (!context) throw new Error();
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, 288, 288);
    context.drawImage(
      image,
      (image.naturalWidth - size) / 2,
      (image.naturalHeight - size) / 2,
      size,
      size,
      0,
      0,
      288,
      288,
    );
    return canvas.toDataURL("image/jpeg", 0.8);
  } catch {
    throw new Error(
      "This photo could not be opened. Try another JPG, PNG, or WebP.",
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
