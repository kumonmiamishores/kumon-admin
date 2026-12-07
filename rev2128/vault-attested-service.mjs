// Candidate server adapter only. A verified station verdict is mandatory for intake.
import {createVaultService} from './vault-service.mjs';
import {createAttestationVerifier} from './workstation-attestation.mjs';
function decodeSignature(s){
 if(typeof s!=='string'||!/^[A-Za-z0-9_-]{86}$/.test(s))throw Error('Invalid scan signature');
 return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'=='),c=>c.charCodeAt(0));
}
export function createAttestedVaultService({getDevice,consumeNonce,now,...adapters}){
 const verify=createAttestationVerifier({getDevice,consumeNonce,now});
 const service=createVaultService({...adapters,validatePdf:async()=>false});
 return {
  list:service.list,retrieve:service.retrieve,
  async intake(session,input,bytes){
   const actor=await adapters.authenticate(session);
   // Capture the verified identity and exact input for this request; never share mutable scan state.
   const snapshot=new Uint8Array(bytes);
   const metadata=structuredClone(input);
   const scoped=createVaultService({...adapters,authenticate:async()=>actor,validatePdf:async candidate=>verify({
    actor,input:metadata,bytes:candidate,attestation:metadata.scan_attestation,signature:decodeSignature(metadata.scan_signature)
   })});
   return scoped.intake(session,metadata,snapshot);
  }
 };
}
