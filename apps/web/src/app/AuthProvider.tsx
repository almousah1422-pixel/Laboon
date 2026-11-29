import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { authController, type AuthState } from '../../../../packages/core/auth';
const Context=createContext<AuthState>({status:'loading',account:null});
export function AuthProvider({children}:{children:ReactNode}){
  const [state,setState]=useState<AuthState>(authController.state);
  useEffect(()=>{const unsubscribe=authController.subscribe(setState);void authController.start();return unsubscribe;},[]);
  return <Context.Provider value={state}>{children}</Context.Provider>;
}
export const useAuth=()=>useContext(Context);
