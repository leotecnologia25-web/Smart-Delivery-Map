
/* =====================================================
   ROUTIFY PREMIUM
   SCRIPT.JS COMPLETO
   Excel + Leaflet + Waze + Supabase
===================================================== */


/* =====================================================
   1. VARIÁVEIS GLOBAIS
===================================================== */

let map = null;

let importedRoutes = [];
let routeMarkers = [];
let groupedRoutes = {};

let routeStarted = false;
let currentRouteIndex = -1;


/* =====================================================
   2. ELEMENTOS HTML
===================================================== */

const excelInput = document.getElementById("excelFile");

const totalDeliveries = document.getElementById("totalDeliveries");
const groupedStreets = document.getElementById("groupedStreets");
const inRoute = document.getElementById("inRoute");
const completedRoutes = document.getElementById("completedRoutes");

const deliveryList = document.getElementById("deliveryList");

const progressFill = document.getElementById("progressFill");
const progressText = document.getElementById("progressText");

const searchInput = document.getElementById("searchInput");

const loadRoutesBtn = document.getElementById("loadRoutesBtn");
const groupRoutesBtn = document.getElementById("groupRoutesBtn");
const startRouteBtn = document.getElementById("startRouteBtn");
const stopRouteBtn = document.getElementById("stopRouteBtn");


/* =====================================================
   3. INICIALIZAR MAPA
===================================================== */

function initMap() {

    const mapElement = document.getElementById("map");

    if (!mapElement) {
        console.error("Elemento #map não encontrado no HTML.");
        return;
    }

    if (typeof L === "undefined") {
        console.error("Leaflet não foi carregado.");
        showAlert("Biblioteca do mapa não foi carregada.");
        return;
    }

    if (map) {
        map.remove();
    }

    map = L.map("map").setView([-2.5307, -44.3068], 12);

    window.map = map;

    L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
            attribution: "&copy; OpenStreetMap contributors",
            maxZoom: 19
        }
    ).addTo(map);

    setTimeout(() => {
        map.invalidateSize();
    }, 300);
}


/* =====================================================
   4. CONVERTER COORDENADAS
===================================================== */

function parseCoordinate(value) {

    if (
        value === null ||
        value === undefined ||
        String(value).trim() === ""
    ) {
        return null;
    }

    const number = Number(
        String(value).trim().replace(",", ".")
    );

    return Number.isFinite(number) ? number : null;
}


/* =====================================================
   5. IMPORTAR PLANILHA EXCEL
===================================================== */

if (excelInput) {
    excelInput.addEventListener("change", handleExcelUpload);
}

function handleExcelUpload(event) {

    const file = event.target.files[0];

    if (!file) {
        return;
    }

    const fileName = file.name.toLowerCase();

    if (
        !fileName.endsWith(".xlsx") &&
        !fileName.endsWith(".xls") &&
        !fileName.endsWith(".csv")
    ) {
        showAlert("Selecione um arquivo Excel ou CSV válido.");
        excelInput.value = "";
        return;
    }

    if (typeof XLSX === "undefined") {
        showAlert("Biblioteca Excel não foi carregada.");
        excelInput.value = "";
        return;
    }

    const reader = new FileReader();

    reader.onload = async function(loadEvent) {

        try {

            const binaryData = new Uint8Array(loadEvent.target.result);

            const workbook = XLSX.read(binaryData, {
                type: "array"
            });

            const sheetName = workbook.SheetNames[0];

            if (!sheetName) {
                throw new Error("A planilha está vazia.");
            }

            const sheet = workbook.Sheets[sheetName];

            const data = XLSX.utils.sheet_to_json(sheet, {
                defval: ""
            });

            if (!data.length) {
                throw new Error("Nenhuma entrega encontrada.");
            }

            await processExcelData(data);

        } catch (error) {

            console.error("Erro ao importar Excel:", error);

            showAlert("Erro na importação: " + error.message);

        } finally {

            excelInput.value = "";
        }
    };

    reader.onerror = function() {

        showAlert("Não foi possível ler o arquivo.");

        excelInput.value = "";
    };

    reader.readAsArrayBuffer(file);
}


/* =====================================================
   6. PROCESSAR DADOS DO EXCEL
===================================================== */

async function processExcelData(data) {

    if (!Array.isArray(data) || data.length === 0) {
        showAlert("Nenhuma entrega encontrada.");
        return;
    }

    const newRoutes = data.map(row => {

        const latitude = parseCoordinate(row["Latitude"]);
        const longitude = parseCoordinate(row["Longitude"]);

        const validCoordinates =
            latitude !== null &&
            longitude !== null &&
            latitude >= -90 &&
            latitude <= 90 &&
            longitude >= -180 &&
            longitude <= 180;

        return {

            id: null,

            atId: String(row["AT ID"] || ""),
            sequence: String(row["Sequence"] || ""),
            stop: String(row["Stop"] || ""),

            bairro: String(row["Bairro"] || ""),
            city: String(row["City"] || ""),
            zipcode: String(row["Zipcode/Postal code"] || ""),

            latitude: validCoordinates ? latitude : null,
            longitude: validCoordinates ? longitude : null,

            status: "pendente"
        };
    });

    routeStarted = false;
    currentRouteIndex = -1;

    importedRoutes = newRoutes;

    groupedRoutes = {};

    clearMarkers();

    sortRoutesAlphabetically();

    updateDashboard();
    updateProgress();
    renderDeliveryList();

    try {

        if (typeof saveRoutesToCloud !== "function") {
            throw new Error("Arquivo cloud-database.js não foi carregado.");
        }

        await saveRoutesToCloud(importedRoutes);

        updateDashboard();
        updateProgress();
        renderDeliveryList();

        showAlert(
            importedRoutes.length +
            " entregas importadas e salvas no Supabase!"
        );

    } catch (error) {

        console.error("Erro ao salvar entregas:", error);

        showAlert(
            "A planilha foi carregada, mas não foi possível salvar no Supabase: " +
            error.message
        );
    }
}


/* =====================================================
   7. ORDENAR ENTREGAS
===================================================== */

function sortRoutesAlphabetically() {

    importedRoutes.sort((a, b) => {

        const bairroA = String(a.bairro || "");
        const bairroB = String(b.bairro || "");

        const comparison = bairroA.localeCompare(
            bairroB,
            "pt-BR"
        );

        if (comparison !== 0) {
            return comparison;
        }

        return String(a.sequence || "").localeCompare(
            String(b.sequence || ""),
            "pt-BR",
            { numeric: true }
        );
    });
}


/* =====================================================
   8. ATUALIZAR DASHBOARD
===================================================== */

function updateDashboard() {

    if (totalDeliveries) {
        totalDeliveries.textContent = importedRoutes.length;
    }

    const neighborhoods = new Set();

    importedRoutes.forEach(route => {

        const bairro = normalizeText(route.bairro);

        if (bairro) {
            neighborhoods.add(bairro);
        }
    });

    if (groupedStreets) {
        groupedStreets.textContent = neighborhoods.size;
    }

    const completed = importedRoutes.filter(
        route => route.status === "concluida"
    ).length;

    const active = importedRoutes.filter(
        route => route.status === "em_rota"
    ).length;

    if (completedRoutes) {
        completedRoutes.textContent = completed;
    }

    if (inRoute) {
        inRoute.textContent = active;
    }
}


/* =====================================================
   9. RENDERIZAR LISTA DE ENTREGAS
===================================================== */

function renderDeliveryList() {

    if (!deliveryList) {
        return;
    }

    deliveryList.innerHTML = "";

    importedRoutes.forEach((route, index) => {

        const card = document.createElement("div");

        card.className = "delivery";
        card.id = "delivery-" + index;

        if (
            route.status === "em_rota" &&
            index === currentRouteIndex
        ) {
            card.classList.add("active");
        }

        const title = document.createElement("h3");
        title.textContent = "🚚 " + (route.atId || "Entrega");

        const neighborhood = document.createElement("p");
        neighborhood.textContent = "Bairro: " + route.bairro;

        const city = document.createElement("p");
        city.textContent = "Cidade: " + route.city;

        const zipcode = document.createElement("p");
        zipcode.textContent = "CEP: " + route.zipcode;

        const stop = document.createElement("p");
        stop.textContent = "Stop: " + route.stop;

        const status = document.createElement("p");
        status.textContent = "Status: " + route.status;

        card.appendChild(title);
        card.appendChild(neighborhood);
        card.appendChild(city);
        card.appendChild(zipcode);
        card.appendChild(stop);
        card.appendChild(status);

        // Botão Waze
        const wazeButton = document.createElement("button");

        wazeButton.type = "button";
        wazeButton.className = "waze-btn";
        wazeButton.textContent = "🗺 Abrir no Waze";

        wazeButton.addEventListener("click", () => {

            openWaze(
                route.latitude,
                route.longitude
            );

        });

        card.appendChild(wazeButton);

        // Botão Encerrar entrega
        if (
            route.status === "em_rota" &&
            index === currentRouteIndex
        ) {

            const finishButton = document.createElement("button");

            finishButton.type = "button";
            finishButton.className = "action-btn success";

            finishButton.textContent = "✅ Encerrar entrega";

            finishButton.style.display = "block";
            finishButton.style.width = "100%";
            finishButton.style.marginTop = "10px";

            finishButton.addEventListener("click", () => {

                finishCurrentDelivery(finishButton);

            });

            card.appendChild(finishButton);
        }

        deliveryList.appendChild(card);
    });
}


/* =====================================================
   10. ATUALIZAR STATUS NO SUPABASE
===================================================== */

async function updateRouteStatusInCloud(route, status) {

    const client = window.supabaseClient;

    if (!client) {
        throw new Error("Supabase não conectado.");
    }

    if (!route || !route.id) {
        throw new Error("ID da entrega não encontrado.");
    }

    const { data, error } = await client
        .from("entregas")
        .update({
            status: status,
            updated_at: new Date().toISOString()
        })
        .eq("id", route.id)
        .select("id")
        .maybeSingle();

    if (error) {
        throw error;
    }

    if (!data) {
        throw new Error(
            "O Supabase não confirmou a atualização da entrega."
        );
    }

    return data;
}


/* =====================================================
   11. CARREGAR ENTREGAS NO MAPA
===================================================== */

if (loadRoutesBtn) {
    loadRoutesBtn.addEventListener("click", loadRoutes);
}

function loadRoutes() {

    if (!map) {
        showAlert("O mapa ainda não foi inicializado.");
        return;
    }

    clearMarkers();

    let validRoutes = 0;

    importedRoutes.forEach(route => {

        if (
            route.latitude === null ||
            route.longitude === null
        ) {
            return;
        }

        const marker = L.marker([
            route.latitude,
            route.longitude
        ]).addTo(map);

        const popup = document.createElement("div");

        const title = document.createElement("h3");
        title.textContent = "🚚 " + route.atId;

        const neighborhood = document.createElement("p");
        neighborhood.textContent = "Bairro: " + route.bairro;

        const zipcode = document.createElement("p");
        zipcode.textContent = "CEP: " + route.zipcode;

        popup.appendChild(title);
        popup.appendChild(neighborhood);
        popup.appendChild(zipcode);

        marker.bindPopup(popup);

        routeMarkers.push(marker);

        validRoutes++;
    });

    focusRoutes();

    showAlert(validRoutes + " entregas exibidas no mapa.");
}


/* =====================================================
   12. AGRUPAR ENTREGAS POR BAIRRO
===================================================== */

if (groupRoutesBtn) {
    groupRoutesBtn.addEventListener("click", groupRoutes);
}

function groupRoutes() {

    if (!map) {
        showAlert("O mapa ainda não foi inicializado.");
        return;
    }

    groupedRoutes = {};

    importedRoutes.forEach(route => {

        const neighborhood = normalizeText(route.bairro);

        if (!neighborhood) {
            return;
        }

        if (!groupedRoutes[neighborhood]) {
            groupedRoutes[neighborhood] = [];
        }

        groupedRoutes[neighborhood].push(route);
    });

    clearMarkers();

    Object.keys(groupedRoutes).forEach(key => {

        const routes = groupedRoutes[key];

        if (routes.length <= 1) {
            return;
        }

        const validRoute = routes.find(route => {

            return (
                route.latitude !== null &&
                route.longitude !== null
            );

        });

        if (!validRoute) {
            return;
        }

        const marker = L.circleMarker(
            [
                validRoute.latitude,
                validRoute.longitude
            ],
            {
                radius: 20,
                color: "#2563eb",
                fillColor: "#2563eb",
                fillOpacity: 0.8
            }
        ).addTo(map);

        const popup = document.createElement("div");

        const title = document.createElement("h3");
        title.textContent = routes.length + " entregas";

        const neighborhood = document.createElement("p");
        neighborhood.textContent = "Bairro: " + validRoute.bairro;

        popup.appendChild(title);
        popup.appendChild(neighborhood);

        marker.bindPopup(popup);

        routeMarkers.push(marker);
    });

    showAlert("Agrupamento por bairro concluído.");
}


/* =====================================================
   13. INICIAR CORRIDA
===================================================== */

if (startRouteBtn) {
    startRouteBtn.addEventListener("click", startRoutes);
}

async function startRoutes() {

    if (importedRoutes.length === 0) {
        showAlert("Importe uma planilha primeiro.");
        return;
    }

    if (routeStarted) {
        showAlert("A corrida já está em andamento.");
        return;
    }

    // Procura a primeira entrega que não foi concluída.
    currentRouteIndex = importedRoutes.findIndex(route => {

        return route.status !== "concluida";

    });

    if (currentRouteIndex === -1) {

        showAlert("Todas as entregas foram concluídas.");

        updateDashboard();
        updateProgress();

        return;
    }

    routeStarted = true;

    // Reserva uma aba para navegação.
    const wazeWindow = window.open("about:blank", "_blank");

    await nextRoute(wazeWindow);
}


/* =====================================================
   14. AVANÇAR PARA A PRÓXIMA ENTREGA
===================================================== */

async function nextRoute(wazeWindow = null) {

    if (!routeStarted) {

        if (wazeWindow && !wazeWindow.closed) {
            wazeWindow.close();
        }

        return;
    }

    // Ignora entregas já concluídas.
    while (
        currentRouteIndex < importedRoutes.length &&
        importedRoutes[currentRouteIndex].status === "concluida"
    ) {
        currentRouteIndex++;
    }

    // Verifica se acabou a lista.
    if (currentRouteIndex >= importedRoutes.length) {

        routeStarted = false;
        currentRouteIndex = -1;

        if (wazeWindow && !wazeWindow.closed) {
            wazeWindow.close();
        }

        updateDashboard();
        updateProgress();
        renderDeliveryList();

        showAlert("🏁 Todas as entregas foram concluídas!");

        return;
    }

    const route = importedRoutes[currentRouteIndex];

    const previousStatus = route.status;

    route.status = "em_rota";

    updateDashboard();
    renderDeliveryList();

    // Salva o início da entrega no Supabase.
    try {

        await updateRouteStatusInCloud(route, "em_rota");

    } catch (error) {

        console.error("Erro ao iniciar entrega:", error);

        route.status = previousStatus;
        routeStarted = false;

        if (wazeWindow && !wazeWindow.closed) {
            wazeWindow.close();
        }

        updateDashboard();
        renderDeliveryList();

        showAlert(
            "Erro ao iniciar entrega: " + error.message
        );

        return;
    }

    // Centraliza o mapa na entrega atual.
    if (
        map &&
        route.latitude !== null &&
        route.longitude !== null
    ) {

        map.setView(
            [
                route.latitude,
                route.longitude
            ],
            16
        );
    }

    // Destaca o cartão da entrega.
    const activeCard = document.getElementById(
        "delivery-" + currentRouteIndex
    );

    if (activeCard) {

        activeCard.scrollIntoView({
            behavior: "smooth",
            block: "nearest"
        });
    }

    updateDashboard();
    updateProgress();

    // Abre o Waze quando houver coordenadas.
    if (
        route.latitude !== null &&
        route.longitude !== null
    ) {

        navigateWazeWindow(
            wazeWindow,
            route.latitude,
            route.longitude
        );

    } else {

        if (wazeWindow && !wazeWindow.closed) {
            wazeWindow.close();
        }

        showAlert(
            "Esta entrega não possui coordenadas válidas."
        );
    }
}


/* =====================================================
   15. ENCERRAR ENTREGA ATUAL
===================================================== */

async function finishCurrentDelivery(button) {

    if (!routeStarted) {
        showAlert("Inicie a corrida primeiro.");
        return;
    }

    const route = importedRoutes[currentRouteIndex];

    if (!route || route.status !== "em_rota") {
        showAlert("Nenhuma entrega ativa encontrada.");
        return;
    }

    if (button) {

        button.disabled = true;
        button.textContent = "Salvando conclusão...";
    }

    // Reserva a aba da próxima navegação.
    const wazeWindow = window.open("about:blank", "_blank");

    try {

        // Primeiro atualiza no banco.
        await updateRouteStatusInCloud(route, "concluida");

        // Só depois confirma localmente.
        route.status = "concluida";

        updateDashboard();
        updateProgress();
        renderDeliveryList();

        showAlert("✅ Entrega concluída e salva!");

        // Avança uma posição.
        currentRouteIndex++;

        // Abre a próxima entrega.
        await nextRoute(wazeWindow);

    } catch (error) {

        console.error("Erro ao encerrar entrega:", error);

        if (wazeWindow && !wazeWindow.closed) {
            wazeWindow.close();
        }

        if (button) {

            button.disabled = false;
            button.textContent = "✅ Encerrar entrega";
        }

        showAlert(
            "Não foi possível encerrar a entrega: " + error.message
        );
    }
}


/* =====================================================
   16. PAUSAR CORRIDA
===================================================== */

if (stopRouteBtn) {
    stopRouteBtn.addEventListener("click", stopRoutes);
}

function stopRoutes() {

    if (!routeStarted) {
        showAlert("Não existe corrida em andamento.");
        return;
    }

    routeStarted = false;

    // Não altera o status da entrega atual.
    // Ao iniciar novamente, ela será retomada.

    updateDashboard();
    renderDeliveryList();
    updateProgress();

    showAlert("Corrida pausada. Você poderá continuar depois.");
}


/* =====================================================
   17. ATUALIZAR PROGRESSO
===================================================== */

function updateProgress() {

    if (!importedRoutes.length) {

        if (progressFill) {
            progressFill.style.width = "0%";
        }

        if (progressText) {
            progressText.textContent = "0%";
        }

        return;
    }

    const completed = importedRoutes.filter(route => {

        return route.status === "concluida";

    }).length;

    const percent = (
        completed / importedRoutes.length
    ) * 100;

    if (progressFill) {
        progressFill.style.width = percent + "%";
    }

    if (progressText) {
        progressText.textContent = Math.floor(percent) + "%";
    }
}


/* =====================================================
   18. ABRIR WAZE
===================================================== */

function buildWazeUrl(latitude, longitude) {

    if (
        latitude === null ||
        longitude === null ||
        latitude === undefined ||
        longitude === undefined ||
        !Number.isFinite(Number(latitude)) ||
        !Number.isFinite(Number(longitude))
    ) {
        return null;
    }

    return (
        "https://waze.com/ul?ll=" +
        encodeURIComponent(latitude + "," + longitude) +
        "&navigate=yes"
    );
}

function openWaze(latitude, longitude) {

    const url = buildWazeUrl(latitude, longitude);

    if (!url) {
        showAlert("Esta entrega não possui coordenadas válidas.");
        return;
    }

    window.open(url, "_blank");
}

function navigateWazeWindow(wazeWindow, latitude, longitude) {

    const url = buildWazeUrl(latitude, longitude);

    if (!url) {

        if (wazeWindow && !wazeWindow.closed) {
            wazeWindow.close();
        }

        return;
    }

    if (wazeWindow && !wazeWindow.closed) {

        wazeWindow.location.href = url;

    } else {

        showAlert(
            "Utilize o botão Abrir no Waze da entrega atual."
        );
    }
}


/* =====================================================
   19. BUSCAR ENTREGAS
===================================================== */

if (searchInput) {

    searchInput.addEventListener("input", function() {

        const term = normalizeText(this.value);

        document.querySelectorAll(".delivery").forEach(card => {

            const content = normalizeText(card.textContent);

            card.style.display = content.includes(term)
                ? ""
                : "none";
        });
    });
}


/* =====================================================
   20. LOCALIZAÇÃO DO MOTORISTA
===================================================== */

function locateUser() {

    if (!navigator.geolocation) {

        showAlert("Geolocalização não disponível.");

        return;
    }

    navigator.geolocation.getCurrentPosition(

        position => {

            const latitude = position.coords.latitude;
            const longitude = position.coords.longitude;

            if (!map) {
                return;
            }

            map.setView(
                [latitude, longitude],
                16
            );

            L.marker([
                latitude,
                longitude
            ])
                .addTo(map)
                .bindPopup("Sua localização")
                .openPopup();
        },

        error => {

            console.error("Erro de localização:", error);

            showAlert(
                "Não foi possível obter sua localização."
            );
        },

        {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 60000
        }
    );
}


/* =====================================================
   21. FOCAR ENTREGAS NO MAPA
===================================================== */

function focusRoutes() {

    if (!map) {
        return;
    }

    const bounds = [];

    importedRoutes.forEach(route => {

        if (
            route.latitude !== null &&
            route.longitude !== null
        ) {

            bounds.push([
                route.latitude,
                route.longitude
            ]);
        }
    });

    if (bounds.length > 0) {

        map.fitBounds(bounds, {
            padding: [30, 30],
            maxZoom: 16
        });
    }
}


/* =====================================================
   22. LIMPAR MARCADORES
===================================================== */

function clearMarkers() {

    if (map) {

        routeMarkers.forEach(marker => {

            map.removeLayer(marker);

        });
    }

    routeMarkers = [];
}


/* =====================================================
   23. NORMALIZAR TEXTO
===================================================== */

function normalizeText(value) {

    if (value === null || value === undefined) {
        return "";
    }

    return String(value)
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\s+/g, " ")
        .trim();
}


/* =====================================================
   24. MOSTRAR ALERTAS
===================================================== */

function showAlert(message) {

    const alertBox = document.createElement("div");

    alertBox.textContent = message;

    alertBox.style.position = "fixed";
    alertBox.style.top = "20px";
    alertBox.style.right = "20px";
    alertBox.style.padding = "15px 20px";
    alertBox.style.background = "#2563eb";
    alertBox.style.color = "#ffffff";
    alertBox.style.borderRadius = "14px";
    alertBox.style.zIndex = "999999";
    alertBox.style.fontWeight = "600";
    alertBox.style.boxShadow = "0 8px 24px rgba(0,0,0,0.4)";
    alertBox.style.maxWidth = "90%";

    document.body.appendChild(alertBox);

    setTimeout(() => {

        alertBox.remove();

    }, 4000);
}


/* =====================================================
   25. INICIALIZAR SISTEMA
===================================================== */

document.addEventListener("DOMContentLoaded", function() {

    initMap();

    updateDashboard();
    updateProgress();

    console.log("ROUTIFY PREMIUM iniciado.");

});
