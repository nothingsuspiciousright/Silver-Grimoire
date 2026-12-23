// Only narrative provider requests and their private upstream bridge use this
// dispatcher. Keep the native Fetch implementation and wire contract unchanged.
// Connection establishment, explicit cancellation and real network errors remain.
import {Agent} from 'undici';

export class UnboundedResponseAgent extends Agent {
 dispatch(options,handler){
  // Override per-dispatch values as well as the defaults: Fetch may supply its
  // own 300-second limits rather than relying on Agent constructor settings.
  return super.dispatch({...options,headersTimeout:0,bodyTimeout:0},handler);
 }
}
const dispatcher=new UnboundedResponseAgent({headersTimeout:0,bodyTimeout:0});
export function waitForProvider(url,options={}){
 return fetch(url,{...options,dispatcher});
}
