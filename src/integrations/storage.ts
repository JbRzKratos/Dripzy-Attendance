/**
 * Private object storage provider contract.
 * Supports Cloudflare R2 (10 GB free, $0 egress) and Supabase Storage private buckets.
 * Uploads and signed read URLs are ALWAYS issued server-side.
 */
export type StorageProviderId = "cloudflare-r2" | "supabase-storage";

export interface StorageObjectRef {
  provider: StorageProviderId;
  bucket: string;
  objectKey: string;
  contentType: string;
  sizeBytes: number;
}

export interface PrivateStorageContract {
  readonly provider: StorageProviderId;
  readonly isPrivate: true;
  uploadObject(
    bucket: string,
    key: string,
    bytes: Uint8Array,
    contentType: string,
  ): Promise<StorageObjectRef>;
  createSignedReadUrl(
    bucket: string,
    key: string,
    expiresSeconds: number,
  ): Promise<string>;
}
