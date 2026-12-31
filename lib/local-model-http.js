// A rejected loopback HTTP response is not a completed body. Release it
// immediately, rather than retaining a live connection until the deadline.
// Never wait for cancellation (which can itself stall), or replace the
// original HTTP failure/status with a cleanup error.
export function discardLocalResponse(response){
 try{void response?.body?.cancel().catch(()=>{})}catch{}
}
