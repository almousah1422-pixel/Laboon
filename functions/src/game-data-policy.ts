import type {GameDataRetention} from '../../packages/shared-types/games.js' with {"resolution-mode":"import"};
// Missing/legacy policies preserve data. Only explicit code-owned policies delete it.
export function gameDataPolicy(value:unknown):GameDataRetention{
 const policy=value&&typeof value==='object'?value as Record<string,unknown>:{};
 return{sessionState:policy.sessionState==='discard-on-end'?'discard-on-end':'retain',results:policy.results==='discard-on-end'?'discard-on-end':'retain'};
}
