// Stand-in campaign photos until ATP's own shoot is ready. All are free to use under the
// Unsplash licence (https://unsplash.com/license); each entry links to its Unsplash page.
// To replace one, change `id` to another Unsplash photo id, or set `src` to your own image.
const unsplash = (id, w) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=78`

const photo = (id, page, alt, position = 'center') => ({
  page: `https://unsplash.com/photos/${page}`,
  alt,
  position,
  src: w => unsplash(id, w),
  srcSet: sizes => sizes.map(w => `${unsplash(id, w)} ${w}w`).join(', '),
})

export const CAMPAIGN = {
  heroLeft: photo('photo-1783379592851-33780509548e', 'young-people-in-patterned-tracksuits-in-lagos-nigeria-bCkybtGkSe0', 'Two young people in patterned tracksuits in Lagos', 'center 25%'),
  heroRight: photo('photo-1569597970236-f8049275c661', 'woman-holding-tennis-racket-pce7-zAVPvM', 'A woman holding a tennis racket against a blue sky', 'center 30%'),
  apparel: photo('photo-1783378991689-af835c4d991f', 'young-man-and-woman-posing-in-matching-uniforms-opqtsWkjVTw', 'A young man and woman in matching navy outfits', 'center 12%'),
  equipment: photo('photo-1545809074-59472b3f5ecc', 'woman-holding-tennis-ball-and-racket-MLU_X1d3ofQ', 'A player holding a tennis ball and racket on court', 'center 40%'),
  accessories: photo('photo-1765146487752-cd00fe1aaf50', 'woman-with-braids-and-sunglasses-adjusting-eyewear-qGENio9dbhk', 'A woman with braids adjusting her sunglasses', 'center 30%'),
  editorial: photo('photo-1783378991707-6acdd9851274', 'people-posing-on-building-and-rooftop-in-lagos-nigeria-ElG4btBpOTI', 'Friends posing on a rooftop and doorway in Lagos', 'center 40%'),
  court: photo('photo-1720751297094-fd69385d5bda', 'a-man-sitting-on-a-tennis-court-holding-a-tennis-racquet-NGZ0fS3UJG8', 'A man in a cream knit sitting on a tennis court with his racket', 'center 45%'),
  wall: [
    photo('photo-1623193904313-4372c49db04c', 'man-in-black-hoodie-wearing-sunglasses-_2GLsXzyhek', 'Two friends in navy hoodies and sunglasses', 'center 30%'),
    photo('photo-1775249297180-d9b637fe7a14', 'young-man-with-dreadlocks-and-jewelry-poses-K4L-tHqCYnA', 'A young man with dreadlocks against a red wall', 'center 30%'),
    photo('photo-1722625769074-aa0e2b9dcc82', 'a-woman-in-sunglasses-is-kneeling-down-ssq_48Nd2fE', 'A woman in sunglasses crouching in a studio', 'center 40%'),
    photo('photo-1631902112544-2271267abb73', 'a-woman-in-a-yellow-jacket-and-sunglasses-WcwCGMETMaM', 'A woman in a yellow puffer jacket and sunglasses', 'center 30%'),
  ],
}
