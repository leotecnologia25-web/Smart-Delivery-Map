/* =========================================
   ROUTIFY PREMIUM
   CONEXÃO COM SUPABASE
========================================= */

const SUPABASE_URL = "https://zgbumkmcewxmhhgcqyhs.supabase.co";

// Cole aqui sua Publishable Key do Supabase.
// Não coloque a Secret Key neste arquivo.
const SUPABASE_ANON_KEY = "sb_publishable_KxEttyxTox06HCmpAadBIg_A8o-y0Ta";

if (!window.supabase || !window.supabase.createClient) {
    console.error("Biblioteca do Supabase não foi carregada.");
} else {
    const supabaseClient = window.supabase.createClient(
        SUPABASE_URL,
        SUPABASE_ANON_KEY
    );

    window.supabaseClient = supabaseClient;

    console.log("Supabase conectado com sucesso.");
}
