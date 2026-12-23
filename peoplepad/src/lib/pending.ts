/**
 * A photo picked on the home page, held while the person signs in and agrees. It lives in memory only: it is never
 * stored, and it is dropped as soon as the scan step has taken it (or the page is closed).
 */
let photo: Blob | null = null;
export const holdPhoto = (file: Blob | null): void => { photo = file; };
export const takePhoto = (): Blob | null => { const p = photo; photo = null; return p; };
export const hasPhoto = (): boolean => photo !== null;
