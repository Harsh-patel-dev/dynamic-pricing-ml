// State Variables
let isInitialized = false;
let isPlaying = false;
let playInterval = null;
let currentRound = 0;
let totalRounds = 100;
let simIntervalMs = 400;
let activeAgentIds = [];

// DOM Elements
const btnInit = document.getElementById("btn-init");
const btnStep = document.getElementById("btn-step");
const btnPlay = document.getElementById("btn-play");
const btnBatch = document.getElementById("btn-batch");
const btnReset = document.getElementById("btn-reset");

const selectMarketType = document.getElementById("market-type");
const inputSensitivity = document.getElementById("buyer-sensitivity");
const labelSensitivityVal = document.getElementById("sensitivity-val");
const inputNoise = document.getElementById("demand-noise");
const labelNoiseVal = document.getElementById("noise-val");

const inputRounds = document.getElementById("sim-rounds");
const labelRoundsVal = document.getElementById("rounds-val");
const inputInventory = document.getElementById("starting-inventory");
const labelInventoryVal = document.getElementById("inventory-val");
const inputSpeed = document.getElementById("sim-speed");
const labelSpeedVal = document.getElementById("speed-val");

const currentRoundText = document.getElementById("current-round-text");
const totalRoundsText = document.getElementById("total-rounds-text");
const statusText = document.querySelector(".status-text");
const statusIndicator = document.querySelector(".status-indicator");

// Metrics
const metricLeader = document.getElementById("metric-leader");
const metricSales = document.getElementById("metric-sales");
const metricMaxProfit = document.getElementById("metric-max-profit");
const metricMarketMode = document.getElementById("metric-market-mode");

const agentTableBody = document.getElementById("agent-table-body");

// Hook up sliders to display labels
inputSensitivity.addEventListener("input", () => {
    labelSensitivityVal.textContent = inputSensitivity.value;
});
inputNoise.addEventListener("input", () => {
    labelNoiseVal.textContent = inputNoise.value;
});
inputRounds.addEventListener("input", () => {
    labelRoundsVal.textContent = inputRounds.value;
    totalRoundsText.textContent = inputRounds.value;
});
inputInventory.addEventListener("input", () => {
    labelInventoryVal.textContent = inputInventory.value;
});
inputSpeed.addEventListener("input", () => {
    labelSpeedVal.textContent = inputSpeed.value;
    simIntervalMs = parseInt(inputSpeed.value);
    if (isPlaying) {
        pauseSimulation();
        playSimulation();
    }
});

// Initialize Simulation Click handler
btnInit.addEventListener("click", initializeSimulation);
btnStep.addEventListener("click", stepSimulation);
btnPlay.addEventListener("click", togglePlay);
btnBatch.addEventListener("click", runBatchSimulation);
btnReset.addEventListener("click", resetSimulation);

async function initializeSimulation() {
    const market = {
        market_type: selectMarketType.value,
        base_demand: selectMarketType.value === "monopoly" ? 70.0 : 60.0,
        price_sensitivity: parseFloat(inputSensitivity.value),
        noise_std: parseFloat(inputNoise.value),
        buyer_model: selectMarketType.value === "monopoly" ? "logistic" : "linear"
    };

    totalRounds = parseInt(inputRounds.value);
    const initialInventory = parseInt(inputInventory.value);

    const agents = [];
    const toggles = document.querySelectorAll("#agent-toggles input[type='checkbox']");
    
    toggles.forEach(toggle => {
        if (toggle.checked) {
            const agentId = toggle.getAttribute("data-agent-id");
            const type = toggle.getAttribute("data-type");
            const config = {
                id: agentId,
                type: type,
                cost: 10.0,
                min_price: 5.0,
                max_price: 50.0
            };
            
            if (type === "constant") {
                config.price = parseFloat(toggle.getAttribute("data-price") || 20.0);
            } else if (type === "competitor_matching") {
                config.undercut_pct = parseFloat(toggle.getAttribute("data-undercut") || 0.05);
            } else if (type === "q_learning") {
                config.learning_rate = parseFloat(toggle.getAttribute("data-lr") || 0.2);
                config.epsilon = parseFloat(toggle.getAttribute("data-epsilon") || 0.5);
            }
            agents.push(config);
        }
    });

    if (agents.length === 0) {
        alert("Please select at least one active pricing agent.");
        return;
    }

    try {
        const response = await fetch("/api/init", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                agents,
                market,
                total_rounds: totalRounds,
                initial_inventory: initialInventory
            })
        });
        
        const result = await response.json();
        
        if (result.status === "initialized") {
            isInitialized = true;
            currentRound = 0;
            activeAgentIds = result.agents;
            
            currentRoundText.textContent = "0";
            totalRoundsText.textContent = totalRounds.toString();
            updateStatusText("SYSTEM INITIALIZED", "initialized");
            
            btnStep.disabled = false;
            btnPlay.disabled = false;
            btnBatch.disabled = false;
            btnReset.disabled = false;
            btnInit.textContent = "Re-Initialize";
            
            initCharts(activeAgentIds);
            
            metricMarketMode.textContent = market.market_type.toUpperCase();
            metricLeader.textContent = "--";
            metricSales.textContent = "0";
            metricMaxProfit.textContent = "$0.00";
            
            renderAgentTable(activeAgentIds, null, null, initialInventory);
        }
    } catch (err) {
        console.error("Initialization failed:", err);
        alert("Failed to initialize simulation.");
    }
}

async function stepSimulation() {
    if (!isInitialized) return;

    try {
        const response = await fetch("/api/step", { method: "POST" });
        const result = await response.json();

        if (result.status === "completed") {
            pauseSimulation();
            updateStatusText("SIMULATION COMPLETED", "completed");
            btnStep.disabled = true;
            btnPlay.disabled = true;
            btnBatch.disabled = true;
            return;
        }

        if (result.status === "running") {
            currentRound = result.round;
            currentRoundText.textContent = currentRound;
            updateStatusText(`RUNNING ROUND ${currentRound}`, "running");
            
            updateCharts(currentRound, result.step_results, result.agent_stats);
            
            updateMetrics(result.agent_stats);
            renderAgentTable(activeAgentIds, result.step_results, result.agent_stats);
            
            if (currentRound >= totalRounds) {
                pauseSimulation();
                updateStatusText("SIMULATION COMPLETED", "completed");
                btnStep.disabled = true;
                btnPlay.disabled = true;
                btnBatch.disabled = true;
            }
        }
    } catch (err) {
        console.error("Step execution failed:", err);
        pauseSimulation();
    }
}

function togglePlay() {
    if (isPlaying) {
        pauseSimulation();
    } else {
        playSimulation();
    }
}

function playSimulation() {
    isPlaying = true;
    btnPlay.textContent = "Pause";
    btnPlay.classList.add("primary");
    btnPlay.classList.remove("secondary");
    btnStep.disabled = true;
    btnBatch.disabled = true;
    
    playInterval = setInterval(stepSimulation, simIntervalMs);
}

function pauseSimulation() {
    isPlaying = false;
    btnPlay.textContent = "Play";
    btnPlay.classList.add("secondary");
    btnPlay.classList.remove("primary");
    btnStep.disabled = currentRound >= totalRounds;
    btnBatch.disabled = currentRound >= totalRounds;
    
    if (playInterval) {
        clearInterval(playInterval);
        playInterval = null;
    }
}

async function runBatchSimulation() {
    if (!isInitialized) return;
    
    updateStatusText("RUNNING BATCH...", "running");
    btnStep.disabled = true;
    btnPlay.disabled = true;
    btnBatch.disabled = true;
    btnReset.disabled = true;

    try {
        const response = await fetch("/api/run", { method: "POST" });
        const result = await response.json();
        
        currentRound = result.round;
        currentRoundText.textContent = currentRound;
        updateStatusText("SIMULATION COMPLETED", "completed");
        
        updateChartsBulk(result.history, result.agent_stats);
        
        updateMetrics(result.agent_stats);
        renderAgentTable(activeAgentIds, result.history[result.history.length - 1], result.agent_stats);
        
        btnReset.disabled = false;
    } catch (err) {
        console.error("Batch run failed:", err);
        alert("Batch run failed.");
        btnReset.disabled = false;
    }
}

async function resetSimulation() {
    pauseSimulation();
    
    try {
        const response = await fetch("/api/reset", { method: "POST" });
        const result = await response.json();
        
        if (result.status === "reset") {
            currentRound = 0;
            currentRoundText.textContent = "0";
            updateStatusText("SYSTEM INITIALIZED (RESET)", "initialized");
            
            btnStep.disabled = false;
            btnPlay.disabled = false;
            btnBatch.disabled = false;
            
            initCharts(activeAgentIds);
            
            metricLeader.textContent = "--";
            metricSales.textContent = "0";
            metricMaxProfit.textContent = "$0.00";
            
            renderAgentTable(activeAgentIds, null, null, parseInt(inputInventory.value));
        }
    } catch (err) {
        console.error("Reset failed:", err);
        alert("Failed to reset simulation.");
    }
}

// Helpers
function updateStatusText(text, state) {
    statusText.textContent = text;
    statusIndicator.className = "status-indicator";
    if (state === "initialized") {
        statusIndicator.classList.add("border-cyan");
    } else if (state === "running") {
        statusIndicator.classList.add("border-violet");
    } else if (state === "completed") {
        statusIndicator.classList.add("border-emerald");
    }
}

function updateMetrics(agentStats) {
    let bestAgent = "--";
    let maxProfit = -9999.0;
    let totalSales = 0;

    for (const [id, stats] of Object.entries(agentStats)) {
        if (stats.cumulative_profit > maxProfit) {
            maxProfit = stats.cumulative_profit;
            bestAgent = id;
        }
        if (stats.demand_history) {
            totalSales += stats.demand_history.reduce((a, b) => a + b, 0);
        }
    }

    metricLeader.textContent = bestAgent;
    metricSales.textContent = totalSales.toLocaleString();
    metricMaxProfit.textContent = `$${maxProfit.toFixed(2)}`;
}

function renderAgentTable(agentIds, lastStepResults, agentStats, defaultInventory = 100) {
    agentTableBody.innerHTML = "";
    
    agentIds.forEach(id => {
        let modelType = "Constant";
        let badgeClass = "badge-fixed";
        
        if (id.includes("Undercut")) { modelType = "Undercutter Heuristic"; badgeClass = "badge-undercut"; }
        else if (id.includes("Markdown")) { modelType = "Markdown Dynamic"; badgeClass = "badge-markdown"; }
        else if (id.includes("Thompson")) { modelType = "Thompson Bandit (MAB)"; badgeClass = "badge-bandit"; }
        else if (id.includes("OLS")) { modelType = "Recursive Least Squares (ML)"; badgeClass = "badge-regression"; }
        else if (id.includes("Q-Learning")) { modelType = "Q-Learning (RL)"; badgeClass = "badge-rl"; }
        
        let price = "--";
        let sales = "--";
        let inventory = defaultInventory;
        let profit = "$0.00";
        
        if (lastStepResults && lastStepResults.prices) {
            const p = lastStepResults.prices[id];
            price = p !== null ? `$${p.toFixed(2)}` : "Out of Stock";
            sales = lastStepResults.sales[id];
            inventory = lastStepResults.inventories[id];
        }
        
        if (agentStats && agentStats[id]) {
            profit = `$${agentStats[id].cumulative_profit.toFixed(2)}`;
        }
        
        const row = document.createElement("tr");
        row.innerHTML = `
            <td><strong>${id}</strong></td>
            <td><span class="badge ${badgeClass}">${modelType}</span></td>
            <td>${price}</td>
            <td>${sales}</td>
            <td>${inventory}</td>
            <td class="text-emerald"><strong>${profit}</strong></td>
        `;
        agentTableBody.appendChild(row);
    });
}