// Validate the caller with Auth; never authorize from user-editable metadata.
export async function adminAuth(req,res){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
 const authorization=req.headers.authorization;
 if(!url||!key){res.status(503).json({error:'Service unavailable'});return null;}
 if(!/^Bearer \S+$/i.test(authorization||'')){res.status(401).json({error:'Sign in required'});return null;}
 const headers={apikey:key,Authorization:authorization};
 try{
  const user=await fetch(`${url}/auth/v1/user`,{headers});
  if(!user.ok){res.status(401).json({error:'Invalid session'});return null;}
  const {id}=await user.json();
  const profile=await fetch(`${url}/rest/v1/profiles?id=eq.${encodeURIComponent(id)}&select=role,active`,{headers});
  const rows=profile.ok?await profile.json():[];
  if(rows[0]?.role!=='admin'||rows[0]?.active!==true){res.status(403).json({error:'Administrator required'});return null;}
  res.setHeader('Cache-Control','no-store');return {url,headers};
 }catch{res.status(503).json({error:'Authorization unavailable'});return null;}
}
