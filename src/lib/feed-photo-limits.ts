// Keep each Server Action, including its multipart form fields, below 1 MiB.
export const feedPhotoUploadBytes = 768 * 1024;
export const feedPhotoEdge = 1600;
export const feedPhotoFormats = ["image/jpeg", "image/png", "image/webp"] as const;
