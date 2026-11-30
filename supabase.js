
const SUPABASE_URL = "sb_publishable_KxEttyxTox06HCmpAadBIg_A8o-y0Ta";

const SUPABASE_ANON_KEY = "COLE_SUA_PUBLISHABLE_KEY";

const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY
);

window.supabaseClient = supabaseClient;
