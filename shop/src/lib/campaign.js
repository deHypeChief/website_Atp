import kit1 from '../assets/campaign/kit-1.jpg'
import kit5 from '../assets/campaign/kit-5.jpg'

// Stand-in campaign photos until ATP's own shoot is ready. All are free to use under the
// Unsplash licence (https://unsplash.com/license); `page` is each photo's Unsplash page.
// To replace one, change the id to another Unsplash photo id, or set `src` to your own image.
const unsplash = (id, w) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=78`

const photo = (id, page, alt, position = 'center') => ({
  page: `https://unsplash.com/photos/${page}`,
  alt,
  position,
  src: w => unsplash(id, w),
  srcSet: sizes => sizes.map(w => `${unsplash(id, w)} ${w}w`).join(', '),
})

// ATP's own kit shoot (the same photos as the main site).
const own = (src, alt, position = 'center') => ({ page: '', alt, position, src: () => src, srcSet: () => undefined })

/** ATP's outfits film, served from the same storage as the main site. */

const P = {
  tracksuitCourt: photo('photo-1797034959286-53938f419aae', 'person-in-brown-and-orange-tracksuit-r-AYiNu7F24', 'A player in an orange tracksuit holding a basketball on a blue court', 'center 20%'),
  kitForehand: own(kit5, 'An ATP player in the black ATP kit and visor shaping a forehand', '48% 30%'),
  kitPair: own(kit1, 'Two ATP players in the black ATP tennis kit on court', 'center 30%'),
  truck: photo('photo-1783379794529-361c9225b3d5', 'models-in-patterned-tracksuits-posing-on-a-flatbed-truck-tD0vMTw0tTg', 'Two models in patterned tracksuits on a flatbed truck', 'center 30%'),
  jerseyBall: photo('photo-1792667467483-9fb13b64fc1a', 'woman-in-soccer-jersey-with-ball-SR0NdeZN-Hc', 'A woman in a green football jersey crouching over a ball', 'center 25%'),
  jerseyLine: photo('photo-1791396293864-06ccd87215c6', 'person-in-jersey-sitting-on-bench-n6ITizly4bU', 'A player on a bench under a line of green and white jerseys', 'center 40%'),
  hoops: photo('photo-1646832929116-796b9a8a7757', 'a-man-holding-a-basketball-on-a-basketball-court-EA2f0Safrq4', 'A man with a basketball on an outdoor court', 'center 30%'),
  racket: photo('photo-1665010614655-df361f8bdc21', 'a-tennis-ball-on-a-racket-qo1sY0o6DNM', 'A tennis ball resting on a racket on a dark court', 'center 50%'),
  blueJerseys: photo('photo-1768492263368-46acc6804f14', 'three-men-in-blue-jerseys-on-a-soccer-field-qgtcsVWTokQ', 'Three friends in blue football jerseys on a pitch at night', 'center 30%'),
  sprinter: photo('photo-1726195221775-e1d394a19f02', 'a-black-and-white-photo-of-a-woman-holding-a-frisbee-oZN4mUoME14', 'An athlete in the set position, black and white', 'center 35%'),
  sportShades: photo('photo-1797679613362-7a44f211815c', 'white-sports-sunglasses-and-fedora-Pg-cRxN9yrY', 'Sports sunglasses with gold lenses on a black surface', '74% 50%'),
  benchPlayer: photo('photo-1790725567940-b5c0018cdfd7', 'woman-in-tennis-attire-on-bench-dfPe_-6AQ9E', 'A player in white tennis kit on a green bench with her racket', 'center 35%'),
  courtRest: photo('photo-1667437428331-41d647833bd2', 'a-man-playing-tennis-A0qneIKiQ4c', 'A young player resting on a green court with his racket', 'center 30%'),
  racketBall: photo('photo-1736178476845-7996039f0850', 'a-tennis-racket-and-a-tennis-ball-on-a-court-eDJhXu7lZ6Y', 'A tennis racket and ball on a court', 'center 45%'),
  greenJacket: photo('photo-1783379799768-316c3d02af09', 'woman-with-afro-hair-wearing-green-patterned-jacket-OIiHQ6ZKdWk', 'A woman in a green patterned track jacket', '18% 30%'),
  // Lookbook: street and sport looks (free Unsplash photos) until ATP adds its own.
  lkJersey: photo('photo-1711925842622-ea8d87129ea1', 'a-man-wearing-a-black-hat-and-a-black-shirt-u3JKayKiSiA', 'A man in a black bucket hat and a black football jersey', 'center 30%'),
  lkCourtStripe: photo('photo-1592764893532-48eab59bb548', 'woman-in-black-and-white-stripe-shirt-and-blue-denim-shorts-standing-on-basketball-court-UAo-7QEJHEc', 'A woman in a striped track top and denim shorts on a court', 'center 12%'),
  lkCamo: photo('photo-1778501138238-ba4274919673', 'man-in-camouflage-jacket-and-baseball-cap-NiATmgn9raU', 'A man in a camouflage jacket and cap', 'center 30%'),
  lkRedShades: photo('photo-1765146488120-d48760858b5c', 'a-woman-with-braided-hair-wearing-sunglasses-and-a-jersey-Xx9NAFWomNE', 'A woman with braids in red sunglasses and an oversized jersey', 'center 30%'),
  lkOcean97: photo('photo-1785426983806-5ed483f153c9', 'man-in-prototype-97-jersey-stands-by-the-ocean-04qs-wFKt_Q', 'A man in a number 97 jersey looking out to sea', 'center 35%'),
  lkNet: photo('photo-1592764893697-45ba609fcd1f', 'woman-in-blue-denim-jacket-and-blue-denim-shorts-standing-beside-white-net-during-daytime-l7ssXGT_qGg', 'A woman in denim standing by a tennis net', 'center 35%'),
  lkPitchTee: photo('photo-1763740350607-4bdde7db691c', 'young-man-wearing-a-detroit-michigan-t-shirt-outdoors-ukxbX6XMs5w', 'A young man in a graphic tee by a floodlit pitch', 'center 30%'),
  lkDuo: photo('photo-1765146488719-c33cdd056b53', 'two-smiling-women-holding-hands-outdoors-uGJkCtrQ_E4', 'Two friends in jerseys and sunglasses holding hands', 'center 30%'),
  lkUniform: photo('photo-1783378991689-af835c4d991f', 'young-man-and-woman-posing-in-matching-uniforms-opqtsWkjVTw', 'Two friends in matching dark tracksuits', 'center 35%'),
  lkCarHood: photo('photo-1712876610596-60817d54ddd9', 'a-girl-sitting-on-the-hood-of-a-car-talking-on-a-cell-phone-c8IAWcL81Bk', 'A girl in a yellow football jersey on the bonnet of a car', 'center 35%'),
  lkHoodie: photo('photo-1637185766875-b64f2c6fff57', 'a-man-standing-in-front-of-a-wooden-wall-wearing-a-black-hoodie-m0UERdYO7_M', 'A man in a black graphic hoodie against a wooden wall', 'center 30%'),
  lkRacketSky: photo('photo-1569597970236-f8049275c661', 'woman-holding-tennis-racket-pce7-zAVPvM', 'A woman holding a tennis racket against the sky', 'center 30%'),
  lkDunk: photo('photo-1620743698514-c66c9a6c767f', 'man-in-white-shirt-and-blue-shorts-playing-basketball-S0ODKdIPnvY', 'A basketball player with locs leaping with the ball, in white kit and blue shorts', 'center 30%'),
  lkLagos: photo('photo-1783379592851-33780509548e', 'young-people-in-patterned-tracksuits-in-lagos-nigeria-bCkybtGkSe0', 'Friends in patterned tracksuits in Lagos', 'center 30%'),
  lkStudio: photo('photo-1791337159093-b804c7838775', 'man-in-tracksuit-inside-studio-enclosure-CFA_baUUg2w', 'A man in a colourful tracksuit under a bright light', 'center 40%'),
  lkQuad: photo('photo-1764012248540-7f208bad897f', 'group-of-friends-on-an-atv-at-sunset-6vUAmVksBdQ', 'Friends in jerseys on a quad bike at sunset', 'center 40%'),
  lkDirtBike: photo('photo-1775333999628-6c491ab92894', 'man-in-red-hoodie-sits-on-dirt-bike-outside-1OvdqhEjDQE', 'A man in a red hoodie on a dirt bike', 'center 35%'),
  lkHoops: photo('photo-1583052628620-9f4990c5ad1e', 'man-in-black-tank-top-and-shorts-holding-basketball-Lund2ffbcUM', 'A player in a black vest dribbling on an outdoor court', 'center 40%'),
  lkYellow: photo('photo-1631902112544-2271267abb73', 'a-woman-in-a-yellow-jacket-and-sunglasses-WcwCGMETMaM', 'A woman in a yellow puffer jacket and sunglasses', 'center 30%'),
  // The vendor portal: street style by Prince Akachi (@princearkman), shown in black and white.
  vendor: photo('photo-1532332248682-206cc786359f', 'man-standing-near-clear-glass-building-and-tree-during-daytime-7j9jNQxXUCU', 'A man in a shearling jacket, beanie and round dark glasses', 'center 22%'),
  lkMaroon: photo('photo-1793877903722-c5bebadebffa', 'basketball-player-in-maroon-jersey-C9vKgT5zGm4', 'A basketball player in a maroon jersey on an indoor court', 'center 30%'),
}

export const CAMPAIGN = {
  // Each hero slide is two photos side by side.
  hero: [[P.tracksuitCourt, P.truck], [P.jerseyBall, P.jerseyLine], [P.benchPlayer, P.courtRest], [P.kitForehand, P.hoops]],
  apparel: P.greenJacket,
  equipment: P.racket,
  accessories: P.sportShades,
  all: P.blueJerseys,
  looks: [P.lkJersey, P.lkCourtStripe, P.lkCamo, P.lkRedShades, P.lkOcean97, P.lkNet, P.lkPitchTee, P.lkDuo],
  // The lookbook page: the home page's eight first, then the rest.
  lookbook: [P.lkJersey, P.lkCourtStripe, P.lkCamo, P.lkRedShades, P.lkOcean97, P.lkNet, P.lkPitchTee, P.lkDuo, P.lkUniform, P.lkCarHood, P.lkHoodie, P.lkRacketSky, P.lkDunk, P.lkLagos, P.lkStudio, P.lkQuad, P.lkDirtBike, P.lkHoops, P.lkYellow, P.lkMaroon],
  shop: P.racketBall,
  court: P.sprinter,
  vendor: P.vendor,
  // The vendor portal's crossfading pictures (in black and white): the kinds of things vendors
  // sell through the shop, each with its label for the caption.
  vendorSlides: [
    { photo: P.kitForehand, kind: 'Equipment' },
    { photo: P.lkRedShades, kind: 'Accessories' },
    { photo: P.lkOcean97, kind: 'Jerseys' },
    { photo: P.lkUniform, kind: 'Outfits' },
    { photo: P.racket, kind: 'Equipment' },
    { photo: P.sportShades, kind: 'Accessories' },
    { photo: P.jerseyBall, kind: 'Jerseys' },
    { photo: P.vendor, kind: 'Outfits' },
    { photo: P.lkRacketSky, kind: 'Equipment' },
    { photo: P.kitPair, kind: 'Outfits' },
  ],
  // The shop's sign-in and join pages (in colour): what people buy here, with a label for the caption.
  accountSlides: [
    { photo: P.tracksuitCourt, kind: 'New in' },
    { photo: P.benchPlayer, kind: 'Court wear' },
    { photo: P.lkCourtStripe, kind: 'Street' },
    { photo: P.racketBall, kind: 'Equipment' },
    { photo: P.lkDuo, kind: 'Jerseys' },
    { photo: P.greenJacket, kind: 'Outerwear' },
    { photo: P.sportShades, kind: 'Accessories' },
    { photo: P.lkLagos, kind: 'Tracksuits' },
    { photo: P.lkNet, kind: 'Court wear' },
    { photo: P.lkYellow, kind: 'Street' },
  ],
}
