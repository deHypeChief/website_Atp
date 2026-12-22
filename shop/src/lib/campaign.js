import kit1 from '../assets/campaign/kit-1.jpg'
import kit4 from '../assets/campaign/kit-4.jpg'
import kit2 from '../assets/campaign/kit-2.jpg'
import kit3 from '../assets/campaign/kit-3.jpg'
import kit5 from '../assets/campaign/kit-5.jpg'
import kit6 from '../assets/campaign/kit-6.jpg'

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
export const ATP_FILM = 'https://pub-461b8fda01464aa68816f519aa0a1fbd.r2.dev/ATP%20outfits%20%281%29.mp4'

const P = {
  kitWhite: own(kit4, 'An ATP player in the white ATP tennis dress and visor on court', 'center 30%'),
  kitTee: own(kit6, 'An ATP player smiling on court in the white ATP tee and cap', 'center 22%'),
  kitForehand: own(kit5, 'An ATP player in the black ATP kit and visor shaping a forehand', '48% 30%'),
  kitGroup: own(kit2, 'Three ATP players in black and white ATP kit at the net', 'center 30%'),
  kitCap: own(kit3, 'An ATP player in the white ATP tee and cap bouncing a ball', 'center 25%'),
  kitPair: own(kit1, 'Two ATP players in the black ATP tennis kit on court', 'center 30%'),
  truck: photo('photo-1783379794529-361c9225b3d5', 'models-in-patterned-tracksuits-posing-on-a-flatbed-truck-tD0vMTw0tTg', 'Two models in patterned tracksuits on a flatbed truck', 'center 30%'),
  jerseyBall: photo('photo-1792667467483-9fb13b64fc1a', 'woman-in-soccer-jersey-with-ball-SR0NdeZN-Hc', 'A woman in a green football jersey crouching over a ball', 'center 25%'),
  jerseyLine: photo('photo-1791396293864-06ccd87215c6', 'person-in-jersey-sitting-on-bench-n6ITizly4bU', 'A player on a bench under a line of green and white jerseys', 'center 40%'),
  hoops: photo('photo-1646832929116-796b9a8a7757', 'a-man-holding-a-basketball-on-a-basketball-court-EA2f0Safrq4', 'A man with a basketball on an outdoor court', 'center 30%'),
  lagosGreen: photo('photo-1783378991755-32a345d437e6', 'woman-in-green-tracksuit-tutu-child-in-lagos-ix-R7ZdVsqM', 'A woman in a green tracksuit and tutu with a child in Lagos', 'center 40%'),
  racket: photo('photo-1665010614655-df361f8bdc21', 'a-tennis-ball-on-a-racket-qo1sY0o6DNM', 'A tennis ball resting on a racket on a dark court', 'center 50%'),
  pendant: photo('photo-1797405852794-3ecc6ad55129', 'person-wearing-gold-tooth-pendant-necklace-cSb-YnFLByM', 'A gold chain and tooth pendant over a green football jersey', 'center 35%'),
  blueJerseys: photo('photo-1768492263368-46acc6804f14', 'three-men-in-blue-jerseys-on-a-soccer-field-qgtcsVWTokQ', 'Three friends in blue football jerseys on a pitch at night', 'center 30%'),
  sprinter: photo('photo-1726195221775-e1d394a19f02', 'a-black-and-white-photo-of-a-woman-holding-a-frisbee-oZN4mUoME14', 'An athlete in the set position, black and white', 'center 35%'),
  hoopCoat: photo('photo-1549400452-4c81d4652ac0', 'woman-in-black-coat-taking-pose-in-front-of-basketball-hoop-during-daytime-_-E10Wdk7PQ', 'A woman in a long black coat under a basketball hoop', 'center 30%'),
  gym: photo('photo-1722925541321-f52d45b29c17', 'a-black-and-white-photo-of-a-row-of-gym-equipment-gnJqUTCPzzg', 'A rack of dumbbells, black and white', 'center 50%'),
  serve: photo('photo-1761156896762-2ef13f932004', 'hand-holding-tennis-racket-hitting-yellow-ball-a1RmtGY9GCg', 'A hand raising a racket to a tennis ball against blue sky', 'center 50%'),
  sportShades: photo('photo-1797679613362-7a44f211815c', 'white-sports-sunglasses-and-fedora-Pg-cRxN9yrY', 'Sports sunglasses with gold lenses on a black surface', '74% 50%'),
  benchPlayer: photo('photo-1790725567940-b5c0018cdfd7', 'woman-in-tennis-attire-on-bench-dfPe_-6AQ9E', 'A player in white tennis kit on a green bench with her racket', 'center 35%'),
  courtRest: photo('photo-1667437428331-41d647833bd2', 'a-man-playing-tennis-A0qneIKiQ4c', 'A young player resting on a green court with his racket', 'center 30%'),
  racketBall: photo('photo-1736178476845-7996039f0850', 'a-tennis-racket-and-a-tennis-ball-on-a-court-eDJhXu7lZ6Y', 'A tennis racket and ball on a court', 'center 45%'),
  greenJacket: photo('photo-1783379799768-316c3d02af09', 'woman-with-afro-hair-wearing-green-patterned-jacket-OIiHQ6ZKdWk', 'A woman in a green patterned track jacket', '18% 30%'),
}

export const CAMPAIGN = {
  // Each hero slide is two photos side by side.
  hero: [[P.kitTee, P.truck], [P.jerseyBall, P.jerseyLine], [P.benchPlayer, P.courtRest], [P.kitForehand, P.hoops]],
  apparel: P.greenJacket,
  equipment: P.racket,
  accessories: P.sportShades,
  all: P.blueJerseys,
  filmPoster: P.kitPair,
  looks: [P.sprinter, P.hoopCoat, P.kitWhite, P.kitCap, P.lagosGreen, P.gym, P.serve, P.kitGroup],
  // The lookbook page: the whole shoot, ATP's own kit photos first.
  lookbook: [P.kitWhite, P.sprinter, P.kitTee, P.jerseyBall, P.kitGroup, P.hoopCoat, P.kitCap, P.lagosGreen, P.benchPlayer, P.truck, P.kitForehand, P.serve, P.jerseyLine, P.kitPair, P.gym, P.courtRest, P.hoops, P.greenJacket, P.blueJerseys, P.pendant],
  shop: P.racketBall,
  court: P.sprinter,
}
