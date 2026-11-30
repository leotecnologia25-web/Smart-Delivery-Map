
/* =========================================
   ROUTIFY PREMIUM
   SCRIPT.JS COMPLETO
   INTEGRAÇÃO SUPABASE + EXCEL + MAPA
========================================= */


/* =========================================
   MAPA GLOBAL
========================================= */

let map;


/* =========================================
   DADOS GLOBAIS
========================================= */

let importedRoutes = [];
let routeMarkers = [];
let groupedRoutes = {};

let routeStarted = false;
let currentRouteIndex = 0;
let routeTimer = null;


/* =========================================
   ELEMENTOS HTML
========================================= */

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


/* =========================================
   INICIALIZAR MAPA
========================================= */

function initMap() {

    if (map) {
        map.remove();
    }

    map = L.map("map", {
        zoomControl: true
    }).setView([-2.5307, -44.3068], 12);

    // Disponibiliza o mapa para o login.js.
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


/* =========================================
   UPLOAD EXCEL
========================================= */

if (excelInput) {

    excelInput.addEventListener("change", handleExcelUpload);

}


function handleExcelUpload(event) {

    const file = event.target.files[0];

    if (!file) {
        showAlert("Selecione uma planilha.");
        return;
    }

    const fileName = file.name.toLowerCase();

    if (
        !fileName.endsWith(".xlsx") &&
        !fileName.endsWith(".xls") &&
        !fileName.endsWith(".csv")
    ) {
        showAlert("Formato de arquivo não permitido.");
        excelInput.value = "";
        return;
    }

    if (typeof XLSX === "undefined") {
        showAlert("Biblioteca Excel não carregada.");
        return;
    }

    const reader = new FileReader();

    reader.onload = async function(event) {

        try {

            const binaryData = new Uint8Array(event.target.result);

            const workbook = XLSX.read(binaryData, {
                type: "array"
            });

            const sheetName = workbook.SheetNames[0];

            if (!sheetName) {
                throw new Error("A planilha está vazia.");
            }

            const sheet = workbook.Sheets[sheetName];

            const json = XLSX.utils.sheet_to_json(sheet, {
                defval: ""
            });

            if (!json.length) {
                throw new Error("Nenhuma entrega encontrada na planilha.");
            }

            await processExcelData(json);

        } catch (error) {

            console.error("Erro na importação:", error);

            showAlert(
                "Erro ao importar planilha: " + error.message
            );

        } finally {

            excelInput.value = "";

        }

    };

    reader.onerror = function() {

        showAlert("Não foi possível ler o arquivo.");

    };

    reader.readAsArrayBuffer(file);

}


/* =========================================
   CONVERTER COORDENADAS
========================================= */

function parseCoordinate(value) {

    if (value === null || value === undefined || value === "") {
        return null;
    }

    const number = Number(
        String(value).replace(",", ".")
    );

    return Number.isFinite(number) ? number : null;

}


/* =========================================
   PROCESSAR DADOS DO EXCEL
========================================= */

async function processExcelData(data) {

    if (!Array.isArray(data) || data.length === 0) {

        showAlert("A planilha não contém entregas.");

        return;

    }

    const newRoutes = [];

    data.forEach(row => {

        const latitude = parseCoordinate(row["Latitude"]);
        const longitude = parseCoordinate(row["Longitude"]);

        const validCoordinates =
            latitude !== null &&
            longitude !== null &&
            latitude >= -90 &&
            latitude <= 90 &&
            longitude >= -180 &&
            longitude <= 180;

        const item = {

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

        newRoutes.push(item);

    });

    // Substitui as entregas exibidas.
    importedRoutes = newRoutes;

    routeStarted = false;
    currentRouteIndex = 0;

    if (routeTimer) {
        clearTimeout(routeTimer);
        routeTimer = null;
    }

    groupedRoutes = {};

    clearMarkers();

    sortRoutesAlphabetically();

    updateDashboard();

    renderDeliveryList();

    updateProgress();

    // Salvar no Supabase.
    try {

        if (typeof saveRoutesToCloud !== "function") {

            throw new Error(
                "Arquivo cloud-database.js não carregado."
            );

        }

        await saveRoutesToCloud(importedRoutes);

        showAlert(
            importedRoutes.length +
            " entregas importadas e salvas na nuvem!"
        );

    } catch (error) {

        console.error("Erro ao salvar no Supabase:", error);

        showAlert(
            "Entregas carregadas na tela, mas não foram salvas na nuvem: " +
            error.message
        );

    }

}


/* =========================================
   ORDENAR BAIRROS
========================================= */

function sortRoutesAlphabetically() {

    importedRoutes.sort((a, b) => {

        return String(a.bairro || "").localeCompare(
            String(b.bairro || ""),
            "pt-BR"
        );

    });

}


/* =========================================
   ATUALIZAR DASHBOARD
========================================= */

function updateDashboard() {

    if (totalDeliveries) {
        totalDeliveries.textContent = importedRoutes.length;
    }

    const bairros = {};

    importedRoutes.forEach(route => {

        const bairro = normalizeText(route.bairro);

        if (bairro) {
            bairros[bairro] = true;
        }

    });

    if (groupedStreets) {
        groupedStreets.textContent = Object.keys(bairros).length;
    }

    const completed = importedRoutes.filter(
        route => route.status === "concluida"
    ).length;

    const active = routeStarted
        ? Math.max(0, importedRoutes.length - currentRouteIndex)
        : importedRoutes.filter(
            route => route.status === "em_rota"
        ).length;

    if (completedRoutes) {
        completedRoutes.textContent = completed;
    }

    if (inRoute) {
        inRoute.textContent = active;
    }

}


/* =========================================
   RENDERIZAR LISTA DE ENTREGAS
========================================= */

function renderDeliveryList() {

    if (!deliveryList) return;

    deliveryList.innerHTML = "";

    importedRoutes.forEach((route, index) => {

        const card = document.createElement("div");

        card.classList.add("delivery");

        card.id = "delivery-" + index;

        const title = document.createElement("h3");
        title.textContent = "🚚 " + route.atId;

        const neighborhood = document.createElement("p");
        neighborhood.textContent = "Bairro: " + route.bairro;

        const city = document.createElement("p");
        city.textContent = "Cidade: " + route.city;

        const zipcode = document.createElement("p");
        zipcode.textContent = "CEP: " + route.zipcode;

        const stop = document.createElement("div");
        stop.classList.add("badge");
        stop.textContent = "📍 Stop: " + route.stop;

        const status = document.createElement("p");
        status.textContent = "Status: " + (route.status || "pendente");

        card.appendChild(title);
        card.appendChild(neighborhood);
        card.appendChild(city);
        card.appendChild(zipcode);
        card.appendChild(stop);
        card.appendChild(status);

        const wazeButton = document.createElement("button");

        wazeButton.classList.add("waze-btn");
        wazeButton.textContent = "🗺 Abrir no Waze";

        wazeButton.addEventListener("click", () => {

            openWaze(route.latitude, route.longitude);

        });

        card.appendChild(wazeButton);

        deliveryList.appendChild(card);

    });

}


/* =========================================
   CARREGAR ROTAS NO MAPA
========================================= */

if (loadRoutesBtn) {

    loadRoutesBtn.addEventListener("click", loadRoutes);

}


function loadRoutes() {

    if (!map) {
        showAlert("Mapa ainda não foi inicializado.");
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

    showAlert(
        validRoutes + " entregas exibidas no mapa."
    );

}


/* =========================================
   AGRUPAR BAIRROS
========================================= */

if (groupRoutesBtn) {

    groupRoutesBtn.addEventListener("click", groupRoutes);

}


function groupRoutes() {

    if (!map) return;

    groupedRoutes = {};

    importedRoutes.forEach(route => {

        const bairro = normalizeText(route.bairro);

        if (!bairro) return;

        if (!groupedRoutes[bairro]) {
            groupedRoutes[bairro] = [];
        }

        groupedRoutes[bairro].push(route);

    });

    clearMarkers();

    Object.keys(groupedRoutes).forEach(key => {

        const routes = groupedRoutes[key];

        if (routes.length > 1) {

            const validRoute = routes.find(route =>
                route.latitude !== null &&
                route.longitude !== null
            );

            if (!validRoute) return;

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
            neighborhood.textContent =
                "Bairro: " + validRoute.bairro;

            popup.appendChild(title);
            popup.appendChild(neighborhood);

            marker.bindPopup(popup);

            routeMarkers.push(marker);

        }

    });

    showAlert("Agrupamento de bairros concluído.");

}


/* =========================================
   INICIAR ROTAS
========================================= */

if (startRouteBtn) {

    startRouteBtn.addEventListener("click", startRoutes);

}


function startRoutes() {

    if (importedRoutes.length === 0) {

        showAlert("Importe uma planilha primeiro.");

        return;

    }

    if (routeStarted) {

        showAlert("As rotas já estão em andamento.");

        return;

    }

    routeStarted = true;

    currentRouteIndex = 0;

    importedRoutes.forEach(route => {
        route.status = "pendente";
    });

    updateDashboard();

    nextRoute();

}


/* =========================================
   PRÓXIMA ENTREGA
========================================= */

function nextRoute() {

    if (!routeStarted) return;

    if (currentRouteIndex >= importedRoutes.length) {

        routeStarted = false;

        routeTimer = null;

        updateDashboard();

        showAlert("Todas as rotas foram finalizadas.");

        return;

    }

    const route = importedRoutes[currentRouteIndex];

    if (
        route.latitude === null ||
        route.longitude === null
    ) {

        showAlert(
            "Entrega sem coordenadas: " + route.atId
        );

        currentRouteIndex++;

        updateDashboard();

        updateProgress();

        routeTimer = setTimeout(nextRoute, 1000);

        return;

    }

    if (map) {

        map.setView(
            [route.latitude, route.longitude],
            16
        );

    }

    document.querySelectorAll(".delivery").forEach(card => {

        card.classList.remove("active");

    });

    const activeCard = document.getElementById(
        "delivery-" + currentRouteIndex
    );

    if (activeCard) {

        activeCard.classList.add("active");

        activeCard.scrollIntoView({
            behavior: "smooth",
            block: "nearest"
        });

    }

    route.status = "em_rota";

    openWaze(route.latitude, route.longitude);

    currentRouteIndex++;

    updateDashboard();

    updateProgress();

    routeTimer = setTimeout(() => {

        if (!routeStarted) return;

        route.status = "concluida";

        updateDashboard();

        renderDeliveryList();

        nextRoute();

    }, 10000);

}


/* =========================================
   PARAR ROTAS
========================================= */

if (stopRouteBtn) {

    stopRouteBtn.addEventListener("click", stopRoutes);

}


function stopRoutes() {

    routeStarted = false;

    if (routeTimer) {

        clearTimeout(routeTimer);

        routeTimer = null;

    }

    updateDashboard();

    showAlert("Rotas pausadas.");

}


/* =========================================
   PROGRESSO
========================================= */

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

    const percent = Math.min(
        100,
        (currentRouteIndex / importedRoutes.length) * 100
    );

    if (progressFill) {
        progressFill.style.width = percent + "%";
    }

    if (progressText) {
        progressText.textContent = Math.floor(percent) + "%";
    }

}


/* =========================================
   ABRIR WAZE
========================================= */

function openWaze(lat, lng) {

    if (
        lat === null ||
        lng === null ||
        !Number.isFinite(Number(lat)) ||
        !Number.isFinite(Number(lng))
    ) {

        showAlert("Esta entrega não possui coordenadas válidas.");

        return;

    }

    const url =
        "https://waze.com/ul?ll=" +
        encodeURIComponent(lat + "," + lng) +
        "&navigate=yes";

    window.open(url, "_blank");

}


/* =========================================
   BUSCA
========================================= */

if (searchInput) {

    searchInput.addEventListener("input", function() {

        const term = normalizeText(this.value);

        const cards = document.querySelectorAll(".delivery");

        cards.forEach(card => {

            const text = normalizeText(card.textContent);

            card.style.display = text.includes(term)
                ? ""
                : "none";

        });

    });

}


/* =========================================
   LOCALIZAÇÃO DO USUÁRIO
========================================= */

function locateUser() {

    if (!navigator.geolocation) {

        showAlert("Geolocalização não disponível neste navegador.");

        return;

    }

    navigator.geolocation.getCurrentPosition(

        position => {

            const lat = position.coords.latitude;
            const lng = position.coords.longitude;

            if (!map) return;

            map.setView([lat, lng], 15);

            L.marker([lat, lng])
                .addTo(map)
                .bindPopup("Sua localização")
                .openPopup();

        },

        error => {

            console.warn("Erro de localização:", error.message);

        },

        {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 60000
        }

    );

}


/* =========================================
   FOCAR ROTAS
========================================= */

function focusRoutes() {

    if (!map) return;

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


/* =========================================
   LIMPAR MARCADORES
========================================= */

function clearMarkers() {

    if (!map) {

        routeMarkers = [];

        return;

    }

    routeMarkers.forEach(marker => {

        map.removeLayer(marker);

    });

    routeMarkers = [];

}


/* =========================================
   NORMALIZAR TEXTO
========================================= */

function normalizeText(text) {

    if (!text) return "";

    return String(text)
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\s+/g, " ")
        .trim();

}


/* =========================================
   ALERTAS
========================================= */

function showAlert(message) {

    const alertBox = document.createElement("div");

    alertBox.textContent = message;

    alertBox.style.position = "fixed";
    alertBox.style.top = "20px";
    alertBox.style.right = "20px";
    alertBox.style.padding = "15px 20px";
    alertBox.style.background = "#2563eb";
    alertBox.style.color = "white";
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


/* =========================================
   INICIAR SISTEMA
========================================= */

document.addEventListener("DOMContentLoaded", () => {

    initMap();

    locateUser();

    updateDashboard();

    updateProgress();

});
