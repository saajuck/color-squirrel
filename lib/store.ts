import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Project, StoredImage } from "./model";
import type { NeutralPoint } from "./white-balance";

interface Schema extends DBSchema {
  projects: { key: string; value: Project };
  images: { key: string; value: StoredImage; indexes: { byProject: string } };
}

export type Store = ReturnType<typeof createStore>;

/** Persistance IndexedDB. Seule couche qui touche au stockage ; tout le reste manipule des objets purs. */
export function createStore(dbName: string) {
  let dbPromise: Promise<IDBPDatabase<Schema>> | null = null;

  function db() {
    dbPromise ??= openDB<Schema>(dbName, 1, {
      upgrade(database) {
        database.createObjectStore("projects", { keyPath: "id" });
        const images = database.createObjectStore("images", { keyPath: "id" });
        images.createIndex("byProject", "projectId");
      },
    });
    return dbPromise;
  }

  return {
    async listProjects(): Promise<Project[]> {
      const all = await (await db()).getAll("projects");
      return all.sort((a, b) => b.updatedAt - a.updatedAt);
    },

    async getProject(id: string): Promise<Project | undefined> {
      return (await db()).get("projects", id);
    },

    /** Enregistre le projet en mettant à jour `updatedAt`, et renvoie la version enregistrée. */
    async saveProject(project: Project, now = Date.now()): Promise<Project> {
      const saved = { ...project, updatedAt: now };
      await (await db()).put("projects", saved);
      return saved;
    },

    /** Supprime le projet et toutes ses images. */
    async deleteProject(id: string): Promise<void> {
      const tx = (await db()).transaction(["projects", "images"], "readwrite");
      const imageKeys = await tx.objectStore("images").index("byProject").getAllKeys(id);
      await Promise.all([
        tx.objectStore("projects").delete(id),
        ...imageKeys.map((key) => tx.objectStore("images").delete(key)),
        tx.done,
      ]);
    },

    async putImage(image: StoredImage): Promise<void> {
      await (await db()).put("images", image);
    },

    async getImage(id: string): Promise<StoredImage | undefined> {
      return (await db()).get("images", id);
    },

    /** Pose ou retire (null) le point neutre d'une image ; sans effet si l'image n'existe plus. */
    async setImageNeutral(id: string, neutral: NeutralPoint | null): Promise<void> {
      const tx = (await db()).transaction("images", "readwrite");
      const image = await tx.store.get(id);
      if (image) {
        const next: StoredImage = { ...image };
        if (neutral) next.neutral = neutral;
        else delete next.neutral;
        await tx.store.put(next);
      }
      await tx.done;
    },

    async listImages(projectId: string): Promise<StoredImage[]> {
      return (await db()).getAllFromIndex("images", "byProject", projectId);
    },

    async deleteImage(id: string): Promise<void> {
      await (await db()).delete("images", id);
    },
  };
}

export const store = createStore("color-squirrel");
