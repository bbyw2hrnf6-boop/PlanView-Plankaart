import {fetchMunicipalityPermitLeads} from './permit-discovery.mjs';
import {PermitError} from './permits.mjs';
try{
  let raw='';for await(const chunk of process.stdin){raw+=chunk;if(raw.length>4096)throw new PermitError(413,'permit_discovery_request_too_large');}
  let payload;try{payload=JSON.parse(raw);}catch{throw new PermitError(400,'invalid_permit_discovery');}
  process.stdout.write(JSON.stringify(await fetchMunicipalityPermitLeads(payload)));
}catch(error){process.stdout.write(JSON.stringify({error:error instanceof PermitError?error.code:'permit_discovery_unavailable',status:error instanceof PermitError?error.status:502}));process.exitCode=1;}
