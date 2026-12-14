// Test-only Firebase boundary. This file is outside the publication allowlist.
export const initializeApp = config => config;
export class GoogleAuthProvider {setCustomParameters() {}}
export function getAuth() {
  const role = window.__planviewScenario;
  return {currentUser: role==='signed-out' ? null : {
    uid:'fixture-'+role, displayName:'Browser test', email:'fixture@example.test',
    getIdToken:async ()=>'test-session'
  }};
}
export function onAuthStateChanged(auth, notify) {
  queueMicrotask(()=>notify(auth.currentUser));
}
export async function signInWithPopup() {throw Error('Interactive login is not used in CI');}
export async function signInWithEmailAndPassword() {throw Error('Interactive login is not used in CI');}
export async function signOut(auth) {auth.currentUser=null;}
