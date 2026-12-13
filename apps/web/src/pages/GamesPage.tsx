import {useCallback,useEffect,useRef,useState} from 'react';
import {Alert,Badge,Button,Card,EmptyState,LinkButton,LoadingState} from '../../../../packages/design-system';
import {games} from '../../../../packages/core/game-registry';
import {initialPublicGames,listPublicGames} from '../../../../packages/core/game-registry/service';
import {authError} from '../../../../packages/core/auth';
import type {PublicGame} from '../../../../packages/shared-types/games';
import {Navigate} from 'react-router';
import {useSiteContent} from '../app/SiteContentProvider';
import {GameCover} from '../components/GameCover';
export function GamesPage(){
  const {content}=useSiteContent();
  if(content?.hiddenSections.includes('games'))return <Navigate to="/" replace/>;
  return <GamesCatalogue/>;
}
function GamesCatalogue(){
  const initial=useRef(initialPublicGames()).current;
  const [items,setItems]=useState<PublicGame[]>(initial?.items??[]);const [cursor,setCursor]=useState<string|null>(initial?.nextCursor??null);const [busy,setBusy]=useState(!initial);const [loaded,setLoaded]=useState(!!initial);const [error,setError]=useState('');const revision=useRef(0);
  const load=useCallback(async(next?:string)=>{const current=++revision.current;setBusy(true);setError('');try{const page=games.length?await listPublicGames(next):{items:[],nextCursor:null};if(current===revision.current){setItems(old=>next?[...old,...page.items]:page.items);setCursor(page.nextCursor);setLoaded(true);}}catch(e){if(current===revision.current)setError(authError(e));}finally{if(current===revision.current)setBusy(false);}},[]);
  useEffect(()=>{void load();return()=>{revision.current++;};},[load]);
  return <section className="page"><div className="page-heading"><p className="eyebrow">ألعاب لعبون</p><h1>لكل جمعة، لعبة.</h1><p>استكشف الألعاب وتفاصيلها وطرق الاشتراك فيها.</p></div>{error&&<Alert tone="error">{error}<div className="actions"><Button variant="secondary" disabled={busy} onClick={()=>void load()}>إعادة المحاولة</Button></div></Alert>}{busy&&!loaded&&<LoadingState label="جارٍ تحميل الألعاب…"/>}{loaded&&!items.length&&<EmptyState title="نجهّز الألعاب القادمة" action={<LinkButton to="/about" variant="secondary">تعرّف على المنصة</LinkButton>}>لا توجد ألعاب متاحة للعرض حاليًا.</EmptyState>}<div className="subscription-grid">{items.map((game,index)=><Card key={game.id}><GameCover src={game.coverImageUrl||game.imageUrl} alt={game.name} loading={index===0?'eager':'lazy'}/><Badge tone={game.enabled?'success':'neutral'}>{game.enabled?'التشغيل متاح':'التشغيل موقوف حاليًا'}</Badge><h2>{game.name}</h2>{game.description&&<p>{game.description}</p>}<div className="actions"><LinkButton to={`/games/${game.id}`}>تفاصيل اللعبة</LinkButton>{game.purchaseUrl&&<a className="ds-button ds-button--secondary" href={game.purchaseUrl} target="_blank" rel="noopener noreferrer">شراء الاشتراك</a>}</div></Card>)}</div>{cursor&&<Button variant="secondary" busy={busy} onClick={()=>void load(cursor)}>عرض المزيد</Button>}</section>;
}
