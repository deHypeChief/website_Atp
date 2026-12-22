/**
 * The facts a vendor can add to an item, shown as icons on the product page.
 * `for` lists the item types each fact suits (vendors see those first); `options` makes it a choice.
 * The server accepts any key made of letters, so a new fact only needs adding here.
 */
export const DETAILS = [
  { key: 'brand', label: 'Brand', icon: 'solar:tag-linear', for: ['*'] },
  { key: 'model', label: 'Model', icon: 'solar:hashtag-linear', for: ['Rackets', 'Shoes', 'Balls', 'Strings'] },
  { key: 'material', label: 'Material', icon: 'solar:layers-linear', for: ['Apparel', 'Shoes', 'Bags', 'Accessories', 'Strings', 'Rackets'] },
  { key: 'fit', label: 'Fit', icon: 'solar:t-shirt-linear', for: ['Apparel', 'Shoes'], options: ['Slim', 'Regular', 'Relaxed', 'Oversized'] },
  { key: 'sleeve', label: 'Sleeve', icon: 'solar:hanger-linear', for: ['Apparel'], options: ['Sleeveless', 'Short sleeve', 'Long sleeve'] },
  { key: 'neckline', label: 'Neck', icon: 'solar:hanger-linear', for: ['Apparel'], options: ['Crew', 'V-neck', 'Polo', 'Hooded', 'Zip'] },
  { key: 'gender', label: 'For', icon: 'solar:users-group-rounded-linear', for: ['Apparel', 'Shoes', 'Bags', 'Accessories'], options: ['Men', 'Women', 'Unisex', 'Kids'] },
  { key: 'weight', label: 'Weight', icon: 'solar:scale-linear', for: ['Rackets', 'Bags', 'Other gear'] },
  { key: 'headSize', label: 'Head size', icon: 'solar:tennis-2-linear', for: ['Rackets'] },
  { key: 'gripSize', label: 'Grip size', icon: 'solar:hand-linear', for: ['Rackets'], options: ['G0', 'G1', 'G2', 'G3', 'G4', 'G5'] },
  { key: 'stringPattern', label: 'String pattern', icon: 'solar:widget-linear', for: ['Rackets'] },
  { key: 'balance', label: 'Balance', icon: 'solar:ruler-angular-linear', for: ['Rackets'], options: ['Head light', 'Even', 'Head heavy'] },
  { key: 'gauge', label: 'Gauge', icon: 'solar:ruler-linear', for: ['Strings'] },
  { key: 'surface', label: 'Court', icon: 'solar:map-point-linear', for: ['Shoes', 'Balls'], options: ['All court', 'Hard court', 'Clay', 'Grass'] },
  { key: 'packSize', label: 'Pack', icon: 'solar:box-linear', for: ['Balls', 'Strings', 'Accessories'] },
  { key: 'level', label: 'Level', icon: 'solar:ranking-linear', for: ['Rackets', 'Shoes', 'Balls'], options: ['Beginner', 'Intermediate', 'Advanced', 'All levels'] },
  { key: 'capacity', label: 'Holds', icon: 'solar:backpack-linear', for: ['Bags'] },
  { key: 'colourway', label: 'Colourway', icon: 'solar:palette-linear', for: ['Apparel', 'Shoes', 'Bags', 'Accessories'] },
  { key: 'care', label: 'Care', icon: 'solar:washing-machine-linear', for: ['Apparel', 'Bags'] },
  { key: 'madeIn', label: 'Made in', icon: 'solar:globus-linear', for: ['*'] },
  { key: 'other', label: 'Other', icon: 'solar:stars-linear', for: ['*'], custom: true },
]

export const detailInfo = key => DETAILS.find(d => d.key === key) || DETAILS.at(-1)
export const detailsFor = category => DETAILS.filter(d => d.for.includes('*') || d.for.includes(category))
