/**
 * The facts about an item, shown as icons on the product page.
 *
 * Plain names and an example for each, so any vendor knows what to write. `for` lists the item
 * types a fact suits; `options` makes it a choice. `NEEDED` says which facts every item of a type
 * must have: the vendor's form shows those straight away and won't send until they're filled.
 * The server accepts any key made of letters, so a new fact only needs adding here.
 */
export const DETAILS = [
  { key: 'brand', label: 'Brand', icon: 'solar:tag-linear', example: 'e.g. Wilson, Nike, or your own label', for: ['*'] },
  { key: 'model', label: 'Model name', icon: 'solar:clipboard-text-linear', example: 'e.g. Pro Staff 97, Air Zoom Vapor', for: ['Rackets', 'Shoes', 'Balls', 'Strings'] },
  { key: 'material', label: 'Made of', icon: 'solar:layers-linear', example: 'e.g. 100% cotton, leather, graphite', for: ['Apparel', 'Shoes', 'Bags', 'Accessories', 'Strings', 'Rackets'] },
  { key: 'fit', label: 'Fit', icon: 'solar:t-shirt-linear', for: ['Apparel', 'Shoes'], options: ['Slim', 'Regular', 'Relaxed', 'Oversized'] },
  { key: 'sleeve', label: 'Sleeves', icon: 'solar:hanger-linear', for: ['Apparel'], options: ['No sleeves', 'Short sleeves', 'Long sleeves'] },
  { key: 'neckline', label: 'Neck', icon: 'solar:hanger-2-linear', for: ['Apparel'], options: ['Round neck', 'V-neck', 'Polo collar', 'Hood', 'Zip'] },
  { key: 'gender', label: 'Who it’s for', icon: 'solar:users-group-rounded-linear', for: ['Apparel', 'Shoes', 'Bags', 'Accessories'], options: ['Men', 'Women', 'Everyone', 'Kids'] },
  { key: 'weight', label: 'Weight', icon: 'solar:weigher-linear', example: 'e.g. 300 g', for: ['Rackets', 'Bags', 'Other gear'] },
  { key: 'headSize', label: 'Racket head size', icon: 'solar:tennis-2-linear', example: 'Printed on the frame, e.g. 100 sq in', for: ['Rackets'] },
  { key: 'gripSize', label: 'Grip size', icon: 'solar:hand-linear', example: 'Printed at the bottom of the handle', for: ['Rackets'], options: ['G0', 'G1', 'G2', 'G3', 'G4', 'G5'] },
  { key: 'stringPattern', label: 'String pattern', icon: 'solar:hashtag-square-linear', example: 'Printed on the frame, e.g. 16x19', for: ['Rackets'] },
  { key: 'balance', label: 'Balance', icon: 'solar:ruler-angular-linear', for: ['Rackets'], options: ['Head light', 'Even', 'Head heavy'] },
  { key: 'gauge', label: 'String thickness', icon: 'solar:ruler-linear', example: 'On the packet, e.g. 1.25 mm or 17', for: ['Strings'] },
  { key: 'surface', label: 'Court', icon: 'solar:map-point-linear', for: ['Shoes', 'Balls'], options: ['Any court', 'Hard court', 'Clay', 'Grass'] },
  { key: 'packSize', label: 'In the pack', icon: 'solar:box-linear', example: 'e.g. 3 balls, 1 set, 2 pairs', for: ['Balls', 'Strings', 'Accessories'] },
  { key: 'level', label: 'Player level', icon: 'solar:medal-ribbon-linear', for: ['Rackets', 'Shoes', 'Balls'], options: ['Beginner', 'Intermediate', 'Advanced', 'All levels'] },
  { key: 'capacity', label: 'What it holds', icon: 'solar:backpack-linear', example: 'e.g. 3 rackets and shoes', for: ['Bags'] },
  { key: 'colourway', label: 'Colour name', icon: 'solar:palette-linear', example: 'e.g. Triple black', for: ['Apparel', 'Shoes', 'Bags', 'Accessories'] },
  { key: 'care', label: 'Washing', icon: 'solar:washing-machine-linear', example: 'e.g. Machine wash cold', for: ['Apparel', 'Bags'] },
  { key: 'madeIn', label: 'Made in', icon: 'solar:flag-linear', example: 'e.g. Nigeria', for: ['*'] },
  { key: 'other', label: 'Something else', icon: 'solar:stars-linear', example: 'What it is, then the detail', for: ['*'], custom: true },
]

/** The facts every item of each type must have. */
export const NEEDED = {
  Rackets: ['brand', 'model', 'weight', 'headSize', 'gripSize', 'level'],
  Strings: ['brand', 'model', 'gauge', 'packSize'],
  Balls: ['brand', 'model', 'packSize', 'surface'],
  Shoes: ['brand', 'model', 'gender', 'surface'],
  Apparel: ['brand', 'material', 'fit', 'sleeve', 'gender'],
  Bags: ['brand', 'material', 'capacity'],
  Accessories: ['brand', 'material', 'packSize'],
  'Other gear': ['brand', 'weight'],
}

export const detailInfo = key => DETAILS.find(d => d.key === key) || DETAILS.at(-1)
export const detailsFor = category => DETAILS.filter(d => d.for.includes('*') || d.for.includes(category))
export const neededFor = category => (NEEDED[category] || ['brand']).map(detailInfo)
