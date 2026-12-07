// Isolated deployment candidate. Not an operational release.
import {createEndpoint} from './attested-endpoint.mjs';
import {createAttestedVaultService} from './vault-attested-service.mjs';
import {createSupabaseAdapters} from './attested-supabase-adapter.mjs';
const adapters=createSupabaseAdapters({url:Deno.env.get('SUPABASE_URL'),serviceKey:Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),publishableKey:Deno.env.get('SUPABASE_ANON_KEY'),validatePdf:async()=>false});
Deno.serve(createEndpoint({service:createAttestedVaultService(adapters),origin:'https://ekms-rev2128-private-acceptance.fruityraccoon8.chatgpt.site',enabled:false,authenticate:adapters.authenticateToken,issueChallenge:adapters.issueChallenge}));
