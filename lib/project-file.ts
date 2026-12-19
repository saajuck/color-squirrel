import type { ImageOrigin, MoodboardItem, Project, StoredImage } from "./model";
import { newId } from "./project-ops";
import { parseNeutralPoint } from "./white-balance";

export const FILE_FORMAT = "color-squirrel/project";
export const FILE_VERSION = 1;

type FileImage = Omit<StoredImage, "blob" | "projectId"> & { mimeType: string; base64: string };

type ProjectFile = {
  format: typeof FILE_FORMAT;
  version: typeof FILE_VERSION;
  exportedAt: number;
  project: Project;
  images: FileImage[];
};

export class ProjectFileError extends Error {}

/** Fichier de sauvegarde d'un projet : JSON, images incluses en base64. */
export async function serializeProject(project: Project, images: StoredImage[], now = Date.now()): Promise<string> {
  const file: ProjectFile = {
    format: FILE_FORMAT,
    version: FILE_VERSION,
    exportedAt: now,
    project,
    images: await Promise.all(
      images.map(async (image) => ({
        id: image.id,
        width: image.width,
        height: image.height,
        origin: image.origin,
        sourceUrl: image.sourceUrl,
        createdAt: image.createdAt,
        neutral: image.neutral,
        mimeType: image.blob.type,
        base64: bytesToBase64(new Uint8Array(await image.blob.arrayBuffer())),
      })),
    ),
  };
  return JSON.stringify(file);
}

/**
 * Lit un fichier de sauvegarde. Le projet importé reçoit de nouveaux identifiants (projet et images),
 * pour qu'un import n'écrase jamais un projet existant, même réimporté deux fois.
 */
export function parseProjectFile(text: string, now = Date.now()): { project: Project; images: StoredImage[] } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ProjectFileError("Ce fichier n'est pas du JSON valide.");
  }
  const file = raw as Partial<ProjectFile>;
  if (!isObject(file) || file.format !== FILE_FORMAT) {
    throw new ProjectFileError("Ce fichier n'est pas un projet Color Squirrel.");
  }
  if (file.version !== FILE_VERSION) {
    throw new ProjectFileError(`Version de fichier non prise en charge : ${String(file.version)}.`);
  }
  assertProject(file.project);
  if (!Array.isArray(file.images)) throw new ProjectFileError("Fichier incomplet : liste d'images absente.");

  const projectId = newId();
  const imageIds = new Map<string, string>();
  const images = file.images.map((image): StoredImage => {
    if (!isObject(image) || typeof image.id !== "string" || typeof image.base64 !== "string") {
      throw new ProjectFileError("Fichier incomplet : une image est mal formée.");
    }
    const id = newId();
    imageIds.set(image.id, id);
    return {
      id,
      projectId,
      blob: new Blob([base64ToBytes(image.base64)], { type: image.mimeType }),
      width: image.width,
      height: image.height,
      origin: image.origin as ImageOrigin,
      sourceUrl: image.sourceUrl,
      createdAt: image.createdAt,
      neutral: parseNeutralPoint(image.neutral),
    };
  });

  const project: Project = {
    ...file.project,
    id: projectId,
    updatedAt: now,
    moodboard: {
      items: file.project.moodboard.items.flatMap((item): MoodboardItem[] => {
        if (item.kind !== "image") return [item];
        const imageId = imageIds.get(item.imageId);
        return imageId ? [{ ...item, imageId }] : [];
      }),
    },
  };
  return { project, images };
}

export function exportFileName(project: Project): string {
  const slug = project.name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
  return `${slug || "projet"}.color-squirrel.json`;
}

function assertProject(value: unknown): asserts value is Project {
  const p = value as Partial<Project>;
  const ok =
    isObject(p) &&
    typeof p.name === "string" &&
    Array.isArray(p.tabs) &&
    p.tabs.every(
      (tab) =>
        isObject(tab) &&
        typeof tab.id === "string" &&
        typeof tab.name === "string" &&
        Array.isArray(tab.swatches) &&
        Array.isArray(tab.imageIds) &&
        tab.swatches.every((s) => isObject(s) && isObject(s.color) && typeof s.color.r === "number"),
    ) &&
    isObject(p.moodboard) &&
    Array.isArray(p.moodboard.items);
  if (!ok) throw new ProjectFileError("Fichier incomplet : le projet est mal formé.");
}

function isObject(value: unknown): value is Record<string, unknown> & object {
  return typeof value === "object" && value !== null;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
