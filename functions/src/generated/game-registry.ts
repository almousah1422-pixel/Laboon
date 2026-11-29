// Generated from packages/core/game-registry/manifest.json. Do not edit.
import type {GameDefinition} from '../../../packages/shared-types/games.js' with {"resolution-mode":"import"};
export const gameRegistry:readonly GameDefinition[]=[
  {
    "id": "secret-hitler",
    "defaultName": "هتلر السري",
    "version": "1.2.0",
    "playPath": "/play/secret-hitler",
    "adminPath": "/admin/games/secret-hitler/content",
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
