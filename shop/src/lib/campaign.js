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

const P = {
  tracksuitCourt: photo('photo-1797034959286-53938f419aae', 'person-in-brown-and-orange-tracksuit-r-AYiNu7F24', 'A player in an orange tracksuit holding a basketball on a blue court', 'center 30%'),
  truck: photo('photo-1783379794529-361c9225b3d5', 'models-in-patterned-tracksuits-posing-on-a-flatbed-truck-tD0vMTw0tTg', 'Two models in patterned tracksuits on a flatbed truck', 'center 30%'),
  jerseyBall: photo('photo-1792667467483-9fb13b64fc1a', 'woman-in-soccer-jersey-with-ball-SR0NdeZN-Hc', 'A woman in a green football jersey crouching over a ball', 'center 25%'),
  jerseyLine: photo('photo-1791396293864-06ccd87215c6', 'person-in-jersey-sitting-on-bench-n6ITizly4bU', 'A player on a bench under a line of green and white jerseys', 'center 40%'),
  blueSit: photo('photo-1765152333316-317375dc220b', 'a-man-sits-looking-down-against-a-blue-background-fm5BFF3Owvo', 'A man in a black vest sitting against a blue wall', 'center 30%'),
  blueStand: photo('photo-1765152333955-cdb6d82ebfe6', 'man-in-black-tank-top-and-shorts-on-blue-background-bXwaYUDF1z8', 'A man in a black vest and cap against a blue wall', 'center 25%'),
  pole: photo('photo-1784040951221-7d5db1c277e3', 'stylish-woman-with-basketball-leans-on-pole-on-court-Fig9WJZsGec', 'A woman with a basketball leaning on a pole beside a court', 'center 30%'),
  hoops: photo('photo-1646832929116-796b9a8a7757', 'a-man-holding-a-basketball-on-a-basketball-court-EA2f0Safrq4', 'A man with a basketball on an outdoor court', 'center 30%'),
  lagosGreen: photo('photo-1783378991755-32a345d437e6', 'woman-in-green-tracksuit-tutu-child-in-lagos-ix-R7ZdVsqM', 'A woman in a green tracksuit and tutu with a child in Lagos', 'center 40%'),
  racket: photo('photo-1665010614655-df361f8bdc21', 'a-tennis-ball-on-a-racket-qo1sY0o6DNM', 'A tennis ball resting on a racket on a dark court', 'center 50%'),
  pendant: photo('photo-1797405852794-3ecc6ad55129', 'person-wearing-gold-tooth-pendant-necklace-cSb-YnFLByM', 'A gold chain and tooth pendant over a green football jersey', 'center 35%'),
  blueJerseys: photo('photo-1768492263368-46acc6804f14', 'three-men-in-blue-jerseys-on-a-soccer-field-qgtcsVWTokQ', 'Three friends in blue football jerseys on a pitch at night', 'center 30%'),
  courtSit: photo('photo-1720751297094-fd69385d5bda', 'a-man-sitting-on-a-tennis-court-holding-a-tennis-racquet-NGZ0fS3UJG8', 'A player in a cream track top sitting on a tennis court with his racket', 'center 45%'),
  sprinter: photo('photo-1726195221775-e1d394a19f02', 'a-black-and-white-photo-of-a-woman-holding-a-frisbee-oZN4mUoME14', 'An athlete in the set position, black and white', 'center 35%'),
  hoopCoat: photo('photo-1549400452-4c81d4652ac0', 'woman-in-black-coat-taking-pose-in-front-of-basketball-hoop-during-daytime-_-E10Wdk7PQ', 'A woman in a long black coat under a basketball hoop', 'center 30%'),
  blueBend: photo('photo-1765152332677-e7a6886c4f7b', 'man-in-black-tank-top-and-shorts-bends-over-V_GCacVGYFA', 'A man in a black vest bending forward against a blue wall', 'center 30%'),
  tennisBalls: photo('photo-1569597795164-572e58711351', 'woman-closing-both-eyes-p06H1MV4zMY', 'A woman lying on a court between two tennis balls', 'center 40%'),
  gym: photo('photo-1722925541321-f52d45b29c17', 'a-black-and-white-photo-of-a-row-of-gym-equipment-gnJqUTCPzzg', 'A rack of dumbbells, black and white', 'center 50%'),
  serve: photo('photo-1761156896762-2ef13f932004', 'hand-holding-tennis-racket-hitting-yellow-ball-a1RmtGY9GCg', 'A hand raising a racket to a tennis ball against blue sky', 'center 50%'),
  chainNet: photo('photo-1763663809960-876caa86256c', 'an-old-basketball-hoop-with-a-chain-net-ULaQcVAh_wQ', 'An old basketball hoop with a chain net', 'center 40%'),
  lightBeam: photo('photo-1611952053688-d5eb9d2f6200', 'airplane-in-grayscale-photography-during-daytime-_bEBAb6eVZ8', 'A beam of light cutting through the dark', 'center 30%'),
  greenJacket: photo('photo-1783379799768-316c3d02af09', 'woman-with-afro-hair-wearing-green-patterned-jacket-OIiHQ6ZKdWk', 'A woman in a green patterned track jacket', '18% 30%'),
  onTheRim: photo('photo-1536081250400-c64be4c97659', 'woman-sitting-on-basketball-hoop-holding-basketball-at-daytime-to5c0vh5FSQ', 'A woman sitting on a basketball hoop with a ball', 'center 40%'),
}

export const CAMPAIGN = {
  // Each hero slide is two photos side by side.
  hero: [[P.tracksuitCourt, P.truck], [P.jerseyBall, P.jerseyLine], [P.blueSit, P.blueStand], [P.pole, P.hoops]],
  apparel: P.greenJacket,
  equipment: P.racket,
  accessories: P.pendant,
  all: P.blueJerseys,
  story: P.courtSit,
  looks: [P.sprinter, P.hoopCoat, P.blueBend, P.tennisBalls, P.lagosGreen, P.gym, P.serve, P.onTheRim],
  join: P.lightBeam,
  shop: P.chainNet,
  court: P.sprinter,
}
