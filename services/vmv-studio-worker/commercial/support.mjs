const categories=["technical_failure","major_mismatch","billing","publication","account","other"];
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validateTicket(input){
 if(!input||input.confirmed!==true||!categories.includes(input.category)||!uuid.test(input.requestId||""))throw Error("ticket_confirmation_required");
 if(input.jobId!=null&&!uuid.test(input.jobId))throw Error("invalid_job");
 const subject=typeof input.subject==="string"?input.subject.trim():"",message=typeof input.message==="string"?input.message.trim():"";
 if(subject.length<5||subject.length>140||message.length<10||message.length>3000)throw Error("invalid_ticket");
 // Minimize common credential leaks; this is not a complete secret detector.
 if(/-----BEGIN .*PRIVATE KEY-----|\bBearer\s+\S+|\b(?:sk_live_|sk_test_|pdl_live_|pdl_sdbx_)[a-z0-9_-]+/i.test(subject+" "+message))throw Error("remove_sensitive_credentials");
 return {requestId:input.requestId,category:input.category,jobId:input.jobId??null,subject,message};
}
