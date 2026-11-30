
/* =========================================
   ROUTIFY PREMIUM
   AUTENTICAÇÃO SUPABASE
========================================= */

document.addEventListener("DOMContentLoaded", async () => {
    const client = window.supabaseClient;

    const loginForm = document.getElementById("loginForm");
    const loginOverlay = document.getElementById("loginOverlay");
    const loginError = document.getElementById("loginError");
    const loginButton = document.getElementById("loginButton");
    const logoutButton = document.getElementById("logoutButton");

    function showLogin() {
        loginOverlay?.classList.remove("hidden");
    }

    function hideLogin() {
        loginOverlay?.classList.add("hidden");

        if (window.map) {
            setTimeout(() => window.map.invalidateSize(), 300);
        }
    }

    function showError(message) {
        if (!loginError) return;

        loginError.textContent = message;
        loginError.style.display = "block";
    }

    if (!client) {
        showError("Não foi possível conectar ao Supabase.");
        return;
    }

    // Atualiza a tela conforme o estado da autenticação.
    client.auth.onAuthStateChange((event, session) => {
        if (session) {
            hideLogin();
        } else {
            showLogin();
        }
    });

    // Verifica se já existe uma sessão ativa.
    const { data, error } = await client.auth.getSession();

    if (error) {
        console.error("Erro ao verificar sessão:", error);
        showLogin();
        return;
    }

    if (data.session) {
        hideLogin();

        try {
            await loadLatestRoutesFromCloud();
        } catch (err) {
            console.error("Erro ao carregar entregas:", err);
            showAlert("Não foi possível carregar as entregas da nuvem.");
        }
    } else {
        showLogin();
    }

    // Entrar no sistema.
    loginForm?.addEventListener("submit", async (event) => {
        event.preventDefault();

        const email = document.getElementById("username").value.trim();
        const password = document.getElementById("password").value;

        if (loginError) {
            loginError.style.display = "none";
        }

        if (loginButton) {
            loginButton.disabled = true;
            loginButton.textContent = "Entrando...";
        }

        const { data: loginData, error: loginErrorResult } =
            await client.auth.signInWithPassword({
                email,
                password
            });

        if (loginButton) {
            loginButton.disabled = false;
            loginButton.textContent = "Entrar no Sistema";
        }

        if (loginErrorResult) {
            showError("E-mail ou senha inválidos.");
            return;
        }

        hideLogin();

        try {
            await loadLatestRoutesFromCloud();
            showAlert("Bem-vindo ao Routify Premium!");
        } catch (err) {
            console.error("Erro ao carregar entregas:", err);
            showAlert("Login realizado, mas houve erro ao carregar as entregas.");
        }
    });

    // Sair do sistema.
    logoutButton?.addEventListener("click", async () => {
        const { error: logoutError } = await client.auth.signOut();

        if (logoutError) {
            console.error("Erro ao sair:", logoutError);
            showAlert("Não foi possível encerrar a sessão.");
            return;
        }

        importedRoutes = [];
        updateDashboard();
        renderDeliveryList();
        showAlert("Você saiu do sistema.");
    });
});

