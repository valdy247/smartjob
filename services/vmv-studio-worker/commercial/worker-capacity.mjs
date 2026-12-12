export function capacity({activeUsers,videosPerMonth=60,minutes=3,utilization=.7,peakMultiplier=3}){
 for(const n of [activeUsers,videosPerMonth,minutes,utilization,peakMultiplier])if(!Number.isFinite(n)||n<=0)throw Error("invalid_capacity");
 if(utilization>1||peakMultiplier<1)throw Error("invalid_capacity");
 const perDay=activeUsers*videosPerMonth/30;
 return {perDay,normal:Math.ceil(perDay*minutes/(1440*utilization)),peak:Math.ceil(perDay*minutes*peakMultiplier/(1440*utilization))};
}
export function admissionHealth({oldestQueueSeconds,workers,providerAvailable,spentCents,budgetCents,approvedMaxWorkers}){
 if(![oldestQueueSeconds,workers,spentCents,budgetCents,approvedMaxWorkers].every(x=>Number.isFinite(x)&&x>=0)||typeof providerAvailable!=="boolean")return {action:"pause",reason:"unknown_health"};
 if(spentCents>=budgetCents||!providerAvailable)return {action:"pause",reason:"budget_or_provider"};
 if(oldestQueueSeconds>=120&&workers>=approvedMaxWorkers)return {action:"pause",reason:"capacity"};
 if(oldestQueueSeconds>=30&&workers<approvedMaxWorkers)return {action:"scale",desiredWorkers:Math.min(approvedMaxWorkers,Math.max(1,workers+1,Math.ceil(workers*1.5)))};
 return {action:"hold",desiredWorkers:workers};
}
