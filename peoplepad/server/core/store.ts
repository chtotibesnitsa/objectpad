/**
 * Storage contract. Documents live in named collections with two optional unique keys (u1, u2), two filter keys
 * (k1, k2) and one sortable number (n1). Blobs live in a private bucket (source photos) and a public one (published media).
 */
export interface Keys { u1?: string | null; u2?: string | null; k1?: string | null; k2?: string | null; n1?: number | null }
export interface Query { k1?: string; k2?: string; u1?: string; u2?: string; order?: 'n1.desc' | 'n1.asc'; limit?: number; offset?: number; minN1?: number }
export type Bucket = 'private' | 'public';
export interface Blob { bytes: Uint8Array; contentType: string }

export interface Store {
  get<T>(coll: string, id: string): Promise<T | null>;
  /** Upsert. Throws ApiError('CONFLICT') when a unique key belongs to another document. */
  set(coll: string, id: string, doc: unknown, keys?: Keys): Promise<void>;
  /** Insert only. Returns false when the id or a unique key already exists. */
  create(coll: string, id: string, doc: unknown, keys?: Keys): Promise<boolean>;
  del(coll: string, id: string): Promise<void>;
  list<T>(coll: string, query?: Query): Promise<T[]>;
  count(coll: string, query?: Query): Promise<number>;
  /** Atomic counter in a fixed time window. Returns the count after this call. */
  hit(key: string, windowMs: number): Promise<number>;
  blobPut(bucket: Bucket, key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  blobGet(bucket: Bucket, key: string): Promise<Blob | null>;
  blobDel(bucket: Bucket, key: string): Promise<void>;
  /** Public URL of a blob in the public bucket. */
  publicUrl(key: string): string;
}
