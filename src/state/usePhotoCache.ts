import { create } from "zustand";
import { allPhotos, deletePhoto, putPhoto } from "../lib/photos";

/*
 * Photos are read out of IndexedDB once at boot and held in memory. Twenty-five
 * faces re-rendering on every attendance tap cannot each await a transaction.
 */

type PhotoCache = {
  photos: Record<string, string>;
  loaded: boolean;
  loadAll: () => Promise<void>;
  save: (id: string, dataUrl: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
};

export const usePhotoCache = create<PhotoCache>((set) => ({
  photos: {},
  loaded: false,

  loadAll: async () => {
    try {
      const photos = await allPhotos();
      set({ photos, loaded: true });
    } catch {
      // A browser with IndexedDB blocked still runs; it just shows initials.
      set({ loaded: true });
    }
  },

  save: async (id, dataUrl) => {
    set((s) => ({ photos: { ...s.photos, [id]: dataUrl } }));
    await putPhoto(id, dataUrl);
  },

  remove: async (id) => {
    set((s) => {
      const photos = { ...s.photos };
      delete photos[id];
      return { photos };
    });
    await deletePhoto(id).catch(() => {});
  },
}));

export function usePhoto(photoId: string | null): string | null {
  return usePhotoCache((s) => (photoId ? (s.photos[photoId] ?? null) : null));
}
