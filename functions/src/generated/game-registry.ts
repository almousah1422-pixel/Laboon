// Generated from packages/core/game-registry/manifest.json. Do not edit.
import type {GameDefinition} from '../../../packages/shared-types/games.js' with {"resolution-mode":"import"};
const definitions:readonly GameDefinition[]=[
  {
    "id": "al-taghia",
    "defaultName": "الطاغية",
    "version": "1.2.0",
    "playPath": "/play/al-taghia",
    "adminPath": "/admin/games/al-taghia/content",
    "type": "multi-device",
    "capabilities": [
      "room",
      "multi-device",
      "shared-screen",
      "secret-roles"
    ],
    "defaultSettings": {
      "sessionMode": "direct",
      "maxMatchMinutes": 240
    },
    "dataRetention": {
      "sessionState": "discard-on-end",
      "results": "discard-on-end"
    }
  },
  {
    "id": "addadha",
    "defaultName": "عدّدها",
    "version": "0.12.3",
    "playPath": "/play/addadha",
    "adminPath": "/admin/games/addadha/content",
    "type": "multi-device",
    "capabilities": [
      "teams",
      "room",
      "multi-device",
      "shared-screen"
    ],
    "defaultSettings": {
      "sessionMode": "direct",
      "maxMatchMinutes": 240
    },
    "dataRetention": {
      "sessionState": "discard-on-end",
      "results": "discard-on-end"
    },
    "developmentOnly": true
  }
];
const project=process.env.GCLOUD_PROJECT;
const development=project==='laboon-dev-dmm-2026'||(project==='demo-laboon-local'&&process.env.FUNCTIONS_EMULATOR==='true');
export const gameRegistry=definitions.filter(game=>!game.developmentOnly||development);
