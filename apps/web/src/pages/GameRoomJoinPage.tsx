import {useState,type FormEvent} from 'react';
import {Link,useLocation,useNavigate,useParams,useSearchParams} from 'react-router';
import {Alert,Button,Card,LinkButton,LoadingState} from '../../../../packages/design-system';
import {authError} from '../../../../packages/core/auth';
import {joinGameRoom} from '../../../../packages/core/game-sessions';
import {games} from '../../../../packages/core/game-registry';
import {useAuth} from '../app/AuthProvider';
import {useAccountAccess} from '../app/useAccountAccess';

export function GameRoomJoinPage(){
 const {gameId=''}=useParams();const [params]=useSearchParams();const location=useLocation();const navigate=useNavigate();const auth=useAuth();const {access,error:accessError,loading:accessLoading}=useAccountAccess();
 const [busy,setBusy]=useState(false);const [error,setError]=useState('');const game=games.find(item=>item.id===gameId);const inviteCode=params.get('inviteCode')||'';const validCode=/^[A-Fa-f0-9]{32}$/.test(inviteCode);
 async function submit(event:FormEvent){event.preventDefault();if(!game||!validCode||busy)return;setBusy(true);setError('');try{const room=await joinGameRoom(inviteCode,game.id);navigate(`/sessions/${room.sessionId}`);}catch(e){setError(authError(e));}finally{setBusy(false);}}
 if(!game)return <section className="page"><h1>اللعبة غير متاحة</h1><Alert tone="error">رابط الدعوة لا يحدد لعبة مسجلة في لعبون.</Alert><div className="actions"><LinkButton to="/games">مشاهدة الألعاب</LinkButton></div></section>;
 if(!validCode)return <section className="page"><div className="page-heading"><p className="eyebrow">{game.defaultName}</p><h1>رابط الدعوة غير صالح</h1></div><Alert tone="error">افتح رابط QR أو الرابط الذي أرسله صاحب الغرفة كاملًا.</Alert><div className="actions"><LinkButton to={`/games/${game.id}`}>تفاصيل اللعبة</LinkButton></div></section>;
 if(auth.status==='loading')return <section className="page"><LoadingState label="جارٍ التحقق من حسابك…"/></section>;
 if(auth.status==='guest'){
  const continueTo=`${location.pathname}${location.search}`;const signIn=`/auth?continue=${encodeURIComponent(continueTo)}`;
  return <section className="page auth-page"><div className="page-heading"><p className="eyebrow">دعوة خاصة باللعبة</p><h1>انضم إلى غرفة {game.defaultName}</h1><p>سجّل الدخول لمتابعة الدعوة. لا تحتاج إلى اشتراك مستقل للانضمام إلى غرفة المضيف.</p></div><Card><LinkButton to={signIn}>تسجيل الدخول أو إنشاء حساب</LinkButton></Card><div className="actions"><Link to={`/games/${game.id}`} className="inline-link">تفاصيل اللعبة</Link></div></section>;
 }
 if(auth.status!=='authenticated')return <section className="page"><h1>تعذر التحقق من الحساب</h1><Alert tone="error">{auth.message||'سجّل الدخول مجددًا لفتح الدعوة.'}</Alert><LinkButton to={`/auth?continue=${encodeURIComponent(`${location.pathname}${location.search}`)}`}>تسجيل الدخول</LinkButton></section>;
 if(accessLoading)return <section className="page"><LoadingState label="جارٍ التحقق من الحساب…"/></section>;
 if(accessError||!access)return <section className="page"><h1>تعذر التحقق من الحساب</h1><Alert tone="error">{accessError||'تعذر التحقق من صلاحيات الحساب.'}</Alert></section>;
 if(access.role==='super-admin')return <section className="page"><h1>الدعوة مخصصة لحساب لاعب</h1><p>استخدم حساب لاعب للانضمام إلى غرفة.</p><LinkButton to="/admin">لوحة الإدارة</LinkButton></section>;
 return <section className="page auth-page"><div className="page-heading"><p className="eyebrow">دعوة خاصة باللعبة</p><h1>انضم إلى غرفة {game.defaultName}</h1><p>تأكد من أن هذه اللعبة هي التي دعاك إليها المضيف. لا تحتاج إلى اشتراك خاص للمشاركة في غرفته.</p></div><Card><form className="stack" onSubmit={submit}>{error&&<Alert tone="error">{error}</Alert>}<Button busy={busy} type="submit">{busy?'جارٍ الانضمام…':'الانضمام إلى الغرفة'}</Button></form></Card><div className="actions"><LinkButton to={`/games/${game.id}`} variant="quiet">تفاصيل اللعبة</LinkButton><LinkButton to="/my-games" variant="quiet">ألعابي</LinkButton></div></section>;
}
