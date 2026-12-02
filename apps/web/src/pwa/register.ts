/** Register once, without taking over or reloading a running game. */
export function registerPwa(){
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  void navigator.serviceWorker.register('/sw.js', {scope:'/', updateViaCache:'none'})
    .then(registration => {
      const check = () => { if(navigator.onLine) void registration.update().catch(()=>{}); };
      check();
      document.addEventListener('visibilitychange', () => {if(document.visibilityState==='visible') check();});
      window.addEventListener('online',check);
      // Download an update while open; normal worker lifecycle defers activation
      // until every tab/app using the previous worker has closed.
    })
    .catch(error => console.warn('تعذّر تجهيز التطبيق للتثبيت.',error));
}
