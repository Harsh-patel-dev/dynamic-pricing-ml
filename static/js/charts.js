// Chart instances
let priceChart = null;
let profitChart = null;
let shareChart = null;

// Color mapping for agent types
const agentColors = {
    "Fixed-Price": { stroke: "#9ca3af", fill: "rgba(156, 163, 175, 0.2)" },
    "Competitor-Undercut": { stroke: "#ff007f", fill: "rgba(255, 0, 127, 0.2)" },
    "Markdown-Heuristic": { stroke: "#ffdf00", fill: "rgba(255, 223, 0, 0.2)" },
    "Thompson-Bandit": { stroke: "#00f260", fill: "rgba(0, 242, 96, 0.2)" },
    "ML-OLS": { stroke: "#00f2fe", fill: "rgba(0, 242, 254, 0.2)" },
    "RL-Q-Learning": { stroke: "#8e2de2", fill: "rgba(142, 45, 226, 0.2)" }
};

// Default fallback color
const defaultColor = { stroke: "#a18cd1", fill: "rgba(161, 140, 209, 0.2)" };

function getAgentColor(agentId) {
    return agentColors[agentId] || defaultColor;
}

function initCharts(agentIds) {
    // Destroy previous instances if they exist
    if (priceChart) priceChart.destroy();
    if (profitChart) profitChart.destroy();
    if (shareChart) shareChart.destroy();

    // Chart.js global style settings for dark mode
    Chart.defaults.color = '#9ca3af';
    Chart.defaults.borderColor = 'rgba(255, 255, 255, 0.05)';
    Chart.defaults.font.family = "'Outfit', sans-serif";

    // 1. Price Trajectory Chart
    const priceCtx = document.getElementById('priceChart').getContext('2d');
    const priceDatasets = agentIds.map(id => {
        const colors = getAgentColor(id);
        return {
            label: id,
            data: [],
            borderColor: colors.stroke,
            backgroundColor: colors.fill,
            borderWidth: 2,
            tension: 0.1,
            pointRadius: 1,
            pointHoverRadius: 4
        };
    });

    priceChart = new Chart(priceCtx, {
        type: 'line',
        data: {
            labels: [],
            datasets: priceDatasets
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'top',
                    labels: { boxWidth: 12, padding: 15 }
                }
            },
            scales: {
                x: {
                    title: { display: true, text: 'Round', color: '#9ca3af' },
                    grid: { display: false }
                },
                y: {
                    title: { display: true, text: 'Price ($)', color: '#9ca3af' },
                    min: 0
                }
            }
        }
    });

    // 2. Cumulative Profit Chart
    const profitCtx = document.getElementById('profitChart').getContext('2d');
    profitChart = new Chart(profitCtx, {
        type: 'bar',
        data: {
            labels: agentIds,
            datasets: [{
                label: 'Cumulative Profit ($)',
                data: agentIds.map(() => 0),
                backgroundColor: agentIds.map(id => getAgentColor(id).stroke),
                borderRadius: 6,
                borderWidth: 0
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false }
            },
            scales: {
                x: { grid: { display: false } },
                y: {
                    title: { display: true, text: 'Profit ($)', color: '#9ca3af' },
                    beginAtZero: true
                }
            }
        }
    });

    // 3. Market Share Chart (Doughnut)
    const shareCtx = document.getElementById('shareChart').getContext('2d');
    shareChart = new Chart(shareCtx, {
        type: 'doughnut',
        data: {
            labels: agentIds,
            datasets: [{
                data: agentIds.map(() => 0),
                backgroundColor: agentIds.map(id => getAgentColor(id).stroke),
                borderWidth: 1,
                borderColor: '#07080e'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'right',
                    labels: { boxWidth: 12, padding: 15 }
                }
            },
            cutout: '60%'
        }
    });
}

function updateCharts(round, stepResults, agentStats) {
    if (!priceChart || !profitChart || !shareChart) return;

    // 1. Update Price Trajectory
    priceChart.data.labels.push(round);
    priceChart.data.datasets.forEach(dataset => {
        const agentId = dataset.label;
        const currentPrice = stepResults.prices[agentId];
        // If agent is active and pricing, append it
        dataset.data.push(currentPrice !== null ? currentPrice : null);
    });
    priceChart.update('none'); // Update without full animation for performance during loop

    // 2. Update Cumulative Profit
    const profitData = profitChart.data.labels.map(id => {
        return agentStats[id] ? agentStats[id].cumulative_profit : 0;
    });
    profitChart.data.datasets[0].data = profitData;
    profitChart.update();

    // 3. Update Market Share
    const shareData = shareChart.data.labels.map(id => {
        // Aggregate total sales for each agent
        if (!agentStats[id] || !agentStats[id].demand_history) return 0;
        return agentStats[id].demand_history.reduce((a, b) => a + b, 0);
    });
    shareChart.data.datasets[0].data = shareData;
    shareChart.update();
}

function updateChartsBulk(history, agentStats) {
    if (!priceChart || !profitChart || !shareChart) return;

    // Clear and build history for Price Trajectory
    priceChart.data.labels = history.map(h => h.round);
    priceChart.data.datasets.forEach(dataset => {
        const agentId = dataset.label;
        dataset.data = history.map(h => h.prices[agentId] !== null ? h.prices[agentId] : null);
    });
    priceChart.update();

    // Profit Chart
    const profitData = profitChart.data.labels.map(id => {
        return agentStats[id] ? agentStats[id].cumulative_profit : 0;
    });
    profitChart.data.datasets[0].data = profitData;
    profitChart.update();

    // Share Chart
    const shareData = shareChart.data.labels.map(id => {
        if (!agentStats[id] || !agentStats[id].demand_history) return 0;
        return agentStats[id].demand_history.reduce((a, b) => a + b, 0);
    });
    shareChart.data.datasets[0].data = shareData;
    shareChart.update();
}
