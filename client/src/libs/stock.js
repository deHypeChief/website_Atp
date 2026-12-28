/**
 * Stock photos for the public pages, picked to sit with ATP's own shoot: African players,
 * real courts, warm light. All are free to use under the Unsplash licence
 * (https://unsplash.com/license); `page` is the photo's Unsplash page where it was noted,
 * and the id finds it otherwise (images.unsplash.com/<id>).
 *
 * They get the same light grade as ATP's photos (see .clubGrade), so the two blend. To swap
 * one, change its id to another Unsplash photo id, or replace the entry with ATP's own.
 */
const unsplash = (id, w) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=75`;
const WIDTHS = [640, 1024, 1600, 2200];

const photo = (id, page, alt, position = "center", mono = false) => ({
  page: page ? `https://unsplash.com/photos/${page}` : "",
  alt,
  position,
  mono,
  src: unsplash(id, 1600),
  srcSet: WIDTHS.map(w => `${unsplash(id, w)} ${w}w`).join(", "),
});

export const STOCK = {
  // People
  racketFace: photo("photo-1679478122900-490de083e98b", "a-woman-holding-a-tennis-racquet-in-front-of-her-face-qx_C6x0wbbc", "A young player looking through the strings of her racket", "80% 55%"),
  braidsGrip: photo("photo-1766149776275-db2b6e3bb54a", "woman-holding-a-tennis-racket-with-blue-strings-5IQ0IVJ7w18", "A player with long braids holding her racket behind her back", "50% 40%"),
  courtSide: photo("photo-1720751297094-fd69385d5bda", "a-man-sitting-on-a-tennis-court-holding-a-tennis-racquet-NGZ0fS3UJG8", "A player in a track jacket sitting against the net with his racket", "70% 45%"),
  coachAtNet: photo("photo-1634840542403-1a9b1067aaa0", "a-man-and-a-woman-playing-tennis-on-a-tennis-court-oDlLU_1hZwM", "A coach at the net feeding balls to a player", "60% 50%"),
  claySetUp: photo("photo-1646343253545-9171464ce425", "a-person-holding-a-tennis-racket-on-a-tennis-court-RjCo6j0BkU8", "A player setting up to serve on a clay court", "60% 50%"),
  atTheNet: photo("photo-1591100463799-a9ef12226ba4", "person-in-black-shorts-holding-green-tennis-racket-i1R-2i0kYKg", "A player waiting at the net with racket and ball", "50% 45%"),
  juniorsBench: photo("photo-1587683437362-da7775ffc532", "person-in-black-and-white-nike-sneakers-holding-blue-and-white-tennis-racket-RNiK93wcz-U", "Young players on a bench with their rackets", "50% 50%"),
  courtRest: photo("photo-1667437428331-41d647833bd2", "a-man-playing-tennis-A0qneIKiQ4c", "A young player resting on the court with his racket", "50% 30%"),
  // Courts and kit, in black and white for texture
  clayServe: photo("photo-1554068865-24cecd4e34b8", "", "A player tossing the ball to serve, seen from above, with shadows across the court", "50% 45%", true),
  netAndBalls: photo("photo-1645006862823-698a4688fea2", "a-black-and-white-photo-of-a-tennis-court-WGkwbpaWUJE", "Practice balls scattered across a court by the net", "50% 60%", true),
  racketsAtNet: photo("photo-1732109769472-822b9a32c5de", "a-black-and-white-photo-of-a-tennis-racket-and-ball-kqTgtEUNMPI", "Two rackets and a ball at the net, beside a pair of court shoes", "50% 60%", true),
  ballOnRacket: photo("photo-1665010614655-df361f8bdc21", "a-tennis-ball-on-a-racket-qo1sY0o6DNM", "A ball resting on a racket on the court lines", "50% 50%", true),
  racketShadow: photo("photo-1591994222226-3127b100ed70", "person-holding-blue-and-white-tennis-racket-NHE3K1ZbFgE", "A racket and its shadow over the court lines", "50% 40%", true),
};
