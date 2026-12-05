import type { ProviderImageAttachment } from "../../providers/core/types";

/** Maximum number of images accepted in one provider message. */
export const MAX_IMAGES_PER_MESSAGE = 4;

/** Maximum decoded size of one image attachment (10 MiB). */
export const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;

/** Maximum decoded size of all images in one message (20 MiB). */
export const MAX_TOTAL_IMAGE_SIZE_BYTES = 20 * 1024 * 1024;

const IMAGE_SIGNATURES: Record<ProviderImageAttachment["mimeType"], (bytes: Buffer) => boolean> = {
  "image/jpeg": (bytes) =>
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff,
  "image/png": (bytes) =>
    bytes.length >= 8 &&
    bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  "image/webp": (bytes) =>
    bytes.length >= 12 &&
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP",
  "image/gif": (bytes) => {
    if (bytes.length < 6) return false;
    const header = bytes.toString("ascii", 0, 6);
    return header === "GIF87a" || header === "GIF89a";
  },
};

function decodeBase64(data: string): Buffer {
  if (!data || data.length % 4 !== 0) {
    throw new Error("Image data must be a non-empty Base64 string.");
  }

  // Accept standard Base64 only; data URLs and whitespace are intentionally rejected.
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(data)) {
    throw new Error("Image data contains invalid Base64 characters or padding.");
  }

  const decoded = Buffer.from(data, "base64");
  if (decoded.length === 0 || decoded.toString("base64") !== data) {
    throw new Error("Image data is not valid canonical Base64.");
  }

  return decoded;
}

/**
 * Validates normalized image attachments before they are passed to a provider.
 * Returns the total decoded byte count when every attachment is valid.
 */
export function validateImageAttachments(
  attachments: readonly ProviderImageAttachment[],
): number {
  if (attachments.length > MAX_IMAGES_PER_MESSAGE) {
    throw new Error(`A message can contain at most ${MAX_IMAGES_PER_MESSAGE} images.`);
  }

  let totalBytes = 0;

  for (const attachment of attachments) {
    if (!attachment || attachment.type !== "image") {
      throw new Error("Unsupported attachment type.");
    }

    const signatureValidator = IMAGE_SIGNATURES[attachment.mimeType];
    if (!signatureValidator) {
      throw new Error("Unsupported image format. Use JPEG, PNG, WebP, or GIF.");
    }

    const bytes = decodeBase64(attachment.data);

    if (bytes.length > MAX_IMAGE_SIZE_BYTES) {
      throw new Error("Each image must be 10 MiB or smaller.");
    }

    if (!signatureValidator(bytes)) {
      throw new Error("The image content does not match its declared file format.");
    }

    totalBytes += bytes.length;
    if (totalBytes > MAX_TOTAL_IMAGE_SIZE_BYTES) {
      throw new Error("The combined image size in one message cannot exceed 20 MiB.");
    }
  }

  return totalBytes;
}
