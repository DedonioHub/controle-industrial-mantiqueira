import { createClient } from 'npm:@supabase/supabase-js@2.120.0'

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store'
}
const reply = (body:object,status=200)=>Response.json(body,{status,headers})
Deno.serve(async request=>{
  if(request.method==='OPTIONS')return new Response('ok',{headers})
  if(request.method!=='POST')return reply({error:'Método inválido'},405)
  const authorization=request.headers.get('authorization')||''
  if(!authorization.startsWith('Bearer '))return reply({error:'Acesso negado'},401)
  const url=Deno.env.get('SUPABASE_URL')!
  const auth={persistSession:false,autoRefreshToken:false}
  const caller=createClient(url,Deno.env.get('SUPABASE_ANON_KEY')!,{auth,global:{headers:{Authorization:authorization}}})
  const {data:{user},error}=await caller.auth.getUser(authorization.slice(7))
  if(error||!user)return reply({error:'Sessão inválida'},401)
  const {data:session}=await caller.rpc('mp_session')
  if(session?.owner!==true||session.id!==user.id)return reply({error:'Acesso negado'},403)
  const input=await request.json().catch(()=>null)
  if(!input||!['email','password','full_name','phone','job'].every(k=>typeof input[k]==='string'&&input[k].length<=254)
    ||!input.full_name.trim()||!input.job.trim()||input.password.length<8||!Array.isArray(input.tabs)||input.tabs.length>17)
    return reply({error:'Confira os dados do colaborador.'},400)
  const admin=createClient(url,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth})
  const result=await admin.auth.admin.createUser({email:input.email.trim(),password:input.password,email_confirm:true,
    user_metadata:{full_name:input.full_name.trim()},app_metadata:{mp_staff:true}})
  if(result.error||!result.data.user)return reply({error:'Não foi possível cadastrar. Confira se o e-mail já existe e se a senha é válida.'},400)
  const target=result.data.user.id
  const save=await caller.rpc('mp_member',{target,full_name_input:input.full_name,job_input:input.job,phone_input:input.phone,selected:input.tabs,enabled:true})
  if(save.error){
    await admin.auth.admin.deleteUser(target)
    return reply({error:'Não foi possível configurar as permissões.'},400)
  }
  return reply({ok:true})
})
