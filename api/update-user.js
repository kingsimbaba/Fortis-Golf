import {adminAuth} from './admin-auth.js';
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  const auth=await adminAuth(req,res);if(!auth)return;
  const SUPABASE_URL=auth.url;
  const {id,role,active}=req.body||{};
  if(!/^[0-9a-f-]{36}$/i.test(id||'')||!['admin','player','guest'].includes(role)||typeof active!=='boolean')return res.status(400).json({error:'Invalid account update'});

  const response = await fetch(`${SUPABASE_URL}/rest/v1/profiles?id=eq.${id}`, {
    method: "PATCH",
    headers: {...auth.headers, 'Content-Type':'application/json',Prefer:'return=representation'},
    body: JSON.stringify({ role, active })
  });

  const data = await response.json();

  if (!response.ok) {
    return res.status(response.status).json(data);
  }

  return res.status(200).json(data);
}
