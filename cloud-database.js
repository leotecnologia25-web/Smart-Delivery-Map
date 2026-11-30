
/* =========================================
   ROUTIFY PREMIUM
   INTEGRAÇÃO COM SUPABASE
========================================= */

function getSupabaseClient() {
    const client = window.supabaseClient;

    if (!client) {
        throw new Error(
            "Supabase não conectado. Verifique o arquivo supabase.js."
        );
    }

    return client;
}

/* =========================================
   SALVAR IMPORTAÇÃO NA NUVEM
========================================= */

async function saveRoutesToCloud(routes) {
    const client = getSupabaseClient();

    if (!Array.isArray(routes) || routes.length === 0) {
        throw new Error("Não existem entregas para salvar.");
    }

    const { data: userData, error: userError } =
        await client.auth.getUser();

    if (userError) throw userError;

    const user = userData.user;

    if (!user) {
        throw new Error("Faça login antes de importar entregas.");
    }

    const batchId = crypto.randomUUID();

    const rows = routes.map(route => ({
        user_id: user.id,
        import_batch_id: batchId,
        at_id: String(route.atId ?? ""),
        sequence_number: String(route.sequence ?? ""),
        stop: String(route.stop ?? ""),
        bairro: String(route.bairro ?? ""),
        city: String(route.city ?? ""),
        zipcode: String(route.zipcode ?? ""),
        latitude: Number.isFinite(Number(route.latitude))
            ? Number(route.latitude)
            : null,
        longitude: Number.isFinite(Number(route.longitude))
            ? Number(route.longitude)
            : null,
        status: "pendente"
    }));

    // Envia em lotes para evitar requisições muito grandes.
    for (let i = 0; i < rows.length; i += 500) {
        const chunk = rows.slice(i, i + 500);

        const { error } = await client
            .from("entregas")
            .insert(chunk);

        if (error) {
            console.error("Erro ao salvar lote:", error);
            throw error;
        }
    }

    console.log(
        `${rows.length} entregas salvas na nuvem. Lote: ${batchId}`
    );

    return batchId;
}

/* =========================================
   CARREGAR ÚLTIMA IMPORTAÇÃO DA NUVEM
========================================= */

async function loadLatestRoutesFromCloud() {
    const client = getSupabaseClient();

    const { data: latest, error: latestError } = await client
        .from("entregas")
        .select("import_batch_id")
        .not("import_batch_id", "is", null)
        .order("created_at", { ascending: false })
        .limit(1);

    if (latestError) throw latestError;

    if (!latest || latest.length === 0) {
        importedRoutes = [];
        updateDashboard();
        renderDeliveryList();
        return [];
    }

    const batchId = latest[0].import_batch_id;

    const { data, error } = await client
        .from("entregas")
        .select("*")
        .eq("import_batch_id", batchId)
        .order("sequence_number", { ascending: true });

    if (error) throw error;

    importedRoutes = (data || []).map(row => ({
        id: row.id,
        atId: row.at_id || "",
        sequence: row.sequence_number || "",
        stop: row.stop || "",
        bairro: row.bairro || "",
        city: row.city || "",
        zipcode: row.zipcode || "",
        latitude: Number(row.latitude) || 0,
        longitude: Number(row.longitude) || 0,
        status: row.status || "pendente"
    }));

    sortRoutesAlphabetically();
    updateDashboard();
    renderDeliveryList();

    if (map && importedRoutes.length > 0) {
        clearMarkers();
        loadRoutes();
    }

    console.log(
        `${importedRoutes.length} entregas carregadas da nuvem.`
    );

    return importedRoutes;
}

