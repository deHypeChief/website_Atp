/**
 * Stock photos for the public pages, shown in black and white so they sit behind ATP's own
 * colour photos rather than compete with them. All are free to use under the Unsplash
 * licence (https://unsplash.com/license); `page` is the photo's Unsplash page where it was
 * noted, and the id finds it otherwise (images.unsplash.com/<id>).
 *
 * To swap one, change its id to another Unsplash photo id, or replace the entry with
 * ATP's own picture.
 */
const unsplash = (id, w) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=75`;
const WIDTHS = [640, 1024, 1600, 2200];

const photo = (id, page, alt, position = "center") => ({
  page: page ? `https://unsplash.com/photos/${page}` : "",
  alt,
  position,
  src: unsplash(id, 1600),
  srcSet: WIDTHS.map(w => `${unsplash(id, w)} ${w}w`).join(", "),
});

export const STOCK = {
  shadowServe: photo("photo-1548920168-70d61248a912", "", "A player serving, seen from above, her long shadow across the court", "50% 30%"),
  clayServe: photo("photo-1554068865-24cecd4e34b8", "", "A player tossing the ball to serve, seen from above, with shadows across the court", "50% 45%"),
  readyPosition: photo("photo-1545151414-8a948e1ea54f", "", "A player waiting for the return, seen from above", "30% 40%"),
  serveReady: photo("photo-1545809074-59472b3f5ecc", "", "A player bouncing the ball before a serve", "50% 55%"),
  courtRest: photo("photo-1667437428331-41d647833bd2", "a-man-playing-tennis-A0qneIKiQ4c", "A young player resting on the court with his racket", "50% 30%"),
  netAndBalls: photo("photo-1645006862823-698a4688fea2", "a-black-and-white-photo-of-a-tennis-court-WGkwbpaWUJE", "Practice balls scattered across a court by the net", "50% 60%"),
  racketsAtNet: photo("photo-1732109769472-822b9a32c5de", "a-black-and-white-photo-of-a-tennis-racket-and-ball-kqTgtEUNMPI", "Two rackets and a ball at the net, beside a pair of court shoes", "50% 60%"),
  ballOnRacket: photo("photo-1665010614655-df361f8bdc21", "a-tennis-ball-on-a-racket-qo1sY0o6DNM", "A ball resting on a racket on the court lines", "50% 50%"),
  lyingOnCourt: photo("photo-1505748407-2ad5f4c22d35", "grayscale-photo-of-athlete-lying-down-on-court-BO8s2QCX3YM", "A player lying on the court in the sun after a session", "50% 40%"),
  racketShadow: photo("photo-1591994222226-3127b100ed70", "person-holding-blue-and-white-tennis-racket-NHE3K1ZbFgE", "A racket and its shadow over the court lines", "50% 40%"),
};
