export interface StoredMedia {
  id: string;
  url: string;
  path: string;
  thumbnailUrl: string;
  thumbnailPath: string;
}

export interface StoredThumbnail {
  thumbnailUrl: string;
  thumbnailPath: string;
}

export interface MediaStorage {
  storePhoto(input: { id?: string; filename: string; contentType: string; data: Buffer }): Promise<StoredMedia>;
  thumbnailPath(id: string): string;
  thumbnailUrl(id: string): string;
  hasThumbnail(id: string): Promise<boolean>;
  storeThumbnail(id: string, data: Buffer, contentType?: string): Promise<StoredThumbnail>;
  resolveUrl(idOrPath: string): string;
  delete(idOrPath: string): Promise<void>;
}
