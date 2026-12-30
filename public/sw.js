// Never persist a staff response or attendance evidence.
self.addEventListener('fetch',event=>{
 if(event.request.mode==='navigate')event.respondWith(fetch(event.request).catch(()=>new Response('Connect to the server to open Dripzy.',{headers:{'content-type':'text/plain'}})))
})
