import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

export async function readPortrait(avatar) {
  if (!avatar?.file) return null;
  try {
    let input = sharp(fileURLToPath(new URL(avatar.file, import.meta.url))).autoOrient();
    if (avatar.crop) {
      const { data, info } = await input.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      input = sharp(data, { raw: info }).extract(avatar.crop);
    }
    const image = await input.resize(720, 720, { fit: 'cover', withoutEnlargement: true })
      .webp({ lossless: true }).toBuffer();
    return `data:image/webp;base64,${image.toString('base64')}`;
  } catch (error) {
    if (!error.message.startsWith('Input file is missing:')) throw error;
    console.warn(`No portrait found at ${avatar.file}. Using the initials tile.`);
    return null;
  }
}
