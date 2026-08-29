import {
  DeleteObjectsCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

const requiredR2EnvironmentVariables = [
  "R2_ACCOUNT_ID",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET_NAME",
] as const;

let r2Client: S3Client | undefined;

export function getMissingEnvironmentVariables(): string[] {
  return requiredR2EnvironmentVariables.filter((name) => !process.env[name] || process.env[name]?.trim() === "");
}

export function isPhotoStorageConfigured(): boolean {
  const missing = getMissingEnvironmentVariables();
  if (missing.length > 0) {
    console.warn(`[PhotoStorage] R2 is not fully configured. Missing environment variables: ${missing.join(", ")}`);
    return false;
  }
  return true;
}

function getR2Client(): S3Client {
  const missing = getMissingEnvironmentVariables();
  if (missing.length > 0) {
    throw new Error(`Photo storage is not configured. Missing: ${missing.join(", ")}`);
  }

  if (!r2Client) {
    r2Client = new S3Client({
      region: "auto",
      endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID!,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
      },
    });
  }

  return r2Client;
}

function getBucketName(): string {
  if (!process.env.R2_BUCKET_NAME) {
    throw new Error("Photo storage is not configured. Missing: R2_BUCKET_NAME");
  }
  return process.env.R2_BUCKET_NAME;
}

export async function uploadPhotoObject(
  storageKey: string,
  body: Buffer,
  contentType: string,
): Promise<void> {
  await getR2Client().send(
    new PutObjectCommand({
      Bucket: getBucketName(),
      Key: storageKey,
      Body: body,
      ContentLength: body.byteLength,
      ContentType: contentType,
      CacheControl: "private, no-store",
    }),
  );
}

export async function getPhotoObject(storageKey: string) {
  return getR2Client().send(
    new GetObjectCommand({
      Bucket: getBucketName(),
      Key: storageKey,
    }),
  );
}

export async function deletePhotoObjects(storageKeys: string[]): Promise<void> {
  if (storageKeys.length === 0) return;

  await getR2Client().send(
    new DeleteObjectsCommand({
      Bucket: getBucketName(),
      Delete: {
        Objects: storageKeys.map((Key) => ({ Key })),
        Quiet: true,
      },
    }),
  );
}
