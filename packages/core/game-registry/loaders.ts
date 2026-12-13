// Generated from manifest.json. Do not edit.
import type {ComponentType} from 'react';
import type {GameModuleProps} from '../../shared-types/games';
type Loader=()=>Promise<{default:ComponentType<GameModuleProps>}>;
export const playModules:Record<string,Loader>={"al-taghia":()=>import("../../games/al-taghia/play")};
export const adminModules:Record<string,Loader>={"al-taghia":()=>import("../../games/al-taghia/admin")};
