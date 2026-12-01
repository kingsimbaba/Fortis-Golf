import {adminAuth} from './admin-auth.js';
export default async function handler(req, res) {
  const auth=await adminAuth(req,res);if(!auth)return;
  const SUPABASE_URL=auth.url;

  const response = await fetch(`${SUPABASE_URL}/rest/v1/profiles?select=id,email,display_name,role,active,created_at&order=created_at.desc`, {
    headers: {...auth.headers, 'Content-Type':'application/json',Prefer:'return=representation'}
  });

  const data = await response.json();

  if (!response.ok) {
    return res.status(response.status).json(data);
  }

  return res.status(200).json(data);
}
