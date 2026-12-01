export interface EnvironmentConfig {
  environment: 'local' | 'development' | 'production';
  deploymentReady?: boolean;
  preventIndexing?: boolean;
  projectId: string;
  firebase: { projectId: string; apiKey: string; authDomain: string; appId: string; storageBucket: string; messagingSenderId?: string };
  functionsRegion: string;
  emulators: boolean;
  localFunctionsPort?: number;
  appCheckSiteKey?: string | null;
  appCheckEnforcement?: boolean;
  accountsEnabled?: boolean;
  explicitAccountLinkingConfirmed?: boolean;
  providers?: { google: boolean; apple: boolean };
}
export interface AccountProfile {
  uid: string; displayName: string; email: string | null; emailVerified: boolean;
  providers: string[]; createdAt: string; sessionExpiresAt: number;
}
export type {GameDefinition} from './games';
