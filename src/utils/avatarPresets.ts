// Retratos prontos em src/imagens/ — bundled no build via import.meta.glob, então
// basta adicionar uma imagem nessa pasta para ela aparecer como predefinido na galeria.
export interface AvatarPreset {
  id: string;
  label: string;
  url: string;
}

const modules = import.meta.glob('/src/imagens/*.{jpg,jpeg,png,webp}', {
  eager: true,
  import: 'default',
}) as Record<string, string>;

function labelFromFilename(path: string): string {
  const filename = path.split('/').pop() ?? path;
  const base = filename.replace(/\.[^.]+$/, '');
  const afterPortrait = base.replace(/^.*portrait_/i, '');
  const noIndex = afterPortrait.replace(/-\d+$/, '');
  let words = noIndex.replace(/_+/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (words.length > 6) words = words.slice(0, 6);
  if (words.length > 1 && words[words.length - 1].length <= 2) words = words.slice(0, -1);
  const text = words.join(' ') || filename;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export const AVATAR_PRESETS: AvatarPreset[] = Object.entries(modules)
  .map(([path, url]) => ({ id: path, label: labelFromFilename(path), url }))
  .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
