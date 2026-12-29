/**
 * Shrinks a photo in the browser before upload: the full picture to at most 2400px on its long
 * side and a 720px thumbnail for grids. Phone and camera photos are often 6–12 MB; this keeps
 * uploads quick on mobile data and the website light. EXIF rotation is applied, and the
 * re-encode drops the rest of the EXIF data (location included) from what gets published.
 */
export type ResizedPhoto = { full: Blob, thumb: Blob, width: number, height: number, name: string }

async function draw(bitmap: ImageBitmap, max: number, quality: number) {
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
  const width = Math.max(1, Math.round(bitmap.width * scale))
  const height = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('This browser cannot prepare photos')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, 0, 0, width, height)
  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', quality))
  if (!blob) throw new Error('This photo could not be prepared')
  return { blob, width, height }
}

export async function resizePhoto(file: File): Promise<ResizedPhoto> {
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  } catch {
    throw new Error('Not a photo this browser can open (use JPG, PNG or WebP)')
  }
  try {
    const full = await draw(bitmap, 2400, 0.86)
    const thumb = await draw(bitmap, 720, 0.8)
    const name = file.name.replace(/\.[^.]+$/, '') + '.jpg'
    return { full: full.blob, thumb: thumb.blob, width: full.width, height: full.height, name }
  } finally {
    bitmap.close()
  }
}
