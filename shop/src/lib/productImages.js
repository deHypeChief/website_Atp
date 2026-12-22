// Products without a photo (or with a broken one) show the club crest instead of a stock image.
// Old sample paths (/products/...) and local development addresses count as no photo.
export const hasPhoto = source => Boolean(source) && !/^https?:\/\/localhost(?::\d+)?(?:\/|$)/i.test(source) && !/^\/?products\//.test(source)
