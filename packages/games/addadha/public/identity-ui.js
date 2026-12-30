// Presentation-only helpers. No game state, requests, timers, or mutations.
const effects=new Set(['double','time','shield','fourth','freeze','steal','hint','extra']);
export function identityIcon(name,extra=''){return `<img class="identity-icon ${extra}" src="/__addadha/identity/${name}.svg" alt="" aria-hidden="true">`}
export function actionCardIcon(card,small=false){return identityIcon(effects.has(card?.effect)?'card-'+card.effect:'cards',small?'card-icon compact':'card-icon')}
export function errorMarks(errors,limit){return Array.from({length:limit},(_,i)=>`<span class="strike-slot ${i<errors?'missed':''}">${i<errors?identityIcon('wrong'):''}</span>`).join('')}
export function heartMarks(hearts){return Array.from({length:3},(_,i)=>identityIcon(i<hearts?'heart':'heart-empty')).join('')}
export function rankMarker(rank){return rank<=3?identityIcon('rank-'+rank):String(rank)}
