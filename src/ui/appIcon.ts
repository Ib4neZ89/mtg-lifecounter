import type { AppIconPref } from '../model/storage';

/** Icon sets in public/: the default set lies at the root, the others in icons/<id>/ with their own manifest. */
export const APP_ICONS: { id: AppIconPref; dir: string; manifest: string }[] = [
  { id: 'default', dir: './', manifest: './manifest.webmanifest' },
  { id: 'classic', dir: './icons/classic/', manifest: './manifest-classic.webmanifest' },
];

export function appIconPreview(id: AppIconPref): string {
  return `${APP_ICONS.find((i) => i.id === id)!.dir}icon-192.png`;
}

/**
 * Points favicon, Apple touch icon and web manifest at the chosen set. A web app cannot change the icon of an
 * existing home-screen shortcut; the choice applies to the browser tab and to the next "add to home screen".
 */
export function applyAppIcon(id: AppIconPref, doc: Document = document): void {
  const set = APP_ICONS.find((i) => i.id === id) ?? APP_ICONS[0]!;
  doc.querySelectorAll<HTMLLinkElement>('link[rel="icon"]').forEach((l) => {
    const size = l.getAttribute('sizes') === '64x64' ? 64 : 32;
    l.href = `${set.dir}favicon-${size}.png`;
  });
  const apple = doc.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
  if (apple) apple.href = `${set.dir}apple-touch-icon.png`;
  const manifest = doc.querySelector<HTMLLinkElement>('link[rel="manifest"]');
  if (manifest) manifest.href = set.manifest;
}
