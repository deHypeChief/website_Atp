/**
 * Splits a title into the lines it is set on. Editors can break lines themselves with a
 * newline; otherwise the words are shared between two lines, the second one softer.
 */
export function titleLines(text){
  const parts=String(text??"").split("\n").map(line=>line.trim()).filter(Boolean);
  if(parts.length!==1)return parts;
  const words=parts[0].split(/\s+/);
  if(words.length<2)return parts;
  // Three words read best as one, then two ("Earned / on court.").
  const cut=words.length===3?1:Math.ceil(words.length/2);
  return [words.slice(0,cut).join(" "),words.slice(cut).join(" ")];
}
