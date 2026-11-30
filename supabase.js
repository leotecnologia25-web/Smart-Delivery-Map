const SUPABASE_URL = "https://zgbumkmcewxmhhgcqyhs.supabase.co";

const SUPABASE_ANON_KEY = "cole";

const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY
);

window.supabaseClient = supabaseClient;
