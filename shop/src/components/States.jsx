/** Loading and error states shared by the product pages. */
export function GridSkeleton({ count = 4 }) { return <div className="Grid" aria-busy="true" aria-label="Loading products">{Array.from({ length: count }, (_, i) => <div className="Card Skeleton" key={i}><i /><b /><b /></div>)}</div> }
export function Problem({ message, retry }) { return <div className="Problem" role="alert"><h3>The shop couldn&apos;t load its products.</h3><p>{message} Check your connection, then try again.</p><button className="Btn Ghost" onClick={retry}>Try again</button></div> }
