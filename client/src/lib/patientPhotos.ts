import type { PatientPhoto } from "@shared/schema";

const MAX_SOURCE_PHOTO_SIZE_BYTES = 20 * 1024 * 1024;
const MAX_UPLOAD_PHOTO_SIZE_BYTES = 8 * 1024 * 1024;
const MAX_PHOTO_DIMENSION = 1600;

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();

    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("This image could not be read. Please choose a JPEG, PNG, or WebP photo."));
    };
    image.src = url;
  });
}

function canvasToJpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("The photo could not be prepared for upload."));
      },
      "image/jpeg",
      0.82,
    );
  });
}

export async function preparePatientPhoto(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please choose an image file.");
  }
  if (file.size > MAX_SOURCE_PHOTO_SIZE_BYTES) {
    throw new Error("Please choose a photo smaller than 20 MB.");
  }

  const image = await loadImage(file);
  const scale = Math.min(1, MAX_PHOTO_DIMENSION / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));

  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Your browser could not prepare this photo.");
  }

  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  const photo = await canvasToJpeg(canvas);
  if (photo.size > MAX_UPLOAD_PHOTO_SIZE_BYTES) {
    throw new Error("The prepared photo is still too large. Please choose a smaller image.");
  }
  return photo;
}

export async function uploadPatientPhoto(
  patientId: string,
  file: File,
  capturedAt: string,
): Promise<PatientPhoto> {
  const photo = await preparePatientPhoto(file);
  const response = await fetch(`/api/patients/${patientId}/photos`, {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": photo.type,
      "X-Photo-Date": capturedAt,
    },
    body: photo,
  });

  const contentType = response.headers.get("content-type") || "";
  const responseText = await response.text();

  if (!contentType.includes("application/json")) {
    const receivedHtml = responseText.trimStart().startsWith("<!DOCTYPE") || contentType.includes("text/html");
    if (receivedHtml) {
      throw new Error(
        "The photo API is not running on this server. Restart the development server or redeploy the latest backend.",
      );
    }
    throw new Error(`Photo upload returned an unexpected response (${response.status}).`);
  }

  let body: unknown;
  try {
    body = JSON.parse(responseText);
  } catch {
    throw new Error("Photo upload returned an invalid server response.");
  }

  if (!response.ok) {
    const errorBody = body as { error?: unknown };
    const message = typeof errorBody?.error === "string" ? errorBody.error : response.statusText;
    throw new Error(message || "Photo upload failed");
  }

  return body as PatientPhoto;
}
