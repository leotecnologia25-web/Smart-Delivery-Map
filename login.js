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

    // -----------------------------------------
    // FUNÇÕES DE INTERFACE
    // -----------------------------------------

    function showLogin() {
        loginOverlay?.classList.remove("hidden");
    }

    function hideLogin() {
        loginOverlay?.classList.add("hidden");

        // Atualiza o mapa quando o login é fechado.
        if (window.map) {
            setTimeout(() => {
                window.map.invalidateSize();
            }, 300);
        }
    }

    function showError(message) {
        if (!loginError) return;

        loginError.textContent = message;
        loginError.style.display = "block";
    }

    function clearError() {
        if (!loginError) return;

        loginError.textContent = "";
        loginError.style.display = "none";
    }

    function setLoginLoading(loading) {
        if (!loginButton) return;

        loginButton.disabled = loading;
        loginButton.textContent = loading
            ? "Entrando..."
            : "Entrar no Sistema";
    }

    function showSystemAlert(message) {
        if (typeof showAlert === "function") {
            showAlert(message);
        } else {
            console.log(message);
        }
    }

    function clearLocalRoutes() {
        if (typeof importedRoutes !== "undefined") {
            importedRoutes = [];
        }

        if (typeof updateDashboard === "function") {
            updateDashboard();
        }

        if (typeof renderDeliveryList === "function") {
            renderDeliveryList();
        }
    }

    // -----------------------------------------
    // VERIFICA CONEXÃO COM SUPABASE
    // -----------------------------------------

    if (!client) {
        showLogin();
        showError(
            "Supabase não conectado. Confira o arquivo supabase.js e a ordem dos scripts."
        );

        console.error(
            "window.supabaseClient não foi encontrado."
        );

        return;
    }

    // -----------------------------------------
    // OBSERVA ALTERAÇÕES NA AUTENTICAÇÃO
    // -----------------------------------------

    client.auth.onAuthStateChange((event, session) => {
        if (session) {
            hideLogin();
        } else {
            showLogin();
        }
    });

    // -----------------------------------------
    // LOGIN COM E-MAIL E SENHA
    // -----------------------------------------

    loginForm?.addEventListener("submit", async (event) => {
        event.preventDefault();

        clearError();

        const emailInput = document.getElementById("username");
        const passwordInput = document.getElementById("password");

        const email = emailInput?.value.trim() || "";
        const password = passwordInput?.value || "";

        if (!email || !password) {
            showError("Informe seu e-mail e sua senha.");
            return;
        }

        setLoginLoading(true);

        try {
            const { data, error } = await client.auth.signInWithPassword({
                email,
                password
            });

            if (error) {
                console.error("Erro Supabase Login:", error);

                if (error.message === "Invalid login credentials") {
                    showError(
                        "E-mail ou senha incorretos. Confira seus dados."
                    );
                } else if (error.message === "Email not confirmed") {
                    showError(
                        "Seu e-mail ainda não foi confirmado no Supabase."
                    );
                } else {
                    showError("Erro ao entrar: " + error.message);
                }

                return;
            }

            if (!data.session) {
                showError(
                    "O login não gerou uma sessão. Tente novamente."
                );
                return;
            }

            hideLogin();

            try {
                if (typeof loadLatestRoutesFromCloud === "function") {
                    await loadLatestRoutesFromCloud();
                }

                showSystemAlert("Bem-vindo ao Routify Premium!");
            } catch (loadError) {
                console.error(
                    "Erro ao carregar entregas da nuvem:",
                    loadError
                );

                showSystemAlert(
                    "Login realizado, mas não foi possível carregar as entregas da nuvem."
                );
            }

        } catch (error) {
            console.error("Falha inesperada no login:", error);

            showError(
                "Não foi possível conectar ao servidor. Verifique sua internet e tente novamente."
            );

        } finally {
            setLoginLoading(false);
        }
    });

    // -----------------------------------------
    // ENCERRAR SESSÃO
    // -----------------------------------------

    logoutButton?.addEventListener("click", async () => {
        logoutButton.disabled = true;

        try {
            const { error } = await client.auth.signOut();

            if (error) {
                console.error("Erro ao sair:", error);
                showSystemAlert(
                    "Não foi possível encerrar a sessão."
                );
                return;
            }

            clearLocalRoutes();
            showLogin();
            showSystemAlert("Você saiu do sistema.");

        } catch (error) {
            console.error("Falha ao encerrar sessão:", error);

            showSystemAlert(
                "Ocorreu um erro ao tentar sair do sistema."
            );

        } finally {
            logoutButton.disabled = false;
        }
    });

    // -----------------------------------------
    // RESTAURAR SESSÃO EXISTENTE
    // -----------------------------------------

    try {
        const { data, error } = await client.auth.getSession();

        if (error) {
            console.error("Erro ao verificar sessão:", error);
            showLogin();
            showError(
                "Não foi possível verificar sua sessão. Tente entrar novamente."
            );
            return;
        }

        if (data.session) {
            hideLogin();

            try {
                if (typeof loadLatestRoutesFromCloud === "function") {
                    await loadLatestRoutesFromCloud();
                }
            } catch (loadError) {
                console.error(
                    "Erro ao carregar entregas da nuvem:",
                    loadError
                );

                showSystemAlert(
                    "Sua sessão está ativa, mas houve um erro ao carregar as entregas."
                );
            }

        } else {
            showLogin();
        }

    } catch (error) {
        console.error("Erro ao restaurar sessão:", error);

        showLogin();
        showError(
            "Não foi possível verificar sua sessão. Atualize a página e tente novamente."
        );
    }
});
