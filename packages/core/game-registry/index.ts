import type {GameDefinition} from '../../shared-types/games';
import {environment} from '../firebase';
import manifest from './manifest.json';
// Metadata is validated at build time; game modules never initialize Firebase.
export const games:readonly GameDefinition[]=Object.freeze((manifest as GameDefinition[]).filter(game=>!game.developmentOnly||environment.environment!=='production'));
