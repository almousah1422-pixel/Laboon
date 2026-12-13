import {Component,type ReactNode} from 'react';
import {diagnostic,safeError} from '../../../core/diagnostics';
export class GameErrorBoundary extends Component<{children:ReactNode},{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 componentDidCatch(error:Error){diagnostic('render-error',{operation:'render',...safeError(error)});}
 render(){if(this.state.failed)return <div className="app"><main><p className="notice" role="alert">تعذّر عرض اللعبة. أعد تحميلها لاستعادة حالة المباراة من الخادم. <button className="plain" onClick={()=>{diagnostic('retry-click',{operation:'render'});window.location.reload();}}>إعادة المحاولة</button></p></main></div>;return this.props.children;}
}
