
const SUPABASE_URL = "https://zgbumkmcewxmhhgcqyhs.supabase.co/rest/v1/";

const SUPABASE_ANON_KEY = "sb_publishable_KxEttyxTox06HCmpAadBIg_A8o-y0Ta";

const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY
);

window.supabaseClient = supabaseClient;
console.log("ROUTIFY PREMIUM: Supabase conectado!");
