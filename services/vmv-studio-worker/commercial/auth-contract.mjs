// Adapter for the separate commercial identity provider. getClaims must
// cryptographically verify JWT signatures; isSessionActive must check server
// state and revocation. Do not substitute decoded JWT data or legacy tokens.
export async function verifyCommercialBearer({authorization,getClaims,isSessionActive,issuer,audience,allowedClients,requiredScope}){
 if(typeof authorization!=="string"||authorization.length>16000||!/^Bearer [A-Za-z0-9._~-]+$/.test(authorization)||typeof getClaims!=="function"||typeof isSessionActive!=="function"||!issuer||!audience||!Array.isArray(allowedClients)||!allowedClients.length||!requiredScope)throw Error("authentication_required");
 const token=authorization.slice(7),c=await getClaims(token);
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 if(!c||c.iss!==issuer||!(Array.isArray(c.aud)?c.aud:[c.aud]).includes(audience)||!uuid.test(c.sub||"")||!uuid.test(c.session_id||"")||!allowedClients.includes(c.client_id)||!Number.isFinite(c.exp)||c.exp<=Date.now()/1000||!(typeof c.scope==="string"&&c.scope.split(/\s+/).includes(requiredScope)))throw Error("invalid_token");
 if(!await isSessionActive(c.sub,c.session_id,c.client_id))throw Error("session_revoked");
 return {sub:c.sub,clientId:c.client_id,sessionId:c.session_id,verified:true};
}
