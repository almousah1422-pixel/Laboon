type Props={src?:string|null;alt:string;loading?:'eager'|'lazy'};
export function GameCover({src,alt,loading='lazy'}:Props){
  return src
    ? <img className="game-cover" src={src} alt={alt} loading={loading}/>
    : <div className="game-cover game-cover--placeholder" role="img" aria-label={`غلاف ${alt}`}><img src="/brand/laboon-symbol.png" alt=""/><span>{alt}</span></div>;
}
