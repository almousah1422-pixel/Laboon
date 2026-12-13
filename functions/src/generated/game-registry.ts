// Generated from packages/core/game-registry/manifest.json. Do not edit.
import type {GameDefinition} from '../../../packages/shared-types/games.js' with {"resolution-mode":"import"};
export const gameRegistry:readonly GameDefinition[]=[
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
  }
];
