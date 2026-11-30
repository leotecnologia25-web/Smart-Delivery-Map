

const SUPABASE_URL = "COLE_SEU_PROJECT_URL_AQUI";

const SUPABASE_ANON_KEY = "COLE_SUA_PUBLISHABLE_KEY_AQUI";

const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY
);

window.supabaseClient = supabaseClient;
